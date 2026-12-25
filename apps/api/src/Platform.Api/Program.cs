using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Platform.Api.Configuration;
using Platform.Api.Data;
using Platform.Api.Data.Entities;
using Platform.Api.Network;
using Platform.Api.Services;

var builder = WebApplication.CreateBuilder(args);

var runtimeOptions = PlatformRuntimeOptions.LoadAndValidate(builder.Configuration);
builder.Services.AddSingleton(runtimeOptions);

// With network tools enabled this process serves only those: it has no database and no catalog
var networkOptions = runtimeOptions.EnableNetworkTools ? NetworkToolsOptions.LoadAndValidate(builder.Configuration) : null;

builder.WebHost.ConfigureKestrel(kestrel =>
{
    kestrel.AddServerHeader = false;
    kestrel.Limits.MaxRequestBodySize = networkOptions is null ? runtimeOptions.MaxUploadBytes : NetworkToolsOptions.MaxRequestBytes;
});

if (networkOptions is null)
{
    var postgresConn = PlatformRuntimeOptions.ResolvePostgresConnectionString(builder.Configuration);
    builder.Services.AddDbContext<PlatformDbContext>(db =>
    {
        db.UseNpgsql(postgresConn, npgsql =>
        {
            npgsql.MigrationsHistoryTable("__ef_migrations_history");
        });
    });
}
else
{
    builder.Services.AddNetworkTools(networkOptions);
}

builder.Services.AddProblemDetails(options =>
{
    options.CustomizeProblemDetails = ctx =>
    {
        ctx.ProblemDetails.Extensions["traceId"] = ctx.HttpContext.TraceIdentifier;
        // Never leak stack traces or internal exception messages
        ctx.ProblemDetails.Extensions.Remove("exception");
    };
});

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new() { Title = "Platform Operational API", Version = "v1" });
});

if (runtimeOptions.AllowedCorsOrigins.Length > 0)
{
    builder.Services.AddCors(cors =>
    {
        cors.AddPolicy("ConfiguredOrigins", policy =>
        {
            policy.WithOrigins(runtimeOptions.AllowedCorsOrigins)
                  .WithMethods("GET", "OPTIONS")
                  .AllowAnyHeader();
        });
    });
}

var app = builder.Build();

// Support explicit CLI migration mode (`dotnet Platform.Api.dll --migrate`) for controlled release rollout
if (networkOptions is null && args.Contains("--migrate", StringComparer.OrdinalIgnoreCase))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
    await db.Database.MigrateAsync();
    await SeedBaselineMetadataAsync(db);
    return;
}

if (networkOptions is null && runtimeOptions.AutoMigrateOnStartup)
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
    await db.Database.MigrateAsync();
    await SeedBaselineMetadataAsync(db);
}

if (networkOptions is not null)
{
    app.UseForwardedHeaders();
}

app.UseExceptionHandler(exceptionApp =>
{
    exceptionApp.Run(async context =>
    {
        var problemDetailsService = context.RequestServices.GetRequiredService<IProblemDetailsService>();
        var exceptionFeature = context.Features.Get<IExceptionHandlerFeature>();
        var logger = context.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger("GlobalExceptionHandler");

        if (exceptionFeature?.Error is not null)
        {
            logger.LogError(exceptionFeature.Error, "Unhandled exception processing {Method} {Path}", context.Request.Method, context.Request.Path);
        }

        context.Response.StatusCode = StatusCodes.Status500InternalServerError;
        await problemDetailsService.WriteAsync(new ProblemDetailsContext
        {
            HttpContext = context,
            ProblemDetails = new ProblemDetails
            {
                Status = StatusCodes.Status500InternalServerError,
                Title = "Internal Server Error",
                Detail = "Ocurrió un error interno al procesar la solicitud.",
                Type = "https://tools.ietf.org/html/rfc9110#section-15.6.1"
            }
        });
    });
});

app.UseStatusCodePages();

// Security headers on all API responses
app.Use(async (context, next) =>
{
    context.Response.Headers["X-Content-Type-Options"] = "nosniff";
    context.Response.Headers["X-Frame-Options"] = "DENY";
    context.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
    context.Response.Headers["Cache-Control"] = "no-store";
    await next();
});

