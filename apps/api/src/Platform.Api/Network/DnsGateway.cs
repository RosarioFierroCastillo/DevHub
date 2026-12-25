using System.Net;
using DnsClient;
using DnsClient.Protocol;

namespace Platform.Api.Network;

public enum DnsRecordKind { A, AAAA, CNAME, MX, TXT, NS }

public sealed record DnsRecord(string Name, DnsRecordKind Type, int TtlSeconds, string Value, int? Priority = null);

public sealed record DnsAnswer(IReadOnlyList<DnsRecord> Records, bool Truncated);

public interface IDnsGateway
{
    /// <summary>An existing name without records of that type yields an empty answer.</summary>
    Task<DnsAnswer> QueryAsync(string host, DnsRecordKind kind, CancellationToken ct);
}

/// <summary>Asks only the configured servers: no hosts file, no search domains, no container names.</summary>
public sealed class DnsGateway : IDnsGateway
{
    private const int MaxRecords = 100;
    private const int MaxValueLength = 4096;
    private readonly LookupClient _client;

    public DnsGateway(NetworkToolsOptions options)
    {
        _client = new LookupClient(new LookupClientOptions(options.DnsServers.ToArray())
        {
            Timeout = TimeSpan.FromSeconds(2),
            Retries = 1,
            Recursion = true,
            UseCache = false,
            ThrowDnsErrors = false,
            UseTcpFallback = true
        });
    }

    public async Task<DnsAnswer> QueryAsync(string host, DnsRecordKind kind, CancellationToken ct)
    {
        IDnsQueryResponse response;
        try
        {
            // The final dot marks the name as complete
            response = await _client.QueryAsync($"{host}.", Enum.Parse<QueryType>(kind.ToString()), QueryClass.IN, ct);
        }
        catch (Exception e) when (e is DnsResponseException or DnsResponseParseException or ArgumentException)
        {
            throw new NetworkToolException(NetworkFailure.DnsFailed);
        }
        if (response.Header.ResponseCode == DnsHeaderResponseCode.NotExistentDomain) throw new NetworkToolException(NetworkFailure.NameNotFound);
        if (response.HasError) throw new NetworkToolException(NetworkFailure.DnsFailed);

        // Aliases followed by the resolver are shown together with the requested type
        var records = response.Answers.Select(Map).OfType<DnsRecord>().Where(r => r.Type == kind || r.Type == DnsRecordKind.CNAME).ToList();
        return new DnsAnswer(records.Take(MaxRecords).ToList(), records.Count > MaxRecords || records.Any(r => r.Value.Length == MaxValueLength));
    }

    private static DnsRecord? Map(DnsResourceRecord r)
    {
        DnsRecord Make(DnsRecordKind kind, string value, int? priority = null) =>
            new(Name(r.DomainName), kind, r.InitialTimeToLive, value.Length > MaxValueLength ? value[..MaxValueLength] : value, priority);
        return r switch
        {
            ARecord a => Make(DnsRecordKind.A, a.Address.ToString()),
            AaaaRecord a => Make(DnsRecordKind.AAAA, a.Address.ToString()),
            CNameRecord c => Make(DnsRecordKind.CNAME, Name(c.CanonicalName)),
            MxRecord m => Make(DnsRecordKind.MX, Name(m.Exchange), m.Preference),
            TxtRecord t => Make(DnsRecordKind.TXT, string.Concat(t.Text)),
            NsRecord n => Make(DnsRecordKind.NS, Name(n.NSDName)),
            _ => null
        };
    }

    private static string Name(DnsString s) => s.Value.Length > 1 ? s.Value.TrimEnd('.') : s.Value;
}
