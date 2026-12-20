using Platform.Api.Data.Entities;

namespace Platform.Api.Services;

public sealed record CatalogToolDescriptor(
    string Id,
    string Slug,
    string Category,
    short Phase,
    string ExecutionMode,
    string Version,
    string MaintenanceState,
    bool Enabled
);

public static class ToolCatalogManifestProvider
{
    private static readonly IReadOnlyList<CatalogToolDescriptor> CodeManifests =
    [
        new("F1-01", "generador-in-sql", "sql-data", 1, "local", "1.0.0", "active", true),
        new("F1-02", "comparador-listas", "lists-tables", 1, "local", "1.0.0", "active", true),
        new("F1-03", "eliminar-duplicados", "lists-tables", 1, "local", "1.0.0", "active", true),
        new("F1-04", "comparador-textos", "text-code", 1, "local", "1.0.0", "active", true),
        new("F1-05", "excel-csv-a-insert-sql", "sql-data", 1, "local", "1.0.0", "active", true),
        new("F1-06", "excel-csv-a-update-sql", "sql-data", 1, "local", "1.0.0", "active", true),
        new("F1-07", "json-formatter", "text-code", 1, "local", "1.0.0", "active", true),
        new("F1-08", "json-a-clases-csharp", "text-code", 1, "local", "1.0.0", "active", true),
        new("F1-09", "formateador-sql", "sql-data", 1, "local", "1.0.0", "active", true),
        new("F1-10", "xml-formatter", "text-code", 1, "local", "1.0.0", "active", true),
        new("F1-11", "base64", "encoding-crypto", 1, "local", "1.0.0", "active", true),
        new("F1-12", "calculadora-procesamiento", "time-calc", 1, "local", "1.0.0", "active", true),
        new("F1-13", "generador-guid", "encoding-crypto", 1, "local", "1.0.0", "active", true),
        new("F1-14", "generador-contrasenas", "encoding-crypto", 1, "local", "1.0.0", "active", true),
        new("F1-15", "conversor-utc-zonas", "time-calc", 1, "local", "1.0.0", "active", true),
        new("F1-16", "probador-regex", "text-code", 1, "local", "1.0.0", "active", true),
        new("F1-17", "comparador-tablas", "lists-tables", 1, "local", "1.0.0", "active", true),
        new("F1-18", "generador-comandos", "ops-diagnostics", 1, "local", "1.0.0", "active", true),
        new("F1-19", "analizador-logs", "ops-diagnostics", 1, "local", "1.0.0", "active", true),
        new("F1-20", "reparador-csv", "lists-tables", 1, "local", "1.0.0", "active", true),
    ];

    public static IReadOnlyList<CatalogToolDescriptor> GetCodeManifests() => CodeManifests;

    public static IReadOnlyList<CatalogToolDescriptor> MergeWithOperationalMetadata(
        int maxEnabledPhase,
        IReadOnlyDictionary<string, ToolMetadata> dbMetadata)
    {
        return CodeManifests
            .Where(m => m.Phase <= maxEnabledPhase)
            .Select(m =>
            {
                if (!dbMetadata.TryGetValue(m.Id, out var meta))
                {
                    return m;
                }

                var state = string.IsNullOrWhiteSpace(meta.MaintenanceState) ? "active" : meta.MaintenanceState;
                var enabled = !string.Equals(state, "disabled", StringComparison.OrdinalIgnoreCase);
                return m with
                {
                    MaintenanceState = state,
                    Enabled = enabled
                };
            })
            .ToList();
    }
}
