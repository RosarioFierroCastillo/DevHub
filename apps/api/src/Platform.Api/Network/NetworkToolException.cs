namespace Platform.Api.Network;

/// <summary>Stable codes; the page translates them. None carries addresses or internal messages.</summary>
public static class NetworkFailure
{
    public const string InvalidTarget = "INVALID_TARGET";
    public const string BlockedTarget = "BLOCKED_TARGET";
    public const string TargetLimit = "TARGET_LIMIT";
    public const string NameNotFound = "NAME_NOT_FOUND";
    public const string DnsFailed = "DNS_FAILED";
    public const string Timeout = "TIMEOUT";
    public const string Refused = "REFUSED";
    public const string Unreachable = "UNREACHABLE";
    public const string TlsFailed = "TLS_FAILED";
    public const string ProtocolError = "PROTOCOL_ERROR";
    public const string RedirectBlocked = "REDIRECT_BLOCKED";
    public const string RedirectLimit = "REDIRECT_LIMIT";
}

public sealed class NetworkToolException(string code) : Exception(code)
{
    public string Code { get; } = code;
}
