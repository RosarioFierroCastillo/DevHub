import type { SupportedLocale } from '@/core/contracts';

export const f107Messages: Record<SupportedLocale, Record<string, string>> = {
  'es-MX': {
    'f107.title': 'Formateador y Validador JSON',
    'f107.description':
      'Valida sintaxis RFC 8259 con posición exacta de error, indenta o compacta JSON y protege contra pérdida silenciosa de claves duplicadas y enteros de 64 bits.',
    'f107.modeLabel': 'Modo de formato',
    'f107.mode.pretty': 'Indentado (legible)',
    'f107.mode.minify': 'Compacto (minificado)',
    'f107.indentLabel': 'Indentación',
    'f107.indent.2': '2 espacios',
    'f107.indent.4': '4 espacios',
    'f107.indent.tab': 'Tabulador (\\t)',
    'f107.duplicatePolicyLabel': 'Claves duplicadas',
    'f107.duplicatePolicy.reject': 'Rechazar con error explícito',
    'f107.duplicatePolicy.preserveWarn': 'Conservar todas y advertir',
    'f107.largeNumberPolicyLabel': 'Números > IEEE-754 (64 bits / alta precisión)',
    'f107.largeNumberPolicy.preserveWarn': 'Preservar literal exacto y advertir',
    'f107.largeNumberPolicy.reject': 'Rechazar fuera de rango seguro',
    'f107.sortKeysLabel': 'Ordenar claves alfabéticamente (A–Z)',
    'f107.sampleLabel': 'Plantilla de ejemplo',
    'f107.sample.telemetry64bit': 'Inventario sintético con IDs de 64 bits',
    'f107.sample.duplicateKeys': 'Objeto con clave duplicada para prueba',
    'f107.inputLabel': 'JSON de entrada',
    'f107.inputPlaceholder': 'Pega o carga un documento JSON para validar y formatear…',
    'f107.outputLabel': 'JSON formateado',
    'f107.outputPlaceholder': 'El JSON validado y formateado aparecerá aquí…',
    'f107.uploadJson': 'Cargar .json',
    'f107.validBadge': 'JSON RFC 8259 válido',
    'f107.statsSummary':
      'Entrada: {inBytes} · Salida: {outBytes} · Nodos: {nodes} · Profundidad máx.: {depth}',
    'f107.errorPositionBadge': 'Posición del error: Línea {line}, Columna {col} (offset {offset})',
    'f107.err.empty': 'Ingresa un documento JSON para validar o formatear.',
    'f107.err.tooLarge':
      'El tamaño de entrada ({bytes}) supera el límite permitido ({maxBytes}).',
    'f107.err.duplicateKey':
      'Clave duplicada "{key}" en {path} (línea {line}, columna {col}; vista previamente en línea {firstLine}, columna {firstCol}). Cambia la política si deseas conservarla.',
    'f107.err.unsafeNumber':
      'El número {raw} en {path} (línea {line}, columna {col}) excede la precisión segura IEEE-754.',
    'f107.warn.duplicateSummary':
      'Se conservaron {count} clave(s) duplicada(s) sin pérdida silenciosa: {items}.',
    'f107.warn.largeNumberSummary':
      'Se preservaron intactos {count} literal(es) numéricos de alta precisión / 64 bits (> Number.MAX_SAFE_INTEGER): {items}.',
  },
  en: {
    'f107.title': 'JSON Formatter & Validator',
    'f107.description':
      'Validates RFC 8259 JSON with exact error coordinates, formats pretty or compact output, and prevents silent loss of duplicate keys and 64-bit integers.',
    'f107.modeLabel': 'Format mode',
    'f107.mode.pretty': 'Pretty (indented)',
    'f107.mode.minify': 'Compact (minified)',
    'f107.indentLabel': 'Indentation',
    'f107.indent.2': '2 spaces',
    'f107.indent.4': '4 spaces',
    'f107.indent.tab': 'Tab (\\t)',
    'f107.duplicatePolicyLabel': 'Duplicate object keys',
    'f107.duplicatePolicy.reject': 'Reject with explicit error',
    'f107.duplicatePolicy.preserveWarn': 'Preserve all entries & warn',
    'f107.largeNumberPolicyLabel': 'Numbers > IEEE-754 (64-bit / high precision)',
    'f107.largeNumberPolicy.preserveWarn': 'Preserve exact literal & warn',
    'f107.largeNumberPolicy.reject': 'Reject outside safe range',
    'f107.sortKeysLabel': 'Sort object keys alphabetically (A–Z)',
    'f107.sampleLabel': 'Sample template',
    'f107.sample.telemetry64bit': 'Synthetic inventory with 64-bit IDs',
    'f107.sample.duplicateKeys': 'Object with duplicate key test case',
    'f107.inputLabel': 'JSON input',
    'f107.inputPlaceholder': 'Paste or upload a JSON payload to validate and format…',
    'f107.outputLabel': 'Formatted JSON',
    'f107.outputPlaceholder': 'Validated and formatted JSON will appear here…',
    'f107.uploadJson': 'Upload .json',
    'f107.validBadge': 'Valid RFC 8259 JSON',
    'f107.statsSummary':
      'Input: {inBytes} · Output: {outBytes} · Nodes: {nodes} · Max depth: {depth}',
    'f107.errorPositionBadge': 'Error location: Line {line}, Column {col} (offset {offset})',
    'f107.err.empty': 'Enter a JSON payload to validate or format.',
    'f107.err.tooLarge': 'Input size ({bytes}) exceeds the maximum limit ({maxBytes}).',
    'f107.err.duplicateKey':
      'Duplicate key "{key}" at {path} (line {line}, column {col}; first defined at line {firstLine}, column {firstCol}). Adjust policy if you wish to preserve duplicates.',
    'f107.err.unsafeNumber':
      'Numeric literal {raw} at {path} (line {line}, column {col}) exceeds IEEE-754 safe precision.',
    'f107.warn.duplicateSummary':
      'Preserved {count} duplicate key(s) in order without silent loss: {items}.',
    'f107.warn.largeNumberSummary':
      'Preserved {count} high-precision / 64-bit numeric literal(s) verbatim (> Number.MAX_SAFE_INTEGER): {items}.',
  },
};
