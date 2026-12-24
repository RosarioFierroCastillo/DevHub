import { fail, ok, type ToolResult } from '@/core/contracts';
import { checkTextSizeLimit } from '@/core/limits';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { parseTabularText } from '@/core/tabular/tabularImporter';

export interface ColumnDef {
  name: string;
  type: string;
  nullable: boolean;
  defaultValue: string | null;
}
export interface TableDef {
  name: string;
  columns: ColumnDef[];
}
export interface StructureChange {
  table: string;
  column: string;
  kind: 'table-added' | 'table-removed' | 'added' | 'removed' | 'type' | 'nullable' | 'default';
  before: string;
  after: string;
}

interface Tok {
  text: string;
  quotedIdent: boolean;
}

function tokenize(sql: string): Tok[] | null {
  const re =
    /\s+|--[^\n]*|\/\*[\s\S]*?\*\/|(\[(?:[^\]]|\]\])+\]|"(?:[^"]|"")+"|`(?:[^`]|``)+`)|(N?'(?:[^']|'')*')|([\p{L}_#@$][\p{L}\p{N}_#@$]*)|(\d+(?:\.\d+)?)|(::|[^\s])/uy;
  const out: Tok[] = [];
  let pos = 0;
  while (pos < sql.length) {
    re.lastIndex = pos;
    const m = re.exec(sql);
    if (!m) return null;
    pos = re.lastIndex;
    if (m[1]) {
      const q = m[1][0] === '[' ? ']' : (m[1][0] ?? '');
      out.push({ text: m[1].slice(1, -1).split(q + q).join(q), quotedIdent: true });
    } else {
      const text = m[2] ?? m[3] ?? m[4] ?? m[5];
      if (text === "'" || text === '"') return null;
      if (text) out.push({ text, quotedIdent: false });
    }
  }
  return out;
}

