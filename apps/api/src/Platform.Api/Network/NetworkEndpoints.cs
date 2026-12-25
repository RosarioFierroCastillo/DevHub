using System.Net;
using System.Net.Sockets;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Platform.Api.Network;

public sealed record DnsRequest(string? Host, string? Type);

public sealed record SiteRequest(string? Url);

public sealed record TlsRequest(string? Host);

/// <summary>Keeps this server from being used to send many requests to the same domain.</summary>
public sealed class TargetLimiter(NetworkToolsOptions options) : IDisposable
{
    private readonly PartitionedRateLimiter<string> _limiter = PartitionedRateLimiter.Create<string, string>(host =>
        RateLimitPartition.GetFixedWindowLimiter(host, _ => new FixedWindowRateLimiterOptions { PermitLimit = options.RequestsPerMinutePerTarget, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));

    public void Take(string host)
    {
        using var lease = _limiter.AttemptAcquire(host);
        if (!lease.IsAcquired) throw new NetworkToolException(NetworkFailure.TargetLimit);
    }

    public void Dispose() => _limiter.Dispose();
}

public static class NetworkEndpoints
{
    public static void AddNetworkTools(this IServiceCollection services, NetworkToolsOptions options)
    {
        services.AddSingleton(options);
        services.TryAddSingleton(new PublicAddressPolicy(options.BlockedNetworks));
        services.TryAddSingleton<IDnsGateway, DnsGateway>();
        services.TryAddSingleton<IDialer, SocketDialer>();
        services.TryAddSingleton<PublicConnector>();
        services.TryAddSingleton<SiteChecker>();
        services.TryAddSingleton<TlsInspector>();
        services.TryAddSingleton<TargetLimiter>();

        services.Configure<ForwardedHeadersOptions>(o =>
        {
            // The client address is only taken from the header when the configured proxy sent it.
            // ASP.NET trusts everyone when both lists are empty, so without a proxy the header is ignored.
            o.ForwardedHeaders = options.TrustedProxies.Count > 0 ? ForwardedHeaders.XForwardedFor : ForwardedHeaders.None;
            o.ForwardLimit = 1;
            o.KnownNetworks.Clear();
            o.KnownProxies.Clear();
            foreach (var n in options.TrustedProxies) o.KnownNetworks.Add(new Microsoft.AspNetCore.HttpOverrides.IPNetwork(n.BaseAddress, n.PrefixLength));
        });

        services.AddRateLimiter(limiter =>
        {
            limiter.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            limiter.OnRejected = async (context, _) =>
            {
                context.HttpContext.Response.Headers.RetryAfter = "60";
                await Problem("CLIENT_LIMIT", StatusCodes.Status429TooManyRequests).ExecuteAsync(context.HttpContext);
            };
            limiter.GlobalLimiter = PartitionedRateLimiter.CreateChained(
                PartitionedRateLimiter.Create<HttpContext, string>(http => IsNetworkPath(http)
                    ? RateLimitPartition.GetSlidingWindowLimiter(ClientKey(http.Connection.RemoteIpAddress), _ => new SlidingWindowRateLimiterOptions { PermitLimit = options.RequestsPerMinutePerClient, Window = TimeSpan.FromMinutes(1), SegmentsPerWindow = 6, QueueLimit = 0 })
                    : RateLimitPartition.GetNoLimiter("other")),
                PartitionedRateLimiter.Create<HttpContext, string>(http => IsNetworkPath(http)
                    ? RateLimitPartition.GetConcurrencyLimiter("all", _ => new ConcurrencyLimiterOptions { PermitLimit = options.MaxConcurrentRequests, QueueLimit = 0 })
                    : RateLimitPartition.GetNoLimiter("other")));
        });
    }

