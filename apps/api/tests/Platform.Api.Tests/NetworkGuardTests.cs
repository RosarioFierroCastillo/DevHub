using System.Net;
using Microsoft.Extensions.Configuration;
using Platform.Api.Configuration;
using Platform.Api.Network;
using Xunit;

namespace Platform.Api.Tests;

public sealed class NetworkGuardTests
{
    [Theory]
    [InlineData("0.0.0.0")]
    [InlineData("10.1.2.3")]
    [InlineData("100.64.0.1")]
    [InlineData("100.100.100.200")]
    [InlineData("127.0.0.1")]
    [InlineData("127.255.255.254")]
    [InlineData("169.254.169.254")]
    [InlineData("168.63.129.16")]
    [InlineData("172.16.0.1")]
    [InlineData("172.31.255.255")]
    [InlineData("192.0.0.192")]
    [InlineData("192.0.2.1")]
    [InlineData("192.88.99.1")]
    [InlineData("192.168.1.1")]
    [InlineData("198.18.0.1")]
    [InlineData("198.51.100.1")]
    [InlineData("203.0.113.1")]
    [InlineData("224.0.0.1")]
    [InlineData("240.0.0.1")]
    [InlineData("255.255.255.255")]
    [InlineData("::")]
    [InlineData("::1")]
    [InlineData("::ffff:127.0.0.1")]
    [InlineData("::ffff:10.0.0.1")]
    [InlineData("::ffff:169.254.169.254")]
    [InlineData("::127.0.0.1")]
    [InlineData("64:ff9b::7f00:1")]
    [InlineData("64:ff9b:1::1")]
    [InlineData("100::1")]
    [InlineData("2001::1")]
    [InlineData("2001:db8::1")]
    [InlineData("2002:7f00:1::1")]
    [InlineData("3fff::1")]
    [InlineData("4000::1")]
    [InlineData("fc00::1")]
    [InlineData("fd00:ec2::254")]
    [InlineData("fe80::1")]
    [InlineData("fe80::1%3")]
    [InlineData("fec0::1")]
    [InlineData("ff02::1")]
    public void NonGlobalAddressesAreRejected(string address) => Assert.False(new PublicAddressPolicy().IsPublic(IPAddress.Parse(address)));

    [Theory]
    [InlineData("1.1.1.1")]
    [InlineData("93.184.215.14")]
    [InlineData("172.15.255.255")]
    [InlineData("172.32.0.1")]
    [InlineData("100.128.0.1")]
    [InlineData("::ffff:1.1.1.1")]
    [InlineData("2606:4700:4700::1111")]
    [InlineData("2a00:1450:4001:80b::200e")]
    public void GlobalAddressesAreAccepted(string address) => Assert.True(new PublicAddressPolicy().IsPublic(IPAddress.Parse(address)));

    [Fact]
    public void OperatorCanBlockItsOwnPublicNetwork()
    {
        var policy = new PublicAddressPolicy([IPNetwork.Parse("1.1.1.0/24")]);
        Assert.False(policy.IsPublic(IPAddress.Parse("1.1.1.1")));
        Assert.False(policy.IsPublic(IPAddress.Parse("::ffff:1.1.1.1")));
        Assert.True(policy.IsPublic(IPAddress.Parse("1.1.2.1")));
    }

    [Theory]
    [InlineData("127.0.0.1")]
    [InlineData("127.1")]
    [InlineData("2130706433")]
    [InlineData("0x7f000001")]
    [InlineData("0x7f.0.0.0x1")]
    [InlineData("0177.0.0.1")]
    [InlineData("[::1]")]
    [InlineData("::1")]
    [InlineData("１２７.０.０.１")]
    [InlineData("localhost")]
    [InlineData("LOCALHOST.")]
    [InlineData("api")]
    [InlineData("a.localhost")]
    [InlineData("metadata.google.internal")]
    [InlineData("router.lan")]
    [InlineData("equipo.local")]
    [InlineData("1.0.0.127.in-addr.arpa")]
    [InlineData("a..com")]
    [InlineData("-a.com")]
    [InlineData("a_b.com")]
    [InlineData("a b.com")]
    [InlineData("a.com\n")]
    [InlineData("a\0.com")]
    [InlineData("a.com:22")]
    [InlineData("a.com/x")]
    [InlineData("user@a.com")]
    [InlineData("a.com..")]
    [InlineData("")]
    [InlineData(null)]
    public void OnlyPublicDomainNamesAreAccepted(string? host)
    {
        // Surrounding blanks are removed; blanks inside are not tolerated
        if (host == "a.com\n") Assert.Equal("a.com", PublicHost.Normalize(host));
        else Assert.Throws<NetworkToolException>(() => PublicHost.Normalize(host));
    }

