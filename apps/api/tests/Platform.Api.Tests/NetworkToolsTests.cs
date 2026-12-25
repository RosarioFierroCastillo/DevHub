using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Json;
using System.Net.Security;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using Platform.Api.Network;
using Xunit;

namespace Platform.Api.Tests;

/// <summary>Controlled answers: no test in this file uses the internet. The address policy is always the real one.</summary>
public sealed class NetworkToolsTests : IDisposable
{
    private const string PublicIp = "93.184.215.14";
    private readonly FakeDns _dns = new();
    private readonly FakeServer _server = new();
    private readonly PublicAddressPolicy _policy = new();
    private NetworkToolsOptions _options = new() { StepTimeout = TimeSpan.FromSeconds(2), TotalTimeout = TimeSpan.FromSeconds(4) };

    public void Dispose() => _server.Dispose();

    private PublicConnector Connector => new(_dns, _server, _policy, _options);
    private SiteChecker Checker(X509Certificate2Collection? roots = null) => new(Connector, _options) { TestRoots = roots };
    private Task<SiteReport> Check(string url, X509Certificate2Collection? roots = null) => Checker(roots).CheckAsync(PublicHost.NormalizeUrl(url), default);

    [Fact]
    public async Task Site_ReportsStatusAndFollowsSafeRedirects()
    {
        _dns.Set("a.com", PublicIp);
        _dns.Set("b.com", "1.1.1.1");
        _server.Http = r => r.Contains("Host: a.com") ? "HTTP/1.1 301 Moved\r\nLocation: http://b.com/fin?x=1\r\n\r\n" : "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n";
        var report = await Check("http://a.com/");
        Assert.Null(report.Failure);
        Assert.Equal([(301, "http://a.com/", PublicIp), (404, "http://b.com/fin?x=1", "1.1.1.1")], report.Hops.Select(h => (h.Status, h.Url, h.Address)));
        Assert.Equal([$"{PublicIp}:80", "1.1.1.1:80"], _server.Dialed);
        var request = _server.Requests.First();
        Assert.StartsWith("GET / HTTP/1.1", request);
        foreach (var header in new[] { "Cookie", "traceparent", "Referer", "Authorization", "Accept-Encoding" }) Assert.DoesNotContain(header, request, StringComparison.OrdinalIgnoreCase);
    }

    [Theory]
    [InlineData("http://127.0.0.1/")]
    [InlineData("http://169.254.169.254/latest/meta-data/")]
    [InlineData("http://[::1]/")]
    [InlineData("http://localhost/")]
    [InlineData("http://postgres:5432/")]
    [InlineData("http://a.com:22/")]
    [InlineData("http://user:clave@b.com/")]
    [InlineData("file:///etc/passwd")]
    [InlineData("ftp://b.com/")]
    [InlineData("//0x7f.1/")]
    [InlineData("http://interno.com/")]
    public async Task Site_NeverFollowsRedirectsToForbiddenTargets(string location)
    {
        _dns.Set("a.com", PublicIp);
        _dns.Set("interno.com", "10.0.0.5");
        _server.Http = _ => $"HTTP/1.1 302 Found\r\nLocation: {location}\r\n\r\n";
        var report = await Check("http://a.com/");
        Assert.Equal(NetworkFailure.RedirectBlocked, report.Failure);
        Assert.Equal([$"{PublicIp}:80"], _server.Dialed);
        Assert.DoesNotContain("10.0.0.5", JsonSerializer.Serialize(report));
    }

    [Fact]
    public async Task Site_StopsAfterThreeRedirects()
    {
        _dns.Set("a.com", PublicIp);
        _server.Http = _ => "HTTP/1.1 302 Found\r\nLocation: /otra\r\n\r\n";
        var report = await Check("http://a.com/");
        Assert.Equal((NetworkFailure.RedirectLimit, 4), (report.Failure, report.Hops.Count));
    }

    [Theory]
    [InlineData("127.0.0.1")]
    [InlineData("169.254.169.254")]
    [InlineData("::1")]
    [InlineData("::ffff:192.168.0.1")]
    [InlineData("93.184.215.14", "10.0.0.1")]
    [InlineData("93.184.215.14", "fd00::1")]
    public async Task Connector_RejectsNamesWithAnyInternalAddress(params string[] addresses)
    {
        _dns.Set("a.com", addresses);
        var e = await Assert.ThrowsAsync<NetworkToolException>(() => Connector.ConnectAsync("a.com", 443, default));
        Assert.Equal(NetworkFailure.BlockedTarget, e.Code);
        Assert.Empty(_server.Dialed);
    }

