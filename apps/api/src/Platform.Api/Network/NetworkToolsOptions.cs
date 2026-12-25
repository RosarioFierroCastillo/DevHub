using System.Net;

namespace Platform.Api.Network;

public sealed class NetworkToolsOptions
{
    public IReadOnlyList<IPEndPoint> DnsServers { get; init; } = [];
    public IReadOnlyList<IPNetwork> TrustedProxies { get; init; } = [];
    public IReadOnlyList<IPNetwork> BlockedNetworks { get; init; } = [];
    public int RequestsPerMinutePerClient { get; init; } = 20;
    public int RequestsPerMinutePerTarget { get; init; } = 30;
    public int MaxConcurrentRequests { get; init; } = 10;
    public TimeSpan StepTimeout { get; init; } = TimeSpan.FromSeconds(5);
    public TimeSpan TotalTimeout { get; init; } = TimeSpan.FromSeconds(15);
    public const int MaxRedirects = 3;
    public const int MaxRequestBytes = 8 * 1024;

    /// <summary>
    /// The network process must not be able to reach the database, so it refuses to start when it was given
    /// database settings. It also needs an explicit resolver, because queries reveal the consulted domains to it.
    /// </summary>
    public static NetworkToolsOptions LoadAndValidate(IConfiguration configuration)
    {
        string[] databaseKeys = ["POSTGRES_HOST", "POSTGRES_PASSWORD", "POSTGRES_PASSWORD_FILE", "POSTGRES_CONNECTION_STRING", "ConnectionStrings:PlatformDatabase"];
        if (databaseKeys.Any(k => !string.IsNullOrWhiteSpace(configuration[k])))
            throw new InvalidOperationException("ENABLE_NETWORK_TOOLS=true exige un proceso separado y sin acceso a PostgreSQL. Quita las variables POSTGRES_* de este servicio.");

        var servers = List(configuration, "NETWORK_DNS_SERVERS", s => new IPEndPoint(IPAddress.Parse(s), 53));
        if (servers.Count is 0 or > 4)
            throw new InvalidOperationException("ENABLE_NETWORK_TOOLS=true exige NETWORK_DNS_SERVERS con 1 a 4 direcciones IP separadas por comas.");

        return new NetworkToolsOptions
        {
            DnsServers = servers,
            TrustedProxies = List(configuration, "TRUSTED_PROXY_CIDRS", IPNetwork.Parse),
            BlockedNetworks = List(configuration, "NETWORK_BLOCKED_CIDRS", IPNetwork.Parse),
            RequestsPerMinutePerClient = Number(configuration, "NETWORK_REQUESTS_PER_MINUTE", 20, 1, 600),
            RequestsPerMinutePerTarget = Number(configuration, "NETWORK_TARGET_REQUESTS_PER_MINUTE", 30, 1, 600),
            MaxConcurrentRequests = Number(configuration, "NETWORK_MAX_CONCURRENCY", 10, 1, 100)
        };
    }

    private static List<T> List<T>(IConfiguration configuration, string key, Func<string, T> parse)
    {
        try
        {
            return (configuration[key] ?? string.Empty)
                .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Select(parse).ToList();
        }
        catch (FormatException)
        {
            throw new InvalidOperationException($"{key} contiene una dirección que no es válida.");
        }
    }

    private static int Number(IConfiguration configuration, string key, int fallback, int min, int max)
    {
        var raw = configuration[key];
        if (string.IsNullOrWhiteSpace(raw)) return fallback;
        return int.TryParse(raw, out var n) && n >= min && n <= max ? n : throw new InvalidOperationException($"{key} debe ser un número entre {min} y {max}.");
    }
}
