using System.ComponentModel.DataAnnotations;
using Npgsql;

namespace Platform.Api.Configuration;

public sealed class PlatformRuntimeOptions
{
    public const string SectionName = "Platform";

    [Range(1, 3)]
    public int MaxEnabledPhase { get; set; } = 1;

    public bool EnableNetworkTools { get; set; } = false;

    [Range(1024, 104_857_600)]
    public long MaxUploadBytes { get; set; } = 26_214_400; // 25 MiB

    public bool AutoMigrateOnStartup { get; set; } = false;

    public string[] AllowedCorsOrigins { get; set; } = [];

    public static PlatformRuntimeOptions LoadAndValidate(IConfiguration configuration)
    {
        var options = new PlatformRuntimeOptions();
        configuration.GetSection(SectionName).Bind(options);

        if (int.TryParse(configuration["MAX_ENABLED_PHASE"], out var envPhase))
        {
            options.MaxEnabledPhase = envPhase;
        }

        if (bool.TryParse(configuration["ENABLE_NETWORK_TOOLS"], out var envNet))
        {
            options.EnableNetworkTools = envNet;
        }

        if (long.TryParse(configuration["MAX_UPLOAD_BYTES"], out var envBytes))
        {
            options.MaxUploadBytes = envBytes;
        }

        if (bool.TryParse(configuration["AUTO_MIGRATE_ON_STARTUP"], out var autoMigrate))
        {
            options.AutoMigrateOnStartup = autoMigrate;
        }

        var corsRaw = configuration["CORS_ALLOWED_ORIGINS"];
        if (!string.IsNullOrWhiteSpace(corsRaw))
        {
            options.AllowedCorsOrigins = corsRaw
                .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        }

        // Phase 1 hard safety gate: never expose Phase 2/3 or network endpoints in MVP build
        if (options.MaxEnabledPhase < 1 || options.MaxEnabledPhase > 1)
        {
            throw new InvalidOperationException(
                $"MAX_ENABLED_PHASE={options.MaxEnabledPhase} no está autorizado en el build de Fase 1 (MVP). Valor permitido: 1.");
        }

        if (options.EnableNetworkTools)
        {
            throw new InvalidOperationException(
                "ENABLE_NETWORK_TOOLS=true está prohibido en Fase 1 (MVP). Mantener en false hasta completar controles SSRF de Fase 3.");
        }

        if (options.MaxUploadBytes is < 1024 or > 104_857_600)
        {
            throw new InvalidOperationException(
                $"MAX_UPLOAD_BYTES={options.MaxUploadBytes} fuera de rango permitido (1 KiB .. 100 MiB).");
        }

        return options;
    }

    public static string ResolvePostgresConnectionString(IConfiguration configuration)
    {
        var explicitConn = configuration.GetConnectionString("PlatformDatabase")
                           ?? configuration["POSTGRES_CONNECTION_STRING"];

        var passwordFile = configuration["POSTGRES_PASSWORD_FILE"];
        string? secretPassword = null;
        if (!string.IsNullOrWhiteSpace(passwordFile) && File.Exists(passwordFile))
        {
            secretPassword = File.ReadAllText(passwordFile).Trim();
        }

        if (!string.IsNullOrWhiteSpace(explicitConn))
        {
            if (!string.IsNullOrEmpty(secretPassword))
            {
                var builder = new NpgsqlConnectionStringBuilder(explicitConn)
                {
                    Password = secretPassword
                };
                return builder.ConnectionString;
            }
            return explicitConn;
        }

        var host = configuration["POSTGRES_HOST"] ?? "localhost";
        var port = int.TryParse(configuration["POSTGRES_PORT"], out var p) ? p : 5432;
        var db = configuration["POSTGRES_DB"] ?? "platform_meta";
        var user = configuration["POSTGRES_USER"] ?? "platform_app";
        var password = secretPassword ?? configuration["POSTGRES_PASSWORD"] ?? string.Empty;

        var npgsqlBuilder = new NpgsqlConnectionStringBuilder
        {
            Host = host,
            Port = port,
            Database = db,
            Username = user,
            Password = password,
            Pooling = true,
            MinPoolSize = 1,
            MaxPoolSize = 20,
            Timeout = 5,
            CommandTimeout = 10
        };

        return npgsqlBuilder.ConnectionString;
    }
}
