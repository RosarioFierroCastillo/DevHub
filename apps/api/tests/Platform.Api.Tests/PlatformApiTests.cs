using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Platform.Api.Configuration;
using Platform.Api.Data;
using Platform.Api.Data.Entities;
using Xunit;

namespace Platform.Api.Tests;

public sealed class PlatformApiTests
{
    [Fact]
    public void RuntimeOptions_BlocksPhaseAboveMvpAndBlocksNetworkTools()
    {
        var invalidPhaseConfig = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["MAX_ENABLED_PHASE"] = "2",
                ["ENABLE_NETWORK_TOOLS"] = "false"
            })
            .Build();

        Assert.Throws<InvalidOperationException>(() =>
            PlatformRuntimeOptions.LoadAndValidate(invalidPhaseConfig));

        var invalidNetConfig = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["MAX_ENABLED_PHASE"] = "1",
                ["ENABLE_NETWORK_TOOLS"] = "true"
            })
            .Build();

        Assert.Throws<InvalidOperationException>(() =>
            PlatformRuntimeOptions.LoadAndValidate(invalidNetConfig));
    }

    [Fact]
    public void RuntimeOptions_ReadsPostgresPasswordFromSecretFile()
    {
        var tempFile = Path.GetTempFileName();
        try
        {
            File.WriteAllText(tempFile, "  s3cr3t-from-file-123  \n");
            var cfg = new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["POSTGRES_HOST"] = "postgres-internal",
                    ["POSTGRES_DB"] = "platform_meta",
                    ["POSTGRES_USER"] = "platform_app",
                    ["POSTGRES_PASSWORD_FILE"] = tempFile
                })
                .Build();

            var connStr = PlatformRuntimeOptions.ResolvePostgresConnectionString(cfg);
            Assert.Contains("Host=postgres-internal", connStr);
            Assert.Contains("Password=s3cr3t-from-file-123", connStr);
        }
        finally
        {
            File.Delete(tempFile);
        }
    }

    [Fact]
    public void AppSetting_ValidatesJsonPayloadBeforePersistence()
    {
        AppSetting.EnsureValidJsonObjectOrScalar("""{"activePhase":1,"telemetry":false}""");
        Assert.ThrowsAny<Exception>(() => AppSetting.EnsureValidJsonObjectOrScalar("{malformed-json"));
        Assert.Throws<ArgumentException>(() => AppSetting.EnsureValidJsonObjectOrScalar("   "));
    }

    [Fact]
    public async Task HealthLive_Returns200AndSecurityHeaders()
    {
        await using var factory = CreateRelationalTestFactory(out var keepAliveConn);
        await using var _ = keepAliveConn;
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/health/live");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("nosniff", response.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Equal("DENY", response.Headers.GetValues("X-Frame-Options").Single());

        var payload = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("live", payload.GetProperty("status").GetString());
    }

    [Fact]
    public async Task HealthReady_Returns503ProblemDetailsWithoutStackTraceWhenPostgresUnreachable()
    {
        await using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.ConfigureAppConfiguration((_, cfg) =>
            {
                cfg.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["POSTGRES_HOST"] = "127.0.0.1",
                    ["POSTGRES_PORT"] = "59999",
                    ["POSTGRES_DB"] = "unreachable_db",
                    ["POSTGRES_USER"] = "nobody",
                    ["POSTGRES_PASSWORD"] = "none"
                });
            });
        });

        using var client = factory.CreateClient();
        var response = await client.GetAsync("/health/ready");
        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);

        var body = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain("StackTrace", body, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("NpgsqlException", body, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task ToolsEndpoint_ReturnsAll20Phase1LocalToolsAndAppliesOperationalMetadata()
    {
        await using var factory = CreateRelationalTestFactory(out var keepAliveConn);
        await using var _ = keepAliveConn;

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
            await db.Database.EnsureCreatedAsync();

            db.ToolMetadata.Add(new ToolMetadata
            {
                ToolId = "F1-19",
                Slug = "analizador-logs",
                Phase = 1,
                ExecutionMode = "local",
                Version = "1.0.0",
                MaintenanceState = "maintenance",
                PublishedAtUtc = DateTimeOffset.UtcNow,
                UpdatedAtUtc = DateTimeOffset.UtcNow
            });
            await db.SaveChangesAsync();
        }

        using var client = factory.CreateClient();
        var response = await client.GetAsync("/api/v1/tools");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var json = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("v1", json.GetProperty("apiVersion").GetString());
        Assert.Equal(1, json.GetProperty("maxEnabledPhase").GetInt32());
        Assert.False(json.GetProperty("networkToolsEnabled").GetBoolean());
        Assert.Equal(20, json.GetProperty("count").GetInt32());

        var tools = json.GetProperty("tools").EnumerateArray().ToList();
        Assert.All(tools, t =>
        {
            Assert.Equal(1, t.GetProperty("phase").GetInt32());
            Assert.Equal("local", t.GetProperty("executionMode").GetString());
        });

        var f119 = tools.Single(t => t.GetProperty("id").GetString() == "F1-19");
        Assert.Equal("maintenance", f119.GetProperty("maintenanceState").GetString());
    }

    [Fact]
    public async Task PostgreSqlMigrations_ApplyCleanlyWhenRealPostgresConfigured()
    {
        var realPgConn = Environment.GetEnvironmentVariable("TEST_POSTGRES_CONNECTION_STRING");
        if (string.IsNullOrWhiteSpace(realPgConn))
        {
            // Verify compiled Npgsql migration definitions exist in assembly even without local daemon
            var options = new DbContextOptionsBuilder<PlatformDbContext>()
                .UseNpgsql("Host=localhost;Database=platform_verify;Username=app;Password=unused")
                .Options;
            await using var offlineDb = new PlatformDbContext(options);
            var migrations = offlineDb.Database.GetMigrations().ToList();
            Assert.NotEmpty(migrations);
            return;
        }

        var pgOptions = new DbContextOptionsBuilder<PlatformDbContext>()
            .UseNpgsql(realPgConn)
            .Options;

        await using var db = new PlatformDbContext(pgOptions);
        await db.Database.MigrateAsync();
        Assert.True(await db.Database.CanConnectAsync());
    }

    private static WebApplicationFactory<Program> CreateRelationalTestFactory(out SqliteConnection keepAliveConnection)
    {
        var connection = new SqliteConnection("DataSource=:memory:");
        connection.Open();
        keepAliveConnection = connection;

        return new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.ConfigureServices(services =>
            {
                services.RemoveAll<DbContextOptions<PlatformDbContext>>();
                services.AddDbContext<PlatformDbContext>(opts => opts.UseSqlite(connection));
            });
        });
    }
}
