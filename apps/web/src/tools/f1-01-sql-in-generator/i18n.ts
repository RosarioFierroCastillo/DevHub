import type { SupportedLocale } from '@/core/contracts';

export const f101Messages: Record<SupportedLocale, Record<string, string>> = {
  'es-MX': {
    'f101.title': 'Generador de IN SQL',
    'f101.description':
      'Convierte columnas pegadas desde Excel o listas con delimitadores en cláusulas SQL IN / NOT IN seguras con escape de comillas, validación numérica y control de NULL.',
    'f101.inputLabel': 'Lista de valores (uno por línea o separados por delimitador)',
    'f101.inputPlaceholder': "Pega valores aquí… ej.\n1001\n1002\nO'Reilly\nNULL",
    'f101.outputLabel': 'Cláusula SQL generada (solo texto, no se ejecuta)',
    'f101.opt.valueMode': 'Tipo de valores',
    'f101.opt.valueMode.text': 'Texto (entre comillas simples)',
    'f101.opt.valueMode.numeric': 'Numérico (validación estricta)',
    'f101.opt.operator': 'Operador SQL',
    'f101.opt.delimiter': 'Delimitador de entrada',
    'f101.opt.delimiter.auto': 'Automático (detectar)',
    'f101.opt.delimiter.newline': 'Salto de línea',
    'f101.opt.delimiter.comma': 'Coma (,)',
    'f101.opt.delimiter.semicolon': 'Punto y coma (;)',
    'f101.opt.delimiter.tab': 'Tabulador (Excel/TSV)',
    'f101.opt.columnName': 'Columna opcional (ej. user_id o dbo.Users.Id)',
    'f101.opt.columnPlaceholder': 'Sin columna (solo cláusula IN)',
    'f101.opt.dialect': 'Dialecto SQL',
    'f101.opt.dialect.postgresql': 'PostgreSQL ("col" / identificador)',
    'f101.opt.dialect.sqlserver': 'SQL Server ([col])',
    'f101.opt.quoteIdentifiers': 'Entrecomillado de columna',
    'f101.opt.quoteIdentifiers.auto': 'Automático según identificador',
    'f101.opt.quoteIdentifiers.always': 'Forzar comillas / corchetes',
    'f101.opt.sortOrder': 'Orden de salida',
    'f101.opt.sortOrder.preserve': 'Conservar orden original',
    'f101.opt.sortOrder.asc': 'Ascendente (A→Z / 0→9)',
    'f101.opt.sortOrder.desc': 'Descendente (Z→A / 9→0)',
    'f101.opt.nullHandling': 'Manejo de tokens NULL',
    'f101.opt.nullHandling.detect_warn': 'Emitir NULL y advertir lógica trivalente',
    'f101.opt.nullHandling.emit_is_null': 'Separar en predicado IS NULL / IS NOT NULL',
    'f101.opt.nullHandling.treat_as_literal': "Tratar como texto literal ('NULL')",
    'f101.opt.itemsPerLine': 'Formato / elementos por línea',
    'f101.opt.itemsPerLine.single': 'Una sola línea',
    'f101.opt.itemsPerLine.one': '1 por línea',
    'f101.opt.itemsPerLine.five': '5 por línea',
    'f101.opt.itemsPerLine.ten': '10 por línea',
    'f101.opt.deduplicate': 'Eliminar valores duplicados',
    'f101.opt.trimItems': 'Recortar espacios extremos (trim)',
    'f101.opt.ignoreEmpty': 'Ignorar entradas vacías',
    'f101.stats.parsed': 'Leídos: {count}',
    'f101.stats.unique': 'Únicos: {count}',
    'f101.stats.duplicates': 'Duplicados omitidos: {count}',
    'f101.stats.emitted': 'En cláusula: {count}',
    'f101.stats.delimiter': 'Delimitador: {delimiter}',
    'f101.sample.codes': 'Ejemplo: Referencias con comilla y NULL',
    'f101.sample.numeric': 'Ejemplo: IDs numéricos SQL Server',
    'f101.warn.NULL_THREE_VALUED_LOGIC':
      'Se detectaron {count} token(s) NULL. En lógica trivalente SQL, "{operator} (..., NULL)" nunca coincide con filas nulas y con NOT IN evalúa a UNKNOWN (0 filas). Usa IS NULL / IS NOT NULL.',
    'f101.warn.NULL_CONVERTED_TO_PREDICATE':
      'Se transformaron {count} token(s) NULL en un predicado explícito IS NULL / IS NOT NULL seguro.',
    'f101.warn.NULL_QUOTED_AS_TEXT':
      "Se entrecomillaron {count} token(s) 'NULL' como cadena de texto literal.",
    'f101.warn.LARGE_IN_CLAUSE':
      'La cláusula contiene {count} elementos (supera la recomendación de {threshold}). En listas grandes considera usar tabla temporal, CTE VALUES o parámetro tabular.',
    'f101.err.INPUT_TOO_LARGE':
      'La entrada ({bytes}) supera el límite máximo permitido ({maxBytes}). Reduce la lista.',
    'f101.err.EMPTY_INPUT':
      'Ingresa al menos un valor válido. Nunca se genera una cláusula vacía IN ().',
    'f101.err.TOO_MANY_ITEMS':
      'La lista contiene {count} elementos y supera el límite máximo de {maxItems}.',
    'f101.err.INVALID_NUMERIC_VALUES':
      'Modo numérico: se rechazaron {count} valor(es) no numéricos ({preview}). Corrige los valores o cambia a modo Texto.',
    'f101.err.INVALID_COLUMN_NAME':
      'El nombre de columna indicado no es válido. Evita segmentos vacíos (ej. tabla..columna) o caracteres de control.',
    'f101.err.COLUMN_REQUIRED_FOR_IS_NULL':
      'Indica un nombre de columna para poder generar el predicado explícito (columna IN (...) OR columna IS NULL).',
  },
  en: {
    'f101.title': 'SQL IN Clause Generator',
    'f101.description':
      'Convert pasted Excel columns or delimited lists into safe SQL IN / NOT IN clauses with single-quote escaping, strict numeric validation, and NULL handling.',
    'f101.inputLabel': 'Value list (one per line or delimiter-separated)',
    'f101.inputPlaceholder': "Paste values here… e.g.\n1001\n1002\nO'Reilly\nNULL",
    'f101.outputLabel': 'Generated SQL clause (text artifact only, never executed)',
    'f101.opt.valueMode': 'Value mode',
    'f101.opt.valueMode.text': 'Text (single-quoted literals)',
    'f101.opt.valueMode.numeric': 'Numeric (strict validation)',
    'f101.opt.operator': 'SQL operator',
    'f101.opt.delimiter': 'Input delimiter',
    'f101.opt.delimiter.auto': 'Auto-detect',
    'f101.opt.delimiter.newline': 'Newline',
    'f101.opt.delimiter.comma': 'Comma (,)',
    'f101.opt.delimiter.semicolon': 'Semicolon (;)',
    'f101.opt.delimiter.tab': 'Tab (Excel/TSV)',
    'f101.opt.columnName': 'Optional column name (e.g. user_id or dbo.Users.Id)',
    'f101.opt.columnPlaceholder': 'No column (IN clause only)',
    'f101.opt.dialect': 'SQL dialect',
    'f101.opt.dialect.postgresql': 'PostgreSQL ("col" / bare identifier)',
    'f101.opt.dialect.sqlserver': 'SQL Server ([col])',
    'f101.opt.quoteIdentifiers': 'Identifier quoting',
    'f101.opt.quoteIdentifiers.auto': 'Automatic when required',
    'f101.opt.quoteIdentifiers.always': 'Always quote / bracket',
    'f101.opt.sortOrder': 'Output order',
    'f101.opt.sortOrder.preserve': 'Preserve original order',
    'f101.opt.sortOrder.asc': 'Ascending (A→Z / 0→9)',
    'f101.opt.sortOrder.desc': 'Descending (Z→A / 9→0)',
    'f101.opt.nullHandling': 'NULL token handling',
    'f101.opt.nullHandling.detect_warn': 'Emit NULL & warn about 3-valued logic',
    'f101.opt.nullHandling.emit_is_null': 'Split into explicit IS NULL / IS NOT NULL',
    'f101.opt.nullHandling.treat_as_literal': "Treat as string literal ('NULL')",
    'f101.opt.itemsPerLine': 'Line wrapping',
    'f101.opt.itemsPerLine.single': 'Single line',
    'f101.opt.itemsPerLine.one': '1 item per line',
    'f101.opt.itemsPerLine.five': '5 items per line',
    'f101.opt.itemsPerLine.ten': '10 items per line',
    'f101.opt.deduplicate': 'Deduplicate values',
    'f101.opt.trimItems': 'Trim leading/trailing whitespace',
    'f101.opt.ignoreEmpty': 'Ignore empty entries',
    'f101.stats.parsed': 'Parsed: {count}',
    'f101.stats.unique': 'Unique: {count}',
    'f101.stats.duplicates': 'Duplicates removed: {count}',
    'f101.stats.emitted': 'Emitted: {count}',
    'f101.stats.delimiter': 'Delimiter: {delimiter}',
    'f101.sample.codes': 'Sample: Order refs with apostrophe & NULL',
    'f101.sample.numeric': 'Sample: Numeric IDs for SQL Server',
    'f101.warn.NULL_THREE_VALUED_LOGIC':
      'Detected {count} literal NULL token(s). Under SQL three-valued logic, "{operator} (..., NULL)" never matches NULL rows and with NOT IN evaluates to UNKNOWN (0 rows). Prefer IS NULL / IS NOT NULL.',
    'f101.warn.NULL_CONVERTED_TO_PREDICATE':
      'Converted {count} literal NULL token(s) into an explicit safe IS NULL / IS NOT NULL predicate.',
    'f101.warn.NULL_QUOTED_AS_TEXT':
      "Quoted {count} 'NULL' token(s) as plain string literals.",
    'f101.warn.LARGE_IN_CLAUSE':
      'Generated clause contains {count} literals (above recommended {threshold}). Consider a temporary table, VALUES CTE, or table-valued/array parameter.',
    'f101.err.INPUT_TOO_LARGE':
      'Input size ({bytes}) exceeds maximum allowed limit ({maxBytes}). Please reduce the list.',
    'f101.err.EMPTY_INPUT':
      'Enter at least one valid value. Empty IN () clauses are never generated.',
    'f101.err.TOO_MANY_ITEMS':
      'List contains {count} items, exceeding the maximum limit of {maxItems}.',
    'f101.err.INVALID_NUMERIC_VALUES':
      'Numeric mode rejected {count} non-numeric value(s) ({preview}). Fix offending items or switch to Text mode.',
    'f101.err.INVALID_COLUMN_NAME':
      'Invalid column identifier. Avoid empty segments (e.g. table..col) or control characters.',
    'f101.err.COLUMN_REQUIRED_FOR_IS_NULL':
      'Provide a column name to emit an explicit (column IN (...) OR column IS NULL) predicate.',
  },
};