    [Fact]
    public async Task Connector_ResolvesOnceSoRebindingHasNoEffect()
    {
        // First answer public, every later one internal
        var answers = 0;
        _dns.Custom = (_, kind) => kind == DnsRecordKind.A ? [++answers == 1 ? PublicIp : "127.0.0.1"] : [];
        _server.Http = _ => "HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n";
        var report = await Check("http://a.com/");
        Assert.Null(report.Failure);
        Assert.Equal(1, answers);
        Assert.Equal([$"{PublicIp}:80"], _server.Dialed);
    }

    [Fact]
    public async Task Site_DistinguishesFailuresAndLimitsTimeAndSize()
    {
        Assert.Equal(NetworkFailure.NameNotFound, (await Check("http://noexiste.com/")).Failure);
        _dns.Set("a.com", PublicIp);
        _server.Error = SocketError.ConnectionRefused;
        Assert.Equal(NetworkFailure.Refused, (await Check("http://a.com/")).Failure);
        _server.Error = null;
        _server.Http = _ => "esto no es http\r\n\r\n";
        Assert.Equal(NetworkFailure.ProtocolError, (await Check("http://a.com/")).Failure);
        _server.Http = _ => $"HTTP/1.1 200 OK\r\nX-Grande: {new string('a', 200_000)}\r\n\r\n";
        Assert.Equal(NetworkFailure.ProtocolError, (await Check("http://a.com/")).Failure);
        _server.Http = _ => null;
        var started = DateTime.UtcNow;
        Assert.Equal(NetworkFailure.Timeout, (await Check("http://a.com/")).Failure);
        Assert.InRange((DateTime.UtcNow - started).TotalSeconds, 1, 5);
    }

    [Fact]
    public async Task Site_GivesASlowConnectionItsOwnTimeAndTriesTheNextAddress()
    {
        _dns.Set("a.com", PublicIp);
        _server.ConnectDelay = TimeSpan.FromSeconds(1.5);
        _server.Http = _ =>
        {
            Thread.Sleep(1000);
            return "HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n";
        };
        // Together they exceed one 2 s step, but neither does on its own
        Assert.Null((await Check("http://a.com/")).Failure);

        _dns.Set("b.com", PublicIp, "1.1.1.1");
        _server.ConnectDelay = TimeSpan.FromSeconds(10);
        Assert.Equal(NetworkFailure.Timeout, (await Check("http://b.com/")).Failure);
        Assert.Equal([$"{PublicIp}:80", $"{PublicIp}:80", "1.1.1.1:80"], _server.Dialed);
    }

    [Fact]
    public async Task Tls_AcceptsATrustedCertificateAndReportsItsData()
    {
        _dns.Set("a.com", PublicIp);
        var (certificate, root) = Issue("a.com", DateTimeOffset.UtcNow.AddDays(-1), DateTimeOffset.UtcNow.AddDays(30));
        _server.Certificate = certificate;
        var report = await new TlsInspector(Connector, _options) { TestRoots = [root] }.InspectAsync("a.com", default);
        Assert.True(report.Valid, string.Join(',', report.Issues));
        Assert.Empty(report.Issues);
        Assert.StartsWith("TLS 1.", report.Protocol);
        Assert.Equal(["a.com", "www.a.com"], report.Names);
        Assert.Equal("ECDSA 256", report.Key);
        Assert.Equal(Convert.ToHexString(SHA256.HashData(certificate.RawData)), report.Sha256);
        Assert.Equal([$"{PublicIp}:443"], _server.Dialed);
        _server.Http = _ => "HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n";
        Assert.Equal(200, (await Check("https://a.com/", [root])).Hops.Single().Status);
    }