const TYPE_ALIASES: Record<string, string> = {
  INT4: 'INTEGER', INT: 'INTEGER', INT8: 'BIGINT', INT2: 'SMALLINT', BOOL: 'BOOLEAN',
  'CHARACTER VARYING': 'VARCHAR', CHARACTER: 'CHAR', DECIMAL: 'NUMERIC', DEC: 'NUMERIC',
  TIMESTAMPTZ: 'TIMESTAMP WITH TIME ZONE', 'TIMESTAMP WITHOUT TIME ZONE': 'TIMESTAMP',
  FLOAT8: 'DOUBLE PRECISION', FLOAT4: 'REAL',
};
export function normalizeType(raw: string): string {
  const up = raw.toUpperCase().replace(/\s+/g, ' ').replace(/\s*([(),])\s*/g, '$1').trim();
  const m = /^([^(]+)(\(.*\))?(.*)$/.exec(up);
  if (!m) return up;
  const base = `${(m[1] ?? '').trim()}${m[3] ? ` ${m[3].trim()}` : ''}`;
  return (TYPE_ALIASES[base] ?? base) + (m[2] ?? '');
}

const joinTokens = (toks: Tok[]): string =>
  toks
    .map((t) => t.text)
    .join(' ')
    .replace(/\s*([(),.]|::)\s*/g, '$1');

const CONSTRAINT_WORDS = new Set([
  'NOT', 'NULL', 'DEFAULT', 'PRIMARY', 'UNIQUE', 'REFERENCES', 'CHECK', 'CONSTRAINT', 'IDENTITY',
  'GENERATED', 'COLLATE', 'COMMENT', 'AUTO_INCREMENT', 'ON',
]);

function parseColumn(toks: Tok[]): ColumnDef | null {
  const name = toks[0]?.text;
  if (!name || toks.length < 2) return null;
  const isWord = (i: number, w: string) => !toks[i]?.quotedIdent && toks[i]?.text.toUpperCase() === w;
  const isConstraint = (i: number) =>
    !!toks[i] && !toks[i]!.quotedIdent && CONSTRAINT_WORDS.has(toks[i]!.text.toUpperCase());
  let i = 1;
  while (i < toks.length && !isConstraint(i)) i++;
  const type = normalizeType(joinTokens(toks.slice(1, i)));
  if (!type) return null;
  let nullable = true;
  let defaultValue: string | null = null;
  let depth = 0;
  while (i < toks.length) {
    if (toks[i]?.text === '(') depth++;
    else if (toks[i]?.text === ')') depth--;
    else if (depth === 0) {
      if (isWord(i, 'NOT') && isWord(i + 1, 'NULL')) {
        nullable = false;
        i++;
      } else if (isWord(i, 'PRIMARY') || isWord(i, 'IDENTITY')) nullable = false;
      else if (isWord(i, 'DEFAULT')) {
        const start = ++i;
        let d = 0;
        while (i < toks.length && (d > 0 || i === start || !isConstraint(i))) {
          if (toks[i]?.text === '(') d++;
          if (toks[i]?.text === ')') d--;
          i++;
        }
        defaultValue = joinTokens(toks.slice(start, i));
        continue;
      }
    }
    i++;
  }
  return { name, type, nullable, defaultValue };
}

export function parseStructure(text: string, tr: Tr = ES): ToolResult<TableDef[]> {
  if (!checkTextSizeLimit(text).allowed) return fail('SIZE', tr('El texto supera 2 MiB.', 'Text exceeds 2 MiB.'));
  if (!text.trim()) return fail('EMPTY', tr('Falta una de las estructuras.', 'One of the structures is missing.'));
  if (!/\bCREATE\s+(?:\w+\s+)*TABLE\b/i.test(text)) return parseMetadata(text, tr);

  const toks = tokenize(text);
  if (!toks) return fail('SYNTAX', tr('Hay comillas o corchetes sin cerrar.', 'Unclosed quote or bracket.'));
  const tables: TableDef[] = [];
  const word = (i: number) => (toks[i]?.quotedIdent ? '' : (toks[i]?.text.toUpperCase() ?? ''));
  for (let i = 0; i < toks.length; i++) {
    if (word(i) !== 'CREATE') continue;
    let j = i + 1;
    while (['TEMP', 'TEMPORARY', 'UNLOGGED', 'GLOBAL', 'LOCAL'].includes(word(j))) j++;
    if (word(j) !== 'TABLE') continue;
    j++;
    if (word(j) === 'IF') j += 3;
    const nameParts: string[] = [];
    while (j < toks.length && toks[j]?.text !== '(') {
      if (toks[j]?.text !== '.') nameParts.push(toks[j]!.text);
      j++;
    }
    const name = nameParts.join('.');
    const parts: Tok[][] = [[]];
    let depth = 0;
    for (; j < toks.length; j++) {
      const t = toks[j]!;
      if (t.text === '(' && !t.quotedIdent && ++depth === 1) continue;
      if (t.text === ')' && !t.quotedIdent && --depth === 0) break;
      if (t.text === ',' && depth === 1) parts.push([]);
      else parts[parts.length - 1]!.push(t);
    }
    if (depth !== 0 || !name) {
      return fail('SYNTAX', tr(`CREATE TABLE incompleto: '${name}'.`, `Incomplete CREATE TABLE: '${name}'.`));
    }
    const columns: ColumnDef[] = [];
    const primary: string[] = [];
    for (const part of parts) {
      if (part.length === 0) continue;
      const first = part[0]!.quotedIdent ? '' : part[0]!.text.toUpperCase();
      if (['CONSTRAINT', 'PRIMARY', 'FOREIGN', 'UNIQUE', 'CHECK', 'INDEX', 'KEY', 'EXCLUDE'].includes(first)) {
        const pk = part.findIndex((t) => t.text.toUpperCase() === 'PRIMARY');
        if (pk >= 0) primary.push(...part.slice(pk + 2).map((t) => t.text.toLowerCase()));
        continue;
      }
      const col = parseColumn(part);
      if (!col) {
        const shown = joinTokens(part).slice(0, 60);
        return fail('COLUMN', tr(`Columna no reconocida en '${name}': ${shown}`, `Unrecognized column in '${name}': ${shown}`));
      }
      columns.push(col);
    }
    for (const c of columns) if (primary.includes(c.name.toLowerCase())) c.nullable = false;
    tables.push({ name, columns });
    i = j;
  }
  return ok(tables);
}

function parseMetadata(text: string, tr: Tr): ToolResult<TableDef[]> {
  const parsed = parseTabularText(text, { hasHeader: true });
  if (!parsed.ok) return parsed;
  const find = (...names: string[]) =>
    parsed.data.columns.findIndex((c) => names.includes(c.name.trim().toLowerCase()));
  const table = find('table_name', 'table', 'tabla');
  const column = find('column_name', 'column', 'columna', 'name', 'nombre');
  const type = find('data_type', 'type', 'tipo');
  const nullable = find('is_nullable', 'nullable', 'null', 'nulo');
  const def = find('column_default', 'default', 'predeterminado');
  if (column < 0 || type < 0) {
    return fail(
      'METADATA',
      tr(
        'Pega sentencias CREATE TABLE o una tabla con encabezados column_name y data_type (opcionales: table_name, is_nullable, column_default).',
        'Paste CREATE TABLE statements or a table with column_name and data_type headers (optional: table_name, is_nullable, column_default).'
      )
    );
  }
  const map = new Map<string, TableDef>();
  for (const row of parsed.data.rows) {
    const colName = (row[column] ?? '').trim();
    if (!colName) continue;
    const name = table >= 0 ? (row[table] ?? '').trim() : '(tabla)';
    const entry = map.get(name) ?? { name, columns: [] };
    const d = def >= 0 ? (row[def] ?? '').trim() : '';
    entry.columns.push({
      name: colName,
      type: normalizeType(row[type] ?? ''),
      nullable: nullable < 0 || !/^(no|false|0|not null)$/i.test((row[nullable] ?? '').trim()),
      defaultValue: d === '' || /^null$/i.test(d) ? null : d,
    });
    map.set(name, entry);
  }
  return ok([...map.values()], parsed.warnings);
}

export function compareStructures(a: string, b: string, tr: Tr = ES): ToolResult<StructureChange[]> {
  const left = parseStructure(a, tr);
  if (!left.ok) return left;
  const right = parseStructure(b, tr);
  if (!right.ok) return right;
  const changes: StructureChange[] = [];
  const warnings = [...left.warnings, ...right.warnings];
  const key = (s: string) => s.toLowerCase();
  const single = left.data.length === 1 && right.data.length === 1;
  if (single && key(left.data[0]!.name) !== key(right.data[0]!.name)) {
    warnings.push(
      tr(
        `Se comparan '${left.data[0]!.name}' y '${right.data[0]!.name}' aunque el nombre es distinto.`,
        `Comparing '${left.data[0]!.name}' and '${right.data[0]!.name}' although their names differ.`
      )
    );
  }
  const seen = new Set<TableDef>();
  for (const lt of left.data) {
    const rt = single ? right.data[0] : right.data.find((t) => key(t.name) === key(lt.name));
    if (!rt) {
      changes.push({ table: lt.name, column: '', kind: 'table-removed', before: lt.name, after: '' });
      continue;
    }
    seen.add(rt);
    const other = new Map(rt.columns.map((c) => [key(c.name), c]));
    for (const c of lt.columns) {
      const n = other.get(key(c.name));
      other.delete(key(c.name));
      const base = { table: lt.name, column: c.name };
      if (!n) {
        changes.push({ ...base, kind: 'removed', before: c.type, after: '' });
        continue;
      }
      if (c.type !== n.type) changes.push({ ...base, kind: 'type', before: c.type, after: n.type });
      if (c.nullable !== n.nullable) {
        const show = (v: boolean) => (v ? 'NULL' : 'NOT NULL');
        changes.push({ ...base, kind: 'nullable', before: show(c.nullable), after: show(n.nullable) });
      }
      if (c.defaultValue !== n.defaultValue) {
        changes.push({ ...base, kind: 'default', before: c.defaultValue ?? '—', after: n.defaultValue ?? '—' });
      }
    }
    for (const n of other.values()) {
      changes.push({ table: lt.name, column: n.name, kind: 'added', before: '', after: n.type });
    }
  }
  for (const rt of right.data) {
    if (!seen.has(rt)) changes.push({ table: rt.name, column: '', kind: 'table-added', before: '', after: rt.name });
  }
  return ok(changes, warnings);
}
