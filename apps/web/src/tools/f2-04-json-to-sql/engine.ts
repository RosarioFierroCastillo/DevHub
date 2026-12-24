import { fail, ok, type SqlDialect, type ToolResult } from '@/core/contracts';
import { isJsonObject, parseJsonInput, type JsonValue } from '@/core/jsonInput';
import { LIMITS } from '@/core/limits';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { inferColumnType, quoteSqlIdentifier } from '@/core/tabular/tabularImporter';
import { buildInsert, literalKind, SQL_TYPES } from '@/tools/f2-02-temp-tables/engine';

export type NestedPolicy = 'reject' | 'flatten' | 'json-text';

export interface JsonToSqlOptions {
  dialect: SqlDialect;
  tableName: string;
  nested: NestedPolicy;
  /** Lines "json.path = column TYPE"; empty maps every field */
  mapping: string;
  includeCreate: boolean;
}

export function flattenRecord(
  obj: { [k: string]: JsonValue },
  nested: NestedPolicy,
  tr: Tr = ES
): ToolResult<Map<string, JsonValue>> {
  const out = new Map<string, JsonValue>();
  const walk = (o: { [k: string]: JsonValue }, prefix: string): string | null => {
    for (const [k, v] of Object.entries(o)) {
      const path = prefix ? `${prefix}.${k}` : k;
      if (typeof v === 'object' && v !== null) {
        if (nested === 'json-text') out.set(path, JSON.stringify(v));
        else if (nested === 'flatten' && isJsonObject(v)) {
          const bad = walk(v, path);
          if (bad) return bad;
        } else return path;
      } else {
        if (out.has(path)) return path;
        out.set(path, v);
      }
    }
    return null;
  };
  const bad = walk(obj, '');
  if (bad) {
    return fail(
      'NESTED',
      tr(
        `El campo '${bad}' contiene anidación o un arreglo incompatible con una sola tabla. Elige aplanar o guardar como texto JSON.`,
        `Field '${bad}' holds nesting or an array that does not fit a single table. Choose flatten or store as JSON text.`
      )
    );
  }
  return ok(out);
}

export function jsonToSql(input: string, o: JsonToSqlOptions, tr: Tr = ES): ToolResult<string> {
  const parsed = parseJsonInput(input, true);
  if (!parsed.ok) return parsed;
  const list = Array.isArray(parsed.data) ? parsed.data : [parsed.data];
  if (list.length === 0 || !list.every(isJsonObject)) {
    return fail('SHAPE', tr('Se espera un objeto o un arreglo de objetos con datos.', 'Expected an object or a non-empty array of objects.'));
  }
  if (list.length > LIMITS.MAX_SQL_ROWS) return fail('LIMIT', tr(`Máximo ${LIMITS.MAX_SQL_ROWS} registros.`, `At most ${LIMITS.MAX_SQL_ROWS} records.`));
  if (!o.tableName.trim()) return fail('NAME', tr('Indica el nombre de la tabla.', 'Enter the table name.'));

  const records: Array<Map<string, JsonValue>> = [];
  for (const item of list) {
    const flat = flattenRecord(item as { [k: string]: JsonValue }, o.nested, tr);
    if (!flat.ok) return flat;
    records.push(flat.data);
  }
  const paths = [...new Set(records.flatMap((r) => [...r.keys()]))];
  if (paths.length === 0) return fail('SHAPE', tr('Los objetos no tienen campos.', 'The objects have no fields.'));

  const cell = (v: JsonValue | undefined) => (v === null || v === undefined ? 'NULL' : String(v));
  const inferType = (path: string) => {
    const present = records.map((r) => r.get(path)).filter((v) => v !== null && v !== undefined);
    // JSON strings that look numeric (e.g. "00123") remain text
    if (present.some((v) => typeof v === 'string') && inferColumnType(present.map(String)).match(/integer|decimal|boolean/)) return 'text';
    return inferColumnType(present.map(String));
  };
  let columns: Array<{ path: string; name: string; type: string }>;
  if (o.mapping.trim()) {
    columns = [];
    for (const line of o.mapping.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const m = /^(.+?)\s*=\s*([\p{L}_][\p{L}\p{N}_]*)(?:\s+([A-Za-z][A-Za-z0-9_ ]*(?:\(\s*(?:\d+|MAX)\s*(?:,\s*\d+\s*)?\))?))?\s*$/iu.exec(line);
      if (!m) return fail('MAPPING', tr(`Mapeo no válido: '${line.trim()}'. Usa: campo.json = columna TIPO`, `Invalid mapping: '${line.trim()}'. Use: json.field = column TYPE`));
      const path = m[1]!.trim();
      if (!paths.includes(path)) return fail('MAPPING', tr(`El campo '${path}' no existe en el JSON.`, `Field '${path}' is not in the JSON.`));
      columns.push({ path, name: m[2]!, type: m[3]?.trim().toUpperCase() ?? SQL_TYPES[o.dialect][inferType(path)] });
    }
  } else {
    columns = paths.map((path) => ({ path, name: path.replace(/[^\p{L}\p{N}_]+/gu, '_'), type: SQL_TYPES[o.dialect][inferType(path)] }));
  }
  const names = columns.map((c) => c.name.toLowerCase());
  const dup = names.find((n, i) => names.indexOf(n) !== i);
  if (dup) return fail('COLLISION', tr(`Dos campos producen la columna '${dup}'. Define un mapeo.`, `Two fields produce column '${dup}'. Define a mapping.`));

  // The literal string "NULL" would be indistinguishable from SQL NULL downstream
  for (const r of records) {
    for (const v of r.values()) {
      if (typeof v === 'string' && /^\s*(NULL|null|\\N)\s*$/.test(v)) {
        return fail('NULL_TEXT', tr(`El texto '${v}' se confundiría con NULL. Cámbialo antes de generar el SQL.`, `Text '${v}' would be mistaken for NULL. Change it before generating SQL.`));
      }
    }
  }
  const emptyTexts = records.some((r) => [...r.values()].includes(''));
  const table = quoteSqlIdentifier(o.tableName, o.dialect);
  const insert = buildInsert(
    table,
    columns.map((c) => ({ name: c.name, kind: literalKind(c.type) })),
    records.map((r) => columns.map((c) => cell(r.get(c.path)))),
    o.dialect,
    tr
  );
  if (!insert.ok) return insert;
  const create = `CREATE TABLE ${table} (\n${columns.map((c) => `  ${quoteSqlIdentifier(c.name, o.dialect)} ${c.type}`).join(',\n')}\n);`;
  return ok(o.includeCreate ? `${create}\n\n${insert.data}` : insert.data, [
    tr('Revisa tipos y datos antes de ejecutar el script.', 'Review types and data before running the script.'),
    ...(emptyTexts ? [tr('Los textos vacíos se convirtieron en NULL.', 'Empty strings were converted to NULL.')] : []),
  ]);
}
