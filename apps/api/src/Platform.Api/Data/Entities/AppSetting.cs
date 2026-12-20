using System.Text.Json;

namespace Platform.Api.Data.Entities;

/// <summary>
/// Non-sensitive operational key-value setting persisted in PostgreSQL (JSONB).
/// Never stores secrets, credentials, or user tool inputs/outputs.
/// </summary>
public sealed class AppSetting
{
    public required string Key { get; set; }

    public required string ValueJson { get; set; }

    public string? Description { get; set; }

    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;

    public static void EnsureValidJsonObjectOrScalar(string json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            throw new ArgumentException("ValueJson cannot be empty.", nameof(json));
        }

        using var _ = JsonDocument.Parse(json);
    }
}
