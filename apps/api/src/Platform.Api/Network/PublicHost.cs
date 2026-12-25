using System.Globalization;
using System.Text.RegularExpressions;

namespace Platform.Api.Network;

/// <summary>Accepts public domain names only: no addresses in any notation, no single labels, no internal suffixes.</summary>
public static partial class PublicHost
{
    private static readonly HashSet<string> BlockedSuffixes = new(StringComparer.Ordinal)
    {
        "localhost", "local", "localdomain", "internal", "intranet", "lan", "home", "corp", "private", "domain",
        "test", "example", "invalid", "onion", "alt", "arpa", "docker", "consul", "cluster", "svc"
    };

    public static string Normalize(string? raw, bool allowUnderscore = false)
    {
        var host = raw?.Trim() ?? string.Empty;
        if (host.EndsWith('.')) host = host[..^1];
        if (host.Length is 0 or > 253) throw new NetworkToolException(NetworkFailure.InvalidTarget);
        if (host.Any(c => c > 127))
        {
            // Digits from other scripts could turn into an IP address, depending on the language data installed
            if (host.Any(c => c > 127 && char.IsNumber(c))) throw new NetworkToolException(NetworkFailure.InvalidTarget);
            try
            {
                host = new IdnMapping { UseStd3AsciiRules = true, AllowUnassigned = false }.GetAscii(host);
            }
            catch (Exception e) when (e is ArgumentException or PlatformNotSupportedException)
            {
                throw new NetworkToolException(NetworkFailure.InvalidTarget);
            }
        }
        host = host.ToLowerInvariant();
        var labels = host.Split('.');
        var label = allowUnderscore ? LabelWithUnderscore() : Label();
        // The last label must start with a letter, which excludes 127.1, 0x7f.1 and similar
        if (host.Length > 253 || labels.Length < 2 || !labels.All(l => label.IsMatch(l)) || !TopLevel().IsMatch(labels[^1]))
            throw new NetworkToolException(NetworkFailure.InvalidTarget);
        if (BlockedSuffixes.Contains(labels[^1])) throw new NetworkToolException(NetworkFailure.BlockedTarget);
        return host;
    }

    /// <summary>http/https on their default port, without credentials. The fragment is dropped.</summary>
    public static Uri NormalizeUrl(string? raw)
    {
        var text = raw?.Trim() ?? string.Empty;
        // Characters that parsers interpret differently make the destination ambiguous
        if (text.Length is 0 or > 2048 || text.Any(c => c <= ' ' || c == 0x7f || c == '\\') || !Uri.TryCreate(text, UriKind.Absolute, out var uri))
            throw new NetworkToolException(NetworkFailure.InvalidTarget);
        return NormalizeUrl(uri);
    }

    public static Uri NormalizeUrl(Uri uri)
    {
        if (!uri.IsAbsoluteUri || (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps) || uri.UserInfo.Length > 0 || !uri.IsDefaultPort || uri.HostNameType != UriHostNameType.Dns)
            throw new NetworkToolException(NetworkFailure.InvalidTarget);
        var clean = new UriBuilder(uri) { Host = Normalize(uri.IdnHost), Fragment = string.Empty }.Uri;
        return clean.AbsoluteUri.Length <= 4096 ? clean : throw new NetworkToolException(NetworkFailure.InvalidTarget);
    }

    [GeneratedRegex(@"\A[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\z")]
    private static partial Regex Label();

    [GeneratedRegex(@"\A[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?\z")]
    private static partial Regex LabelWithUnderscore();

    [GeneratedRegex(@"\A[a-z][a-z0-9-]*[a-z0-9]\z")]
    private static partial Regex TopLevel();
}