    [Fact]
    public void DomainNamesAreNormalized()
    {
        Assert.Equal("www.ejemplo.com", PublicHost.Normalize(" WWW.Ejemplo.com. "));
        Assert.Equal("xn--maana-pta.com", PublicHost.Normalize("mañana.com"));
        Assert.Equal("_dmarc.ejemplo.com", PublicHost.Normalize("_dmarc.ejemplo.com", allowUnderscore: true));
        Assert.Throws<NetworkToolException>(() => PublicHost.Normalize(new string('a', 64) + ".com"));
        Assert.Throws<NetworkToolException>(() => PublicHost.Normalize(string.Join('.', Enumerable.Repeat("abcdefgh", 40)) + ".com"));
    }

    [Theory]
    [InlineData("ftp://a.com/")]
    [InlineData("file:///etc/passwd")]
    [InlineData("gopher://a.com/")]
    [InlineData("javascript:alert(1)")]
    [InlineData("//a.com/")]
    [InlineData("a.com")]
    [InlineData("http://a.com:22/")]
    [InlineData("http://a.com:443/")]
    [InlineData("https://a.com:80/")]
    [InlineData("http://a.com:8080/")]
    [InlineData("http://user@a.com/")]
    [InlineData("http://user:clave@a.com/")]
    [InlineData("http://a.com\\@127.0.0.1/")]
    [InlineData("http://a.com /")]
    [InlineData("http://a.com/\r\nX: y")]
    [InlineData("http://127.0.0.1/")]
    [InlineData("http://2130706433/")]
    [InlineData("http://0x7f.1/")]
    [InlineData("http://[::ffff:127.0.0.1]/")]
    [InlineData("http://localhost/")]
    [InlineData("http://api/")]
    [InlineData("http://①②⑦.0.0.1/")]
    public void UnsafeUrlsAreRejected(string url) => Assert.Throws<NetworkToolException>(() => PublicHost.NormalizeUrl(url));

    [Fact]
    public void UrlsAreNormalized()
    {
        Assert.Equal("https://a.com/x?y=1", PublicHost.NormalizeUrl("https://A.com:443/x?y=1#parte").AbsoluteUri);
        Assert.Equal("xn--maana-pta.com", PublicHost.NormalizeUrl("https://mañana.com").IdnHost);
    }

    [Fact]
    public async Task DialerRefusesInternalAddressesAndOtherPortsOnItsOwn()
    {
        var dialer = new SocketDialer(new PublicAddressPolicy());
        foreach (var target in new[] { "127.0.0.1:80", "169.254.169.254:80", "[::1]:443", "[::ffff:10.0.0.1]:443", "1.1.1.1:22", "1.1.1.1:5432" })
        {
            var e = await Assert.ThrowsAsync<NetworkToolException>(() => dialer.DialAsync(IPEndPoint.Parse(target), default));
            Assert.Equal(NetworkFailure.BlockedTarget, e.Code);
        }
    }

    [Fact]
    public void NetworkModeRequiresIsolationAndExplicitResolver()
    {
        static NetworkToolsOptions Load(params (string, string)[] values)
        {
            var configuration = new ConfigurationBuilder().AddInMemoryCollection(values.ToDictionary(v => v.Item1, v => (string?)v.Item2)).Build();
            Assert.True(PlatformRuntimeOptions.LoadAndValidate(configuration).EnableNetworkTools);
            return NetworkToolsOptions.LoadAndValidate(configuration);
        }
        var on = ("ENABLE_NETWORK_TOOLS", "true");
        var dns = ("NETWORK_DNS_SERVERS", "1.1.1.1, 9.9.9.9");
        Assert.Equal(2, Load(on, dns).DnsServers.Count);
        Assert.Throws<InvalidOperationException>(() => Load(on));
        Assert.Throws<InvalidOperationException>(() => Load(on, ("NETWORK_DNS_SERVERS", "dns.google")));
        Assert.Throws<InvalidOperationException>(() => Load(on, dns, ("TRUSTED_PROXY_CIDRS", "x")));
        Assert.Throws<InvalidOperationException>(() => Load(on, dns, ("NETWORK_REQUESTS_PER_MINUTE", "0")));
        foreach (var key in new[] { "POSTGRES_HOST", "POSTGRES_PASSWORD", "POSTGRES_PASSWORD_FILE", "POSTGRES_CONNECTION_STRING", "ConnectionStrings:PlatformDatabase" })
            Assert.Throws<InvalidOperationException>(() => Load(on, dns, (key, "x")));
        Assert.False(PlatformRuntimeOptions.LoadAndValidate(new ConfigurationBuilder().Build()).EnableNetworkTools);
    }
}
