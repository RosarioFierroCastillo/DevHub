using System.Diagnostics;
using System.Net;
using System.Net.Security;
using System.Security.Cryptography.X509Certificates;

namespace Platform.Api.Network;

public sealed record SiteHop(string Url, int Status, long LatencyMs, string Address);

public sealed record SiteReport(DateTimeOffset ObservedAtUtc, IReadOnlyList<SiteHop> Hops, string? Failure, string? FailedUrl);

public sealed class SiteChecker(PublicConnector connector, NetworkToolsOptions options)
{
    internal X509Certificate2Collection? TestRoots { get; init; }

    /// <summary>Reads only the response headers; the body is never downloaded.</summary>
    public async Task<SiteReport> CheckAsync(Uri start, CancellationToken ct)
    {
        var observed = DateTimeOffset.UtcNow;
        var hops = new List<SiteHop>();
        var url = start;
        SiteReport Failed(string code, string? target) => new(observed, hops, code, target);

        using var total = CancellationTokenSource.CreateLinkedTokenSource(ct);
        total.CancelAfter(options.TotalTimeout);
        for (var redirects = 0; ; redirects++)
        {
            Uri? next;
            try
            {
                (var hop, next) = await RequestAsync(url, total.Token, ct);
                hops.Add(hop);
            }
            catch (NetworkToolException e) when (hops.Count > 0 || e.Code != NetworkFailure.BlockedTarget)
            {
                return Failed(e.Code == NetworkFailure.BlockedTarget ? NetworkFailure.RedirectBlocked : e.Code, url.AbsoluteUri);
            }
            if (next is null) return new SiteReport(observed, hops, null, null);
            if (redirects == NetworkToolsOptions.MaxRedirects) return Failed(NetworkFailure.RedirectLimit, null);
            try
            {
                url = PublicHost.NormalizeUrl(next);
            }
            catch (NetworkToolException)
            {
                return Failed(NetworkFailure.RedirectBlocked, null);
            }
        }
    }

    private async Task<(SiteHop Hop, Uri? Next)> RequestAsync(Uri url, CancellationToken total, CancellationToken client)
    {
        IPAddress? address = null;
        using var step = CancellationTokenSource.CreateLinkedTokenSource(total);
        // A new handler for each step: nothing is reused, and every connection goes through the validated connector
        using var handler = new SocketsHttpHandler
        {
            AllowAutoRedirect = false,
            UseProxy = false,
            UseCookies = false,
            AutomaticDecompression = DecompressionMethods.None,
            MaxResponseHeadersLength = 32,
            MaxResponseDrainSize = 0,
            ActivityHeadersPropagator = null,
            SslOptions = new SslClientAuthenticationOptions { CertificateChainPolicy = PublicConnector.CreateChainPolicy(TestRoots) },
            ConnectCallback = async (context, token) =>
            {
                var connection = await connector.ConnectAsync(context.DnsEndPoint.Host, context.DnsEndPoint.Port, token);
                address = connection.Address;
                // Slow connections have their own limit; from here the server has this long to send its headers
                step.CancelAfter(options.StepTimeout);
                return connection.Stream;
            }
        };
        using var http = new HttpClient(handler) { Timeout = System.Threading.Timeout.InfiniteTimeSpan };
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        request.Headers.UserAgent.ParseAdd("SiteStatusCheck/1.0");
        request.Headers.Accept.ParseAdd("*/*");
        request.Headers.ConnectionClose = true;
        var watch = Stopwatch.StartNew();
        try
        {
            using var response = await http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, step.Token);
            var hop = new SiteHop(url.AbsoluteUri, (int)response.StatusCode, watch.ElapsedMilliseconds, address?.ToString() ?? string.Empty);
            var redirect = response.StatusCode is HttpStatusCode.MovedPermanently or HttpStatusCode.Found or HttpStatusCode.SeeOther or HttpStatusCode.TemporaryRedirect or HttpStatusCode.PermanentRedirect;
            var location = redirect ? response.Headers.Location : null;
            return (hop, location is null ? null : new Uri(url, location));
        }
        catch (OperationCanceledException) when (!client.IsCancellationRequested)
        {
            throw new NetworkToolException(NetworkFailure.Timeout);
        }
        catch (HttpRequestException e)
        {
            for (Exception? inner = e; inner is not null; inner = inner.InnerException)
                if (inner is NetworkToolException known) throw new NetworkToolException(known.Code);
            throw new NetworkToolException(e.HttpRequestError == HttpRequestError.SecureConnectionError ? NetworkFailure.TlsFailed : NetworkFailure.ProtocolError);
        }
        catch (Exception e) when (e is IOException or UriFormatException or InvalidOperationException)
        {
            throw new NetworkToolException(NetworkFailure.ProtocolError);
        }
    }
}
