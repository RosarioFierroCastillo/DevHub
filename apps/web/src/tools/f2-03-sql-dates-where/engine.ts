import { fail, ok, type SqlDialect, type ToolResult } from '@/core/contracts';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { quoteSqlIdentifier } from '@/core/tabular/tabularImporter';

export type DateRange = 'instant' | 'day' | 'month' | 'year' | 'between';

export interface SqlDateOptions {
  dialect: SqlDialect;
  column: string;
  range: DateRange;
  from: string;
  to: string;
}

/** Parses YYYY-MM-DD[THH:mm[:ss]] rejecting impossible calendar dates */
export function parseLocalDate(raw: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(raw.trim());
  if (!m) return null;
  const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4] ?? 0, m[5] ?? 0, m[6] ?? 0].map(Number) as [number, number, number, number, number, number];
  const date = new Date(0);
  date.setUTCFullYear(y, mo - 1, d);
  date.setUTCHours(h, mi, s);
  const same = date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
  return same && h < 24 && mi < 60 && s < 60 ? date : null;
}
const isoDate = (d: Date) => d.toISOString().slice(0, 10);

export function generateSqlDates(o: SqlDateOptions, tr: Tr = ES): ToolResult<Array<[string, string]>> {
  const from = parseLocalDate(o.from);
  if (!from) return fail('DATE', tr('La fecha inicial no es válida (AAAA-MM-DD).', 'Start date is not valid (YYYY-MM-DD).'));
  if (!o.column.trim()) return fail('COLUMN', tr('Indica la columna.', 'Enter the column.'));
  const col = quoteSqlIdentifier(o.column, o.dialect);
  const ms = o.dialect === 'sqlserver';
  // SQL Server only parses yyyymmdd / ISO 8601 with T independently of DATEFORMAT and language
  const lit = (d: Date) => (ms ? `'${isoDate(d).replace(/-/g, '')}'` : `DATE '${isoDate(d)}'`);
  const full = from.toISOString().slice(0, 19);
  const litTs = ms ? `CONVERT(datetime2, '${full}', 126)` : `TIMESTAMP '${full.replace('T', ' ')}'`;
  let end = new Date(from);
  let start = new Date(from);
  start.setUTCHours(0, 0, 0, 0);
  end.setUTCHours(0, 0, 0, 0);
  const rows: Array<[string, string]> = [[tr('Literal de fecha', 'Date literal'), lit(from)], [tr('Literal de fecha y hora', 'Timestamp literal'), litTs]];
  if (o.range === 'instant') {
    rows.push([tr('Condición', 'Condition'), `${col} = ${litTs}`]);
    return ok(rows);
  }
  if (o.range === 'day') end.setUTCDate(end.getUTCDate() + 1);
  if (o.range === 'month') {
    start = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1));
    end = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1));
  }
  if (o.range === 'year') {
    start = new Date(Date.UTC(from.getUTCFullYear(), 0, 1));
    end = new Date(Date.UTC(from.getUTCFullYear() + 1, 0, 1));
  }
  if (o.range === 'between') {
    const to = parseLocalDate(o.to);
    if (!to) return fail('DATE', tr('La fecha final no es válida.', 'End date is not valid.'));
    if (to < from) return fail('ORDER', tr('La fecha final es anterior a la inicial.', 'End date precedes start date.'));
    end = new Date(to);
    end.setUTCHours(0, 0, 0, 0);
    end.setUTCDate(end.getUTCDate() + 1);
  }
  rows.push([tr('Condición (fin excluido)', 'Condition (end excluded)'), `${col} >= ${lit(start)} AND ${col} < ${lit(end)}`]);
  return ok(rows, [
    tr('El rango termina antes del día siguiente, así incluye todas las horas del último día y permite usar índices.', 'The range ends before the next day, so it covers every hour of the last day and stays index-friendly.'),
  ]);
}

const COMPARE = ['=', '<>', '>=', '<=', '>', '<'];
const OPERATORS = [...COMPARE, 'LIKE', 'NOT LIKE', 'CONTAINS', 'STARTS', 'ENDS', 'IN', 'NOT IN', 'BETWEEN', 'IS NULL', 'IS NOT NULL'];

