using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;

namespace Platform.Api.Network;

public interface IDialer
{
    Task<Stream> DialAsync(IPEndPoint target, CancellationToken ct);
}

/// <summary>Last barrier: checks the address again right before and after opening the connection.</summary>
public sealed class SocketDialer(PublicAddressPolicy policy) : IDialer
{
    public async Task<Stream> DialAsync(IPEndPoint target, CancellationToken ct)
    {
        if (!policy.IsPublic(target.Address) || target.Port is not (80 or 443)) throw new NetworkToolException(NetworkFailure.BlockedTarget);
        var socket = new Socket(target.AddressFamily, SocketType.Stream, ProtocolType.Tcp) { NoDelay = true };
        try
        {
            await socket.ConnectAsync(target, ct);
            if (socket.RemoteEndPoint is not IPEndPoint remote || !policy.IsPublic(remote.Address)) throw new NetworkToolException(NetworkFailure.BlockedTarget);
            return new NetworkStream(socket, ownsSocket: true);
        }
        catch
        {
            socket.Dispose();
            throw;
        }
    }
}

public sealed record PublicConnection(Stream Stream, IPAddress Address);

/// <summary>
/// Resolves once, validates every answer and connects to one of those exact addresses. The name is never
/// resolved again, so a DNS answer that changes between the check and the connection has no effect.
/// </summary>
public sealed class PublicConnector(IDnsGateway dns, IDialer dialer, PublicAddressPolicy policy, NetworkToolsOptions options)
{
    private const int MaxAttempts = 3;

    public async Task<PublicConnection> ConnectAsync(string host, int port, CancellationToken ct)
    {
        var addresses = await ResolveAsync(host, ct);
        // One internal address is enough to reject the whole name
        if (!addresses.All(policy.IsPublic)) throw new NetworkToolException(NetworkFailure.BlockedTarget);
        var last = new NetworkToolException(NetworkFailure.Unreachable);
        foreach (var address in addresses.Take(MaxAttempts))
        {
            using var attempt = CancellationTokenSource.CreateLinkedTokenSource(ct);
            attempt.CancelAfter(options.StepTimeout);
            try
            {
                return new PublicConnection(await dialer.DialAsync(new IPEndPoint(address, port), attempt.Token), address);
            }
            catch (OperationCanceledException) when (!ct.IsCancellationRequested)
            {
                last = new NetworkToolException(NetworkFailure.Timeout);
            }
            catch (SocketException e)
            {
                last = new NetworkToolException(e.SocketErrorCode switch
                {
                    SocketError.ConnectionRefused => NetworkFailure.Refused,
                    SocketError.TimedOut => NetworkFailure.Timeout,
                    _ => NetworkFailure.Unreachable
                });
            }
        }
        throw last;
    }

    private async Task<List<IPAddress>> ResolveAsync(string host, CancellationToken ct)
    {
        var queries = new[] { DnsRecordKind.A, DnsRecordKind.AAAA }.Select(async kind =>
        {
            try
            {
                return (Answer: (DnsAnswer?)await dns.QueryAsync(host, kind, ct), Error: (NetworkToolException?)null);
            }
            catch (NetworkToolException e)
            {
                return (Answer: null, Error: e);
            }
        });
        var results = await Task.WhenAll(queries);
        var addresses = results.SelectMany(r => r.Answer?.Records ?? []).Where(r => r.Type is DnsRecordKind.A or DnsRecordKind.AAAA).Select(r => IPAddress.Parse(r.Value)).Distinct().ToList();
        if (addresses.Count > 0) return addresses;
        throw results.Select(r => r.Error).FirstOrDefault(e => e is not null) ?? new NetworkToolException(NetworkFailure.NameNotFound);
    }

    /// <summary>
    /// Normal system trust, but without following the download addresses written inside a certificate:
    /// whoever controls the certificate could point them at an internal service.
    /// </summary>
    public static X509ChainPolicy CreateChainPolicy(X509Certificate2Collection? testRoots = null)
    {
        var chain = new X509ChainPolicy { DisableCertificateDownloads = true, RevocationMode = X509RevocationMode.NoCheck, UrlRetrievalTimeout = TimeSpan.FromSeconds(1) };
        chain.ApplicationPolicy.Add(new Oid("1.3.6.1.5.5.7.3.1"));
        if (testRoots is not null)
        {
            chain.TrustMode = X509ChainTrustMode.CustomRootTrust;
            chain.CustomTrustStore.AddRange(testRoots);
        }
        return chain;
    }
}