    public static void MapNetworkTools(this WebApplication app)
    {
        var group = app.MapGroup("/api/v1/network").WithTags("Network");

        group.MapGet("/ip", (HttpContext http, PublicAddressPolicy policy) =>
        {
            var address = http.Connection.RemoteIpAddress;
            if (address?.IsIPv4MappedToIPv6 == true) address = address.MapToIPv4();
            // An internal address means the visit did not come through the configured proxy, or is local
            var visible = address is not null && policy.IsPublic(address);
            return Results.Ok(new { observedAtUtc = DateTimeOffset.UtcNow, address = visible ? address!.ToString() : null, version = visible ? (address!.AddressFamily == AddressFamily.InterNetworkV6 ? "IPv6" : "IPv4") : null });
        });

        group.MapPost("/dns", (DnsRequest body, IDnsGateway dns, TargetLimiter targets, NetworkToolsOptions options, HttpContext http) => RunAsync(http, async ct =>
        {
            var host = PublicHost.Normalize(body.Host, allowUnderscore: true);
            if (body.Type is null || !Enum.GetNames<DnsRecordKind>().Contains(body.Type)) throw new NetworkToolException(NetworkFailure.InvalidTarget);
            targets.Take(host);
            using var step = CancellationTokenSource.CreateLinkedTokenSource(ct);
            step.CancelAfter(options.StepTimeout);
            try
            {
                var observed = DateTimeOffset.UtcNow;
                var answer = await dns.QueryAsync(host, Enum.Parse<DnsRecordKind>(body.Type), step.Token);
                return Results.Ok(new { observedAtUtc = observed, host, type = body.Type, answer.Truncated, records = answer.Records.Select(r => new { r.Name, type = r.Type.ToString(), r.TtlSeconds, r.Value, r.Priority }) });
            }
            catch (OperationCanceledException) when (!ct.IsCancellationRequested)
            {
                throw new NetworkToolException(NetworkFailure.Timeout);
            }
        }));

        group.MapPost("/site", (SiteRequest body, SiteChecker checker, TargetLimiter targets, HttpContext http) => RunAsync(http, async ct =>
        {
            var url = PublicHost.NormalizeUrl(body.Url);
            targets.Take(url.IdnHost);
            return Results.Ok(await checker.CheckAsync(url, ct));
        }));

        group.MapPost("/tls", (TlsRequest body, TlsInspector inspector, TargetLimiter targets, HttpContext http) => RunAsync(http, async ct =>
        {
            var host = PublicHost.Normalize(body.Host);
            targets.Take(host);
            return Results.Ok(await inspector.InspectAsync(host, ct));
        }));
    }

    private static async Task<IResult> RunAsync(HttpContext http, Func<CancellationToken, Task<IResult>> action)
    {
        try
        {
            return await action(http.RequestAborted);
        }
        catch (NetworkToolException e)
        {
            return Problem(e.Code, e.Code switch
            {
                NetworkFailure.InvalidTarget or NetworkFailure.BlockedTarget => StatusCodes.Status400BadRequest,
                NetworkFailure.TargetLimit => StatusCodes.Status429TooManyRequests,
                _ => StatusCodes.Status502BadGateway
            });
        }
        catch (OperationCanceledException) when (http.RequestAborted.IsCancellationRequested)
        {
            return Results.StatusCode(StatusCodes.Status499ClientClosedRequest);
        }
        catch (Exception e)
        {
            // Only the type: messages may contain the consulted domain
            http.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger("NetworkTools").LogError("Unexpected {ExceptionType} in {Path}", e.GetType().Name, http.Request.Path.Value);
            return Problem("UNEXPECTED", StatusCodes.Status500InternalServerError);
        }
    }

    private static IResult Problem(string code, int status) =>
        Results.Problem(title: "Network tool", detail: "La consulta no se pudo completar.", statusCode: status, extensions: new Dictionary<string, object?> { ["code"] = code });

    private static bool IsNetworkPath(HttpContext http) => http.Request.Path.StartsWithSegments("/api/v1/network");

    /// <summary>One home or office usually controls a whole IPv6 /64, so it counts as one client</summary>
    internal static string ClientKey(IPAddress? address)
    {
        if (address is null) return "unknown";
        if (address.IsIPv4MappedToIPv6) address = address.MapToIPv4();
        return address.AddressFamily == AddressFamily.InterNetworkV6 ? Convert.ToHexString(address.GetAddressBytes().AsSpan(0, 8)) : address.ToString();
    }
}
