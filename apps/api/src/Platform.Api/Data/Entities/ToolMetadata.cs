namespace Platform.Api.Data.Entities;

/// <summary>
/// Operational metadata complementing code manifests for catalog tools.
/// Code manifests remain the source of truth; this entity tracks publication and maintenance status.
/// </summary>
public sealed class ToolMetadata
{
    public required string ToolId { get; set; }

    public required string Slug { get; set; }

    public short Phase { get; set; } = 1;

    public required string ExecutionMode { get; set; }

    public required string Version { get; set; }

    /// <summary>
    /// Allowed values: 'active', 'maintenance', 'disabled'
    /// </summary>
    public required string MaintenanceState { get; set; } = "active";

    public DateTimeOffset PublishedAtUtc { get; set; } = DateTimeOffset.UtcNow;

    public DateTimeOffset UpdatedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}
