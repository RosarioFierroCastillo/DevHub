import { fail, ok, type SqlDialect, type ToolResult } from '@/core/contracts';
import { ES, type Tr } from '@/core/schema/schemaTool';
import {
  formatSqlLiteral,
  parseTabularText,
  quoteSqlIdentifier,
  type InferredColumnType,
} from '@/core/tabular/tabularImporter';

export const SQL_TYPES: Record<SqlDialect, Record<InferredColumnType, string>> = {
  postgresql: { text: 'TEXT', integer: 'BIGINT', decimal: 'NUMERIC', boolean: 'BOOLEAN', date: 'DATE', timestamp: 'TIMESTAMPTZ', uuid: 'UUID' },
  sqlserver: { text: 'NVARCHAR(MAX)', integer: 'BIGINT', decimal: 'DECIMAL(38,10)', boolean: 'BIT', date: 'DATE', timestamp: 'DATETIMEOFFSET', uuid: 'UNIQUEIDENTIFIER' },
};

const SAFE_TYPE = /^[A-Za-z][A-Za-z0-9_ ]*(\(\s*(\d+|MAX)\s*(,\s*\d+\s*)?\))?$/i;

/** Chooses how values are validated and quoted for a user-supplied SQL type */
export function literalKind(sqlType: string): InferredColumnType {
  const t = sqlType.toUpperCase();
  if (/^((BIG|SMALL|TINY)?INT|INTEGER|INT[248])$/.test(t)) return 'integer';
  if (/^(NUMERIC|DECIMAL|REAL|FLOAT|DOUBLE|MONEY|SMALLMONEY)/.test(t)) return 'decimal';
  if (/^(BOOL|BIT)/.test(t)) return 'boolean';
  if (/^(TIMESTAMP|DATETIME|SMALLDATETIME)/.test(t)) return 'timestamp';
  if (/^DATE$/.test(t)) return 'date';
  if (/^(UUID|UNIQUEIDENTIFIER)/.test(t)) return 'uuid';
  return 'text';
}

export function parseTypeOverrides(text: string, tr: Tr = ES): ToolResult<Map<string, string>> {
  const map = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const at = line.lastIndexOf(':');
    const type = line.slice(at + 1).trim();
    if (at < 1 || !SAFE_TYPE.test(type)) {
      return fail('TYPE', tr(`Tipo no válido en '${line.trim()}'. Usa: columna: VARCHAR(50)`, `Invalid type in '${line.trim()}'. Use: column: VARCHAR(50)`));
    }
    map.set(line.slice(0, at).trim().toLowerCase(), type.toUpperCase());
  }
  return ok(map);
}

export interface TempTableOptions {
  dialect: SqlDialect;
  tableName: string;
  overrides: string;
  hasHeader: boolean;
}

export function buildInsert(
  table: string,
  columns: Array<{ name: string; kind: InferredColumnType }>,
  rows: string[][],
  dialect: SqlDialect,
  tr: Tr
): ToolResult<string> {
  const head = `INSERT INTO ${table} (${columns.map((c) => quoteSqlIdentifier(c.name.replace(/\./g, '_'), dialect)).join(', ')}) VALUES`;
  const tuples: string[] = [];
  for (const [r, row] of rows.entries()) {
    const cells: string[] = [];
    for (const [c, col] of columns.entries()) {
      const lit = formatSqlLiteral(row[c] ?? '', col.kind, dialect, 'null');
      if (!lit.ok) {
        return fail('VALUE', tr(`Fila ${r + 1}, columna '${col.name}': ${lit.error}`, `Row ${r + 1}, column '${col.name}': ${lit.error}`));
      }
      cells.push(lit.sql);
    }
    tuples.push(`  (${cells.join(', ')})`);
  }
  const out: string[] = [];
  // SQL Server accepts at most 1000 row constructors per VALUES
  for (let i = 0; i < tuples.length; i += 1000) out.push(`${head}\n${tuples.slice(i, i + 1000).join(',\n')};`);
  return ok(out.join('\n\n'));
}

export function generateTempTable(input: string, opts: TempTableOptions, tr: Tr = ES): ToolResult<string> {
  const name = opts.tableName.trim().replace(/^#/, '');
  if (!/^[\p{L}_][\p{L}\p{N}_]{0,62}$/u.test(name)) {
    return fail('NAME', tr('El nombre solo admite letras, números y guion bajo (máximo 63).', 'The name allows only letters, digits and underscore (max 63).'));
  }
  const parsed = parseTabularText(input, { hasHeader: opts.hasHeader });
  if (!parsed.ok) return parsed;
  const overrides = parseTypeOverrides(opts.overrides, tr);
  if (!overrides.ok) return overrides;
  const known = new Set(parsed.data.columns.map((c) => c.name.toLowerCase()));
  if (known.size !== parsed.data.columns.length) {
    return fail('DUPLICATE', tr('Hay encabezados repetidos.', 'There are duplicate headers.'));
  }
  for (const k of overrides.data.keys()) {
    if (!known.has(k)) return fail('UNKNOWN', tr(`La columna '${k}' no existe en los datos.`, `Column '${k}' is not in the data.`));
  }
  const cols = parsed.data.columns.map((c) => {
    // Values such as 00123 or integers beyond BIGINT must stay as text
    const values = parsed.data.rows.map((r) => (r[c.index] ?? '').trim());
    const risky = c.inferredType === 'integer' && values.some((x) => /^[+-]?0\d/.test(x));
    const sqlType = overrides.data.get(c.name.toLowerCase()) ?? SQL_TYPES[opts.dialect][risky ? 'text' : c.inferredType];
    return { name: c.name, sqlType, kind: literalKind(sqlType) };
  });
  const table = opts.dialect === 'sqlserver' ? `[#${name}]` : quoteSqlIdentifier(name, 'postgresql');
  const create = [
    `${opts.dialect === 'sqlserver' ? 'CREATE TABLE' : 'CREATE TEMP TABLE'} ${table} (`,
    cols.map((c) => `  ${quoteSqlIdentifier(c.name.replace(/\./g, '_'), opts.dialect)} ${c.sqlType}`).join(',\n'),
    ');',
  ].join('\n');
  if (parsed.data.rows.length === 0) return ok(create, parsed.warnings);
  const insert = buildInsert(table, cols, parsed.data.rows, opts.dialect, tr);
  return insert.ok ? ok(`${create}\n\n${insert.data}`, parsed.warnings) : insert;
}