export interface WhereOptions {
  dialect: SqlDialect;
  inner: 'AND' | 'OR';
  outer: 'AND' | 'OR';
}

export function generateWhere(input: string, o: WhereOptions, tr: Tr = ES): ToolResult<string> {
  const str = (s: string) => `${o.dialect === 'sqlserver' && /[^\x20-\x7e]/.test(s) ? 'N' : ''}'${s.replace(/'/g, "''")}'`;
  const literal = (raw: string): string => {
    const v = raw.trim();
    const quoted = /^"(.*)"$/s.exec(v);
    if (quoted) return str(quoted[1] ?? '');
    if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(v)) return v;
    if (/^(true|false)$/i.test(v)) return o.dialect === 'sqlserver' ? (/^t/i.test(v) ? '1' : '0') : v.toUpperCase();
    return str(v);
  };
  const like = (s: string) => {
    const bare = s.trim().replace(/^"(.*)"$/s, '$1');
    return bare.replace(o.dialect === 'sqlserver' ? /[!%_[]/g : /[!%_]/g, '!$&');
  };
  const groups: string[] = [];
  const warnings: string[] = [];
  let lineNo = 0;
  let current: string[] = [];
  const flush = () => {
    if (current.length > 0) groups.push(current.length > 1 ? `(${current.join(` ${o.inner} `)})` : current[0]!);
    current = [];
  };
  for (const line of input.split(/\r?\n/)) {
    lineNo++;
    if (!line.trim()) {
      flush();
      continue;
    }
    const [rawCol = '', rawOp = '', ...rest] = line.split('|');
    const op = rawOp.trim().toUpperCase().replace(/\s+/g, ' ').replace('!=', '<>');
    const value = rest.join('|');
    const at = tr(`Línea ${lineNo}`, `Line ${lineNo}`);
    if (!rawCol.trim() || !OPERATORS.includes(op)) {
      return fail('LINE', `${at}: ${tr('usa columna | operador | valor. Operadores', 'use column | operator | value. Operators')}: ${OPERATORS.join(', ')}.`);
    }
    const col = quoteSqlIdentifier(rawCol, o.dialect);
    if (op.startsWith('IS')) {
      current.push(`${col} ${op}`);
      continue;
    }
    if (!value.trim()) return fail('VALUE', `${at}: ${tr('falta el valor (usa "" para texto vacío o IS NULL).', 'value missing (use "" for empty text or IS NULL).')}`);
    if (/^null$/i.test(value.trim())) {
      return fail('NULL', `${at}: ${tr('para comparar con NULL usa IS NULL o IS NOT NULL.', 'use IS NULL or IS NOT NULL to compare with NULL.')}`);
    }
    if (op === 'IN' || op === 'NOT IN' || op === 'BETWEEN') {
      const items = (value.match(/"[^"]*"|[^,]+/g) ?? []).filter((x) => x.trim()).map(literal);
      if (op === 'BETWEEN') {
        if (items.length !== 2) return fail('BETWEEN', `${at}: ${tr('BETWEEN necesita dos valores separados por coma.', 'BETWEEN needs two comma-separated values.')}`);
        current.push(`${col} BETWEEN ${items[0]} AND ${items[1]}`);
      } else current.push(`${col} ${op} (${items.join(', ')})`);
    } else if (op === 'CONTAINS') current.push(`${col} LIKE ${str(`%${like(value)}%`)} ESCAPE '!'`);
    else if (op === 'STARTS') current.push(`${col} LIKE ${str(`${like(value)}%`)} ESCAPE '!'`);
    else if (op === 'ENDS') current.push(`${col} LIKE ${str(`%${like(value)}`)} ESCAPE '!'`);
    else if (op.endsWith('LIKE')) current.push(`${col} ${op} ${str(value.trim().replace(/^"(.*)"$/s, '$1'))}`);
    else current.push(`${col} ${op} ${literal(value)}`);
  }
  flush();
  if (groups.length === 0) return fail('EMPTY', tr('Agrega al menos una condición.', 'Add at least one condition.'));
  return ok(`WHERE ${groups.join(`\n  ${o.outer} `)}`, warnings);
}
