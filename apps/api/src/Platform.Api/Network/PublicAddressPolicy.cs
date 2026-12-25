using System.Net;
using System.Net.Sockets;

namespace Platform.Api.Network;

/// <summary>Decides which addresses this server may contact. Anything not known to be global is rejected.</summary>
public sealed class PublicAddressPolicy(IReadOnlyList<IPNetwork>? alsoBlocked = null)
{
    // IANA special-purpose registries, plus multicast, reserved space and one cloud platform address
    private static readonly IPNetwork[] BlockedV4 = Parse(
        "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12",
        "192.0.0.0/24", "192.0.2.0/24", "192.31.196.0/24", "192.52.193.0/24", "192.88.99.0/24", "192.168.0.0/16",
        "192.175.48.0/24", "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24", "224.0.0.0/4", "240.0.0.0/4",
        "168.63.129.16/32");

    // Only 2000::/3 is global unicast; these parts of it are special or embed an IPv4 address
    private static readonly IPNetwork GlobalV6 = IPNetwork.Parse("2000::/3");
    private static readonly IPNetwork[] BlockedV6 = Parse("2001::/23", "2001:db8::/32", "2002::/16", "2620:4f:8000::/48", "3fff::/20");

    private readonly IReadOnlyList<IPNetwork> _alsoBlocked = alsoBlocked ?? [];

    public bool IsPublic(IPAddress address)
    {
        if (address.IsIPv4MappedToIPv6) address = address.MapToIPv4();
        if (_alsoBlocked.Any(n => n.Contains(address))) return false;
        return address.AddressFamily switch
        {
            AddressFamily.InterNetwork => !BlockedV4.Any(n => n.Contains(address)),
            AddressFamily.InterNetworkV6 => address.ScopeId == 0 && GlobalV6.Contains(address) && !BlockedV6.Any(n => n.Contains(address)),
            _ => false
        };
    }

    private static IPNetwork[] Parse(params string[] cidrs) => cidrs.Select(IPNetwork.Parse).ToArray();
}