    [Fact]
    public async Task Tls_ExplainsInvalidCertificatesWithoutAcceptingThem()
    {
        _dns.Set("a.com", PublicIp);
        var now = DateTimeOffset.UtcNow;
        foreach (var (name, from, to, trusted, expected) in new[]
        {
            ("a.com", now.AddDays(-30), now.AddDays(-1), true, "EXPIRED"),
            ("a.com", now.AddDays(1), now.AddDays(30), true, "NOT_YET_VALID"),
            ("otro.com", now.AddDays(-1), now.AddDays(30), true, "NAME_MISMATCH"),
            ("a.com", now.AddDays(-1), now.AddDays(30), false, "INCOMPLETE_CHAIN"),
        })
        {
            var (certificate, root) = Issue(name, from, to);
            _server.Certificate = certificate;
            _server.Http = _ => "HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n";
            var requests = _server.Requests.Count;
            var report = await new TlsInspector(Connector, _options) { TestRoots = trusted ? [root] : null }.InspectAsync("a.com", default);
            Assert.False(report.Valid);
            Assert.Null(report.Protocol);
            Assert.Equal([expected], report.Issues);
            Assert.Equal(NetworkFailure.TlsFailed, (await Check("https://a.com/", trusted ? [root] : null)).Failure);
            Assert.Equal(requests, _server.Requests.Count);
        }
    }

    [Fact]
    public async Task Tls_DoesNotDownloadAnythingNamedInsideTheCertificate()
    {
        // The certificate asks to fetch its issuer from a local address, where a listener counts visits
        using var trap = new TcpListener(IPAddress.Loopback, 0);
        trap.Start();
        var visits = 0;
        _ = Task.Run(async () =>
        {
            try
            {
                while (true)
                {
                    using var visitor = await trap.AcceptTcpClientAsync();
                    Interlocked.Increment(ref visits);
                }
            }
            catch (Exception e) when (e is SocketException or ObjectDisposedException)
            {
            }
        });
        X509Certificate2 Trapped(string path) => Issue("a.com", DateTimeOffset.UtcNow.AddDays(-1), DateTimeOffset.UtcNow.AddDays(30), $"http://127.0.0.1:{((IPEndPoint)trap.LocalEndpoint).Port}/{path}.crt").Certificate;
        async Task<int> VisitsWhenBuilding(string path, X509ChainPolicy policy)
        {
            visits = 0;
            using var chain = new X509Chain { ChainPolicy = policy };
            using var publicPart = new X509Certificate2(Trapped(path).RawData);
            Assert.False(chain.Build(publicPart));
            await Task.Delay(300);
            return visits;
        }
        Assert.Equal(0, await VisitsWhenBuilding("protegido", PublicConnector.CreateChainPolicy()));
        // Control: without the protection the same certificate does cause a visit
        var unprotected = PublicConnector.CreateChainPolicy();
        unprotected.DisableCertificateDownloads = false;
        Assert.Equal(1, await VisitsWhenBuilding("control", unprotected));

        // Whole path. When the fake server runs on Windows, the system visits the address once on the server's behalf.
        _dns.Set("a.com", PublicIp);
        _server.Certificate = Trapped("completo");
        visits = 0;
        Assert.False((await new TlsInspector(Connector, _options).InspectAsync("a.com", default)).Valid);
        await Task.Delay(300);
        Assert.Equal(OperatingSystem.IsWindows() ? 1 : 0, visits);
    }

    [Fact]
    public async Task Tls_FailsCleanlyWhenThePortDoesNotSpeakTls()
    {
        _dns.Set("a.com", PublicIp);
        _server.Http = _ => "HTTP/1.1 400 Bad Request\r\n\r\n";
        _server.PlainOn443 = true;
        var e = await Assert.ThrowsAsync<NetworkToolException>(() => new TlsInspector(Connector, _options).InspectAsync("a.com", default));
        Assert.Contains(e.Code, new[] { NetworkFailure.TlsFailed, NetworkFailure.Timeout });
    }

    [Fact]
    public async Task Api_ServesOnlyNetworkRoutesAndValidatesInput()
    {
        _dns.Set("a.com", PublicIp);
        await using var factory = CreateApi();
        using var client = factory.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health/live")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/v1/tools")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/health/ready")).StatusCode);

        var dns = await client.PostAsJsonAsync("/api/v1/network/dns", new { host = "A.com", type = "A" });
        var json = await dns.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(PublicIp, json.GetProperty("records")[0].GetProperty("value").GetString());
        Assert.Equal("a.com", json.GetProperty("host").GetString());