if (runtimeOptions.AllowedCorsOrigins.Length > 0)
{
    app.UseCors("ConfiguredOrigins");
}

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.MapGet("/health/live", () =>
    Results.Ok(new
    {
        status = "live",
        timestampUtc = DateTimeOffset.UtcNow
    }))
   .WithName("HealthLive")
   .WithTags("Health");

if (networkOptions is not null)
{
    app.UseRateLimiter();
    app.MapNetworkTools();
    app.Run();
    return;
}

app.MapGet("/health/ready", async (PlatformDbContext db, CancellationToken ct) =>
{
    try
    {
        var canConnect = await db.Database.CanConnectAsync(ct);
        if (!canConnect)
        {
            return Results.Problem(
                title: "Database Unavailable",
                detail: "La base de datos PostgreSQL no está disponible.",
                statusCode: StatusCodes.Status503ServiceUnavailable);
        }

        var pending = await db.Database.GetPendingMigrationsAsync(ct);
        var pendingList = pending.ToList();
        if (pendingList.Count > 0)
        {
            return Results.Problem(
                title: "Pending Migrations",
                detail: $"Existen {pendingList.Count} migraciones pendientes de aplicar.",
                statusCode: StatusCodes.Status503ServiceUnavailable);
        }

        return Results.Ok(new
        {
            status = "ready",
            database = "connected",
            timestampUtc = DateTimeOffset.UtcNow
        });
    }
    catch
    {
        return Results.Problem(
            title: "Readiness Check Failed",
            detail: "No fue posible verificar el estado de dependencias.",
            statusCode: StatusCodes.Status503ServiceUnavailable);
    }
})
.WithName("HealthReady")
.WithTags("Health");

app.MapGet("/api/v1/tools", async (
    PlatformDbContext db,
    PlatformRuntimeOptions opts,
    ILoggerFactory loggerFactory,
    CancellationToken ct) =>
{
    Dictionary<string, ToolMetadata> dbMetadata = [];
    var metadataSource = "code-manifest";

    try
    {
        if (await db.Database.CanConnectAsync(ct))
        {
            dbMetadata = await db.ToolMetadata
                .AsNoTracking()
                .Where(x => x.Phase <= opts.MaxEnabledPhase)
                .ToDictionaryAsync(x => x.ToolId, ct);
            metadataSource = "postgresql+code-manifest";
        }
    }
    catch (Exception ex)
    {
        var logger = loggerFactory.CreateLogger("ToolsEndpoint");
        logger.LogWarning(ex, "PostgreSQL metadata unavailable; serving code-manifest fallback.");
    }

    var tools = ToolCatalogManifestProvider.MergeWithOperationalMetadata(opts.MaxEnabledPhase, dbMetadata);

    return Results.Ok(new
    {
        apiVersion = "v1",
        maxEnabledPhase = opts.MaxEnabledPhase,
        networkToolsEnabled = opts.EnableNetworkTools,
        source = metadataSource,
        count = tools.Count,
        tools
    });
})
.WithName("GetEffectiveTools")
.WithTags("Catalog");

app.Run();

static async Task SeedBaselineMetadataAsync(PlatformDbContext db)
{
    var now = DateTimeOffset.UtcNow;

    if (!await db.AppSettings.AnyAsync(x => x.Key == "platform.operational.baseline"))
    {
        const string json = """{"schemaVersion":1,"activePhase":1,"networkTools":false,"aiEnabled":false}""";
        AppSetting.EnsureValidJsonObjectOrScalar(json);
        db.AppSettings.Add(new AppSetting
        {
            Key = "platform.operational.baseline",
            ValueJson = json,
            Description = "Baseline operational flags (non-sensitive)",
            UpdatedAtUtc = now
        });
    }

    var existingIds = (await db.ToolMetadata.Select(x => x.ToolId).ToListAsync()).ToHashSet();
    foreach (var item in ToolCatalogManifestProvider.GetCodeManifests())
    {
        if (existingIds.Contains(item.Id)) continue;
        db.ToolMetadata.Add(new ToolMetadata
        {
            ToolId = item.Id,
            Slug = item.Slug,
            Phase = item.Phase,
            ExecutionMode = item.ExecutionMode,
            Version = item.Version,
            MaintenanceState = "active",
            PublishedAtUtc = now,
            UpdatedAtUtc = now
        });
    }

    await db.SaveChangesAsync();
}

public partial class Program;
