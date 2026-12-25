using System.Net.Security;
using System.Security.Authentication;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;

namespace Platform.Api.Network;

public sealed record TlsReport(
    DateTimeOffset ObservedAtUtc, string Host, string Address, bool Valid, IReadOnlyList<string> Issues, string? Protocol,
    string Subject, string Issuer, DateTimeOffset NotBeforeUtc, DateTimeOffset NotAfterUtc,
    IReadOnlyList<string> Names, int NamesOmitted, string Key, string SignatureAlgorithm, string Sha256);

public sealed class TlsInspector(PublicConnector connector, NetworkToolsOptions options)
{
    private const int MaxNames = 100;
    internal X509Certificate2Collection? TestRoots { get; init; }

    public async Task<TlsReport> InspectAsync(string host, CancellationToken ct)
    {
        var observed = DateTimeOffset.UtcNow;
        using var step = CancellationTokenSource.CreateLinkedTokenSource(ct);
        step.CancelAfter(options.TotalTimeout);
        X509Certificate2? certificate = null;
        try
        {
            var connection = await connector.ConnectAsync(host, 443, step.Token);
            step.CancelAfter(options.StepTimeout);
            var issues = new List<string>();
            // The certificate is copied for the report, but an invalid one still ends the connection
            await using var tls = new SslStream(connection.Stream, leaveInnerStreamOpen: false, (_, received, chain, errors) =>
            {
                if (received is null) return false;
                certificate = new X509Certificate2(received);
                issues.AddRange(Explain(certificate, chain, errors));
                return errors == SslPolicyErrors.None;
            });
            string? protocol = null;
            try
            {
                await tls.AuthenticateAsClientAsync(new SslClientAuthenticationOptions { TargetHost = host, CertificateChainPolicy = PublicConnector.CreateChainPolicy(TestRoots) }, step.Token);
                protocol = tls.SslProtocol switch { SslProtocols.Tls13 => "TLS 1.3", SslProtocols.Tls12 => "TLS 1.2", var p => p.ToString() };
            }
            catch (AuthenticationException) when (certificate is not null && issues.Count > 0)
            {
                // Expected: the report explains why
            }
            if (certificate is null) throw new NetworkToolException(NetworkFailure.TlsFailed);
            var names = ReadNames(certificate);
            return new TlsReport(
                observed, host, connection.Address.ToString(), protocol is not null, issues, protocol,
                Cut(certificate.Subject), Cut(certificate.Issuer), certificate.NotBefore.ToUniversalTime(), certificate.NotAfter.ToUniversalTime(),
                names.Take(MaxNames).ToList(), Math.Max(0, names.Count - MaxNames), DescribeKey(certificate),
                Cut(certificate.SignatureAlgorithm.FriendlyName ?? certificate.SignatureAlgorithm.Value ?? string.Empty),
                Convert.ToHexString(certificate.GetCertHash(HashAlgorithmName.SHA256)));
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new NetworkToolException(NetworkFailure.Timeout);
        }
        catch (Exception e) when (e is AuthenticationException or IOException or CryptographicException)
        {
            throw new NetworkToolException(NetworkFailure.TlsFailed);
        }
        finally
        {
            certificate?.Dispose();
        }
    }

    private static IEnumerable<string> Explain(X509Certificate2 certificate, X509Chain? chain, SslPolicyErrors errors)
    {
        if (errors == SslPolicyErrors.None) yield break;
        var known = false;
        if (DateTime.UtcNow > certificate.NotAfter.ToUniversalTime()) { known = true; yield return "EXPIRED"; }
        if (DateTime.UtcNow < certificate.NotBefore.ToUniversalTime()) { known = true; yield return "NOT_YET_VALID"; }
        if (errors.HasFlag(SslPolicyErrors.RemoteCertificateNameMismatch)) { known = true; yield return "NAME_MISMATCH"; }
        if (errors.HasFlag(SslPolicyErrors.RemoteCertificateChainErrors))
        {
            var status = (chain?.ChainStatus ?? []).Aggregate(X509ChainStatusFlags.NoError, (all, s) => all | s.Status);
            if (status.HasFlag(X509ChainStatusFlags.UntrustedRoot)) { known = true; yield return "UNTRUSTED"; }
            if (status.HasFlag(X509ChainStatusFlags.PartialChain)) { known = true; yield return "INCOMPLETE_CHAIN"; }
        }
        if (!known) yield return "INVALID";
    }

    private static List<string> ReadNames(X509Certificate2 certificate)
    {
        try
        {
            var extension = certificate.Extensions.OfType<X509SubjectAlternativeNameExtension>().FirstOrDefault();
            return extension is null ? [] : extension.EnumerateDnsNames().Concat(extension.EnumerateIPAddresses().Select(a => a.ToString())).Select(Cut).ToList();
        }
        catch (CryptographicException)
        {
            return [];
        }
    }

    private static string DescribeKey(X509Certificate2 certificate)
    {
        try
        {
            using var rsa = certificate.GetRSAPublicKey();
            if (rsa is not null) return $"RSA {rsa.KeySize}";
            using var ec = certificate.GetECDsaPublicKey();
            if (ec is not null) return $"ECDSA {ec.KeySize}";
        }
        catch (CryptographicException)
        {
            // Unknown or damaged key: only its identifier is shown
        }
        return Cut(certificate.PublicKey.Oid.FriendlyName ?? certificate.PublicKey.Oid.Value ?? string.Empty);
    }

    private static string Cut(string s) => s.Length <= 500 ? s : s[..500];
}