        foreach (var (path, body, status, code) in new (string, object, int, string)[]
        {
            ("dns", new { host = "localhost", type = "A" }, 400, "INVALID_TARGET"),
            ("dns", new { host = "x.internal", type = "A" }, 400, "BLOCKED_TARGET"),
            ("dns", new { host = "a.com", type = "ANY" }, 400, "INVALID_TARGET"),
            ("dns", new { host = "a.com", type = "0" }, 400, "INVALID_TARGET"),
            ("dns", new { host = "noexiste.com", type = "A" }, 502, "NAME_NOT_FOUND"),
            ("site", new { url = "http://127.0.0.1/" }, 400, "INVALID_TARGET"),
            ("tls", new { host = "10.0.0.1" }, 400, "INVALID_TARGET"),
        })
        {
            var response = await client.PostAsJsonAsync($"/api/v1/network/{path}", body);
            Assert.Equal(status, (int)response.StatusCode);
            var problem = await response.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal(code, problem.GetProperty("code").GetString());
        }
        Assert.Empty(_server.Dialed);
        Assert.Equal(HttpStatusCode.UnsupportedMediaType, (await client.PostAsync("/api/v1/network/site", new StringContent("url=http://a.com", Encoding.UTF8, "application/x-www-form-urlencoded"))).StatusCode);
    }

    [Fact]
    public async Task Api_IsAbsentWhenDisabled()
    {
        await using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync("/api/v1/network/ip")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsJsonAsync("/api/v1/network/site", new { url = "http://a.com/" })).StatusCode);
    }

    [Theory]
    [InlineData("172.31.251.9", "8.8.8.8", "8.8.8.8")] // from the proxy
    [InlineData("172.31.251.9", "1.2.3.4, 8.8.8.8", "8.8.8.8")] // the visitor added a false address
    [InlineData("9.9.9.9", "8.8.8.8", "9.9.9.9")] // not the proxy: header ignored
    [InlineData("172.31.251.9", null, null)] // internal addresses are never shown
    public async Task Ip_TrustsOnlyTheConfiguredProxy(string connection, string? header, string? expected)
    {
        await using var factory = CreateApi(connection, ("TRUSTED_PROXY_CIDRS", "172.31.251.0/28"));
        Assert.Equal(expected, await ReadIp(factory, header));
    }

    [Fact]
    public async Task Ip_IgnoresTheHeaderWhenNoProxyIsConfigured()
    {
        await using var factory = CreateApi("9.9.9.9");
        Assert.Equal("9.9.9.9", await ReadIp(factory, "8.8.8.8"));
    }

    [Fact]
    public async Task Limits_ApplyPerClientEvenWithFalseHeaders()
    {
        await using var factory = CreateApi("9.9.9.9", ("NETWORK_REQUESTS_PER_MINUTE", "3"));
        using var client = factory.CreateClient();
        var codes = new List<int>();
        for (var i = 0; i < 5; i++)
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, "/api/v1/network/ip");
            request.Headers.Add("X-Forwarded-For", $"8.8.8.{i}");
            var response = await client.SendAsync(request);
            codes.Add((int)response.StatusCode);
            if (i == 4) Assert.Equal("CLIENT_LIMIT", (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("code").GetString());
        }
        Assert.Equal([200, 200, 200, 429, 429], codes);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/health/live")).StatusCode);
    }

    [Fact]
    public async Task Limits_ApplyPerTargetAndToSimultaneousRequests()
    {
        _dns.Set("a.com", PublicIp);
        _dns.Set("b.com", PublicIp);
        await using var factory = CreateApi("9.9.9.9", ("NETWORK_TARGET_REQUESTS_PER_MINUTE", "2"), ("NETWORK_MAX_CONCURRENCY", "1"));
        using var client = factory.CreateClient();
        async Task<int> Ask(string host) => (int)(await client.PostAsJsonAsync("/api/v1/network/dns", new { host, type = "A" })).StatusCode;
        var codes = new List<int>();
        foreach (var host in new[] { "a.com", "a.com", "A.com.", "b.com" }) codes.Add(await Ask(host));
        Assert.Equal([200, 200, 429, 200], codes);

        var hold = new TaskCompletionSource();
        _dns.Wait = hold.Task;
        var slow = Ask("c.com");
        for (var i = 0; i < 100 && _dns.Waiting == 0; i++) await Task.Delay(20);
        Assert.Equal(429, await Ask("d.com"));
        hold.SetResult();
        Assert.Equal(502, await slow);
    }

    [Fact]
    public async Task Logs_NeverContainTheConsultedDomain()
    {
        var logs = new CapturingLogs();
        _dns.Custom = (_, _) => throw new InvalidOperationException("detalle de secreto-consultado.com");
        await using var factory = CreateApi("9.9.9.9", logs);
        using var client = factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/v1/network/dns", new { host = "secreto-consultado.com", type = "A" });
        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.DoesNotContain("secreto", await response.Content.ReadAsStringAsync());
        Assert.Contains(logs.Lines, l => l.Contains("InvalidOperationException"));
        Assert.DoesNotContain(logs.Lines, l => l.Contains("secreto"));
    }

    [Fact]
    public void ClientKey_GroupsAnIpv6HomeNetwork()
    {
        Assert.Equal(NetworkEndpoints.ClientKey(IPAddress.Parse("2a00:1:2:3::1")), NetworkEndpoints.ClientKey(IPAddress.Parse("2a00:1:2:3:ffff::9")));
        Assert.NotEqual(NetworkEndpoints.ClientKey(IPAddress.Parse("2a00:1:2:3::1")), NetworkEndpoints.ClientKey(IPAddress.Parse("2a00:1:2:4::1")));
        Assert.Equal("1.2.3.4", NetworkEndpoints.ClientKey(IPAddress.Parse("::ffff:1.2.3.4")));
    }

    private static async Task<string?> ReadIp(WebApplicationFactory<Program> factory, string? header)
    {
        using var client = factory.CreateClient();
        if (header is not null) client.DefaultRequestHeaders.Add("X-Forwarded-For", header);
        return (await client.GetFromJsonAsync<JsonElement>("/api/v1/network/ip")).GetProperty("address").GetString();
    }

    private WebApplicationFactory<Program> CreateApi(string remote = "9.9.9.9", params (string Key, string Value)[] settings) => CreateApi(remote, null, settings);

    private WebApplicationFactory<Program> CreateApi(string remote, CapturingLogs? logs, params (string Key, string Value)[] settings) =>
        new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseSetting("ENABLE_NETWORK_TOOLS", "true");
            builder.UseSetting("NETWORK_DNS_SERVERS", "192.0.2.1");
            foreach (var (key, value) in settings) builder.UseSetting(key, value);
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IDnsGateway>().AddSingleton<IDnsGateway>(_dns);
                services.RemoveAll<IDialer>().AddSingleton<IDialer>(_server);
                services.Insert(0, ServiceDescriptor.Singleton<IStartupFilter>(new RemoteAddress(IPAddress.Parse(remote))));
                if (logs is not null) services.AddLogging(l => l.AddProvider(logs).SetMinimumLevel(LogLevel.Trace));
            });
        });

    private static (X509Certificate2 Certificate, X509Certificate2 Root) Issue(string name, DateTimeOffset from, DateTimeOffset to, string? issuerUrl = null)
    {
        using var rootKey = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        var rootRequest = new CertificateRequest($"CN=Raiz de prueba {Guid.NewGuid():N}", rootKey, HashAlgorithmName.SHA256);
        rootRequest.CertificateExtensions.Add(new X509BasicConstraintsExtension(true, false, 0, true));
        rootRequest.CertificateExtensions.Add(new X509SubjectKeyIdentifierExtension(rootRequest.PublicKey, false));
        var root = rootRequest.CreateSelfSigned(DateTimeOffset.UtcNow.AddYears(-1), DateTimeOffset.UtcNow.AddYears(1));
        using var key = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        var request = new CertificateRequest($"CN={name}", key, HashAlgorithmName.SHA256);
        var names = new SubjectAlternativeNameBuilder();
        names.AddDnsName(name);
        names.AddDnsName($"www.{name}");
        request.CertificateExtensions.Add(names.Build());
        request.CertificateExtensions.Add(new X509EnhancedKeyUsageExtension([new Oid("1.3.6.1.5.5.7.3.1")], false));
        if (issuerUrl is not null) request.CertificateExtensions.Add(new X509AuthorityInformationAccessExtension(null, [issuerUrl]));
        using var signed = request.Create(root, from, to, RandomNumberGenerator.GetBytes(8));
        using var withKey = signed.CopyWithPrivateKey(key);
        // Windows cannot use an in-memory key for a TLS server
        return (new X509Certificate2(withKey.Export(X509ContentType.Pfx)), new X509Certificate2(root.RawData));
    }

    private sealed class RemoteAddress(IPAddress address) : IStartupFilter
    {
        public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
        {
            app.Use((context, following) =>
            {
                context.Connection.RemoteIpAddress = address;
                return following(context);
            });
            next(app);
        };
    }

    private sealed class CapturingLogs : ILoggerProvider, ILogger
    {
        public ConcurrentQueue<string> Lines { get; } = new();
        public ILogger CreateLogger(string categoryName) => this;
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel logLevel) => true;
        public void Log<TState>(LogLevel level, EventId id, TState state, Exception? exception, Func<TState, Exception?, string> format) => Lines.Enqueue($"{format(state, exception)} {exception}");
        public void Dispose() { }
    }

    private sealed class FakeDns : IDnsGateway
    {
        private readonly Dictionary<string, string[]> _names = [];
        private int _waiting;
        public Func<string, DnsRecordKind, string[]>? Custom { get; set; }
        public Task? Wait { get; set; }
        public int Waiting => _waiting;
        public void Set(string host, params string[] addresses) => _names[host] = addresses;

        public async Task<DnsAnswer> QueryAsync(string host, DnsRecordKind kind, CancellationToken ct)
        {
            if (Wait is not null)
            {
                Interlocked.Increment(ref _waiting);
                await Wait.WaitAsync(ct);
            }
            var values = Custom?.Invoke(host, kind) ?? (_names.TryGetValue(host, out var known) ? known : throw new NetworkToolException(NetworkFailure.NameNotFound));
            return new DnsAnswer(values.Where(v => v.Contains(':') == (kind == DnsRecordKind.AAAA)).Select(v => new DnsRecord(host, kind, 60, v)).ToList(), false);
        }
    }

    /// <summary>Stands in for the internet: records every address dialed and answers from a local listener.</summary>
    private sealed class FakeServer : IDialer, IDisposable
    {
        private readonly TcpListener _listener = new(IPAddress.Loopback, 0);
        private readonly ConcurrentDictionary<int, int> _targets = new();
        public ConcurrentQueue<string> Dialed { get; } = new();
        public ConcurrentQueue<string> Requests { get; } = new();
        public Func<string, string?> Http { get; set; } = _ => null;
        public X509Certificate2? Certificate { get; set; }
        public SocketError? Error { get; set; }
        public TimeSpan ConnectDelay { get; set; }
        public bool PlainOn443 { get; set; }

        public FakeServer()
        {
            _listener.Start();
            _ = AcceptAsync();
        }

        public async Task<Stream> DialAsync(IPEndPoint target, CancellationToken ct)
        {
            Dialed.Enqueue(target.ToString());
            if (Error is { } error) throw new SocketException((int)error);
            await Task.Delay(ConnectDelay, ct);
            var socket = new Socket(AddressFamily.InterNetwork, SocketType.Stream, ProtocolType.Tcp);
            socket.Bind(new IPEndPoint(IPAddress.Loopback, 0));
            _targets[((IPEndPoint)socket.LocalEndPoint!).Port] = target.Port;
            await socket.ConnectAsync(_listener.LocalEndpoint, ct);
            return new NetworkStream(socket, ownsSocket: true);
        }

        private async Task AcceptAsync()
        {
            try
            {
                while (true) _ = ServeAsync(await _listener.AcceptTcpClientAsync());
            }
            catch (Exception e) when (e is SocketException or ObjectDisposedException)
            {
            }
        }

        private async Task ServeAsync(TcpClient client)
        {
            using (client)
            {
                try
                {
                    Stream stream = client.GetStream();
                    if (_targets[((IPEndPoint)client.Client.RemoteEndPoint!).Port] == 443 && !PlainOn443)
                    {
                        var tls = new SslStream(stream);
                        // Offline: otherwise this fake server itself would fetch the address written in its certificate
                        await tls.AuthenticateAsServerAsync(new SslServerAuthenticationOptions { ServerCertificateContext = SslStreamCertificateContext.Create(Certificate!, null, offline: true) });
                        stream = tls;
                    }
                    var buffer = new byte[16 * 1024];
                    var length = await stream.ReadAsync(buffer);
                    if (length == 0) return;
                    var request = Encoding.ASCII.GetString(buffer, 0, length);
                    Requests.Enqueue(request);
                    if (Http(request) is { } answer) await stream.WriteAsync(Encoding.ASCII.GetBytes(answer));
                    else await Task.Delay(TimeSpan.FromSeconds(10));
                }
                catch (Exception e) when (e is IOException or System.Security.Authentication.AuthenticationException or ObjectDisposedException or System.ComponentModel.Win32Exception)
                {
                }
            }
        }

        public void Dispose() => _listener.Stop();
    }
}
