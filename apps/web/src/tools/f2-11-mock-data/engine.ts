import { fail, ok, type SqlDialect, type ToolResult } from '@/core/contracts';
import { sanitizeSpreadsheetCell } from '@/core/security';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { quoteSqlIdentifier, type InferredColumnType } from '@/core/tabular/tabularImporter';
import { parseLocalDate } from '@/tools/f2-03-sql-dates-where/engine';
import { buildInsert } from '@/tools/f2-02-temp-tables/engine';

export type MockFormat = 'csv' | 'json' | 'sql';
export type MockLocale = 'es' | 'en';

/** Deterministic generator (xmur3 seed + mulberry32); not suitable for secrets */
export function createRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DATA = {
  es: {
    first: 'Ana Luis María Carlos Sofía Jorge Elena Raúl Lucía Diego Paula Iván Nora Hugo Marta Óscar'.split(' '),
    last: 'García López Hernández Martínez Pérez Sánchez Ramírez Torres Flores Rivera Gómez Díaz Núñez Vega'.split(' '),
    city: ['Mérida', 'Puebla', 'Querétaro', 'León', 'Toluca', 'Monterrey', 'Oaxaca', 'Durango'],
    words: 'dato prueba registro ejemplo valor muestra texto campo lista orden reporte sistema'.split(' '),
  },
  en: {
    first: 'Emma Liam Olivia Noah Ava James Mia Lucas Ella Henry Grace Jack Ruby Owen Alice Leo'.split(' '),
    last: 'Smith Johnson Brown Miller Davis Wilson Moore Taylor Clark Lewis Walker Young King Hill'.split(' '),
    city: ['Austin', 'Denver', 'Seattle', 'Boston', 'Portland', 'Dallas', 'Phoenix', 'Chicago'],
    words: 'data test record sample value item text field list order report system'.split(' '),
  },
};

export const MOCK_TYPES = ['id', 'uuid', 'nombre', 'apellido', 'nombre_completo', 'email', 'telefono', 'ciudad', 'entero', 'decimal', 'booleano', 'fecha', 'fecha_hora', 'opcion', 'texto'] as const;
type MockType = (typeof MOCK_TYPES)[number];

interface MockField {
  name: string;
  type: MockType;
  args: string[];
  nullPercent: number;
}
type MockValue = string | number | boolean | null;

export function parseMockSchema(text: string, tr: Tr = ES): ToolResult<MockField[]> {
  const fields: MockField[] = [];
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const bad = (why: string) => fail<MockField[]>('SCHEMA', `${tr('Línea', 'Line')} ${i + 1}: ${why}`);
    const m = /^\s*([^:]+?)\s*:\s*([a-z_]+)\s*(?:\((.*)\))?\s*(?:\?(\d{1,3})%)?\s*$/i.exec(line);
    if (!m) return bad(tr('usa nombre: tipo(opciones) ?nulos%.', 'use name: type(options) ?nulls%.'));
    const type = m[2]!.toLowerCase() as MockType;
    if (!MOCK_TYPES.includes(type)) return bad(`${tr('tipo desconocido. Disponibles', 'unknown type. Available')}: ${MOCK_TYPES.join(', ')}.`);
    const args = m[3] === undefined ? [] : m[3].split(type === 'opcion' ? '|' : ',').map((x) => x.trim());
    const nullPercent = Number(m[4] ?? 0);
    if (nullPercent > 100) return bad(tr('los nulos van de 0 a 100%.', 'nulls range from 0 to 100%.'));
    if (fields.some((f) => f.name.toLowerCase() === m[1]!.toLowerCase())) return bad(tr('campo repetido.', 'duplicate field.'));
    if (type === 'entero' || type === 'decimal') {
      const nums = args.map(Number);
      const [min = 0, max = 1000, decimals = 2] = nums;
      if (args.some((x) => x === '') || !nums.every(Number.isFinite) || min > max || Math.abs(min) > 1e9 || Math.abs(max) > 1e9) return bad(tr('rango numérico no válido.', 'invalid numeric range.'));
      if (type === 'entero' ? ![min, max].every(Number.isInteger) : !Number.isInteger(decimals) || decimals < 0 || decimals > 6) return bad(tr('rango numérico no válido.', 'invalid numeric range.'));
    }
    if (type === 'fecha' || type === 'fecha_hora') {
      const dates = args.map(parseLocalDate);
      if (dates.some((d) => !d) || (dates.length === 2 && dates[0]! > dates[1]!) || (args.length !== 0 && args.length !== 2)) return bad(tr('usa dos fechas AAAA-MM-DD en orden.', 'use two YYYY-MM-DD dates in order.'));
    }
    if (type === 'opcion' && args.length === 0) return bad(tr('indica opciones: opcion(A|B).', 'provide options: opcion(A|B).'));
    if (type === 'texto' && args.length > 0 && !/^([1-9]\d?|100)$/.test(args[0]!)) return bad(tr('palabras entre 1 y 100.', 'words between 1 and 100.'));
    fields.push({ name: m[1]!, type, args, nullPercent });
  }
  return fields.length ? ok(fields) : fail('SCHEMA', tr('Define al menos un campo.', 'Define at least one field.'));
}

const SQL_KIND: Record<MockType, InferredColumnType> = {
  id: 'integer', uuid: 'uuid', nombre: 'text', apellido: 'text', nombre_completo: 'text', email: 'text', telefono: 'text', ciudad: 'text',
  entero: 'integer', decimal: 'decimal', booleano: 'boolean', fecha: 'date', fecha_hora: 'timestamp', opcion: 'text', texto: 'text',
};

export function generateMockRows(fields: MockField[], count: number, seed: string, locale: MockLocale): MockValue[][] {
  const rnd = createRandom(seed);
  const int = (min: number, max: number) => min + Math.floor(rnd() * (max - min + 1));
  const from = <T>(list: readonly T[]): T => list[int(0, list.length - 1)]!;
  const d = DATA[locale];
  const plain = (s: string) => s.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase();
  return Array.from({ length: count }, (_, row) => {
    // One identity per row so name and email agree
    const first = from(d.first);
    const last = from(d.last);
    return fields.map((f): MockValue => {
      const isNull = rnd() * 100 < f.nullPercent;
      const value = ((): MockValue => {
        switch (f.type) {
          case 'id': return row + 1;
          case 'uuid': {
            const h = Array.from({ length: 32 }, () => int(0, 15).toString(16));
            h[12] = '4';
            h[16] = '89ab'[int(0, 3)]!;
            const s = h.join('');
            return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
          }
          case 'nombre': return first;
          case 'apellido': return last;
          case 'nombre_completo': return `${first} ${last}`;
          case 'email': return `${plain(first)}.${plain(last)}${row + 1}@example.com`;
          // 555-01xx is reserved for fiction
          case 'telefono': return `555-01${String(int(0, 99)).padStart(2, '0')}`;
          case 'ciudad': return from(d.city);
          case 'entero': return int(Number(f.args[0] ?? 0), Number(f.args[1] ?? 1000));
          case 'decimal': {
            const [min = 0, max = 1000, dec = 2] = f.args.map(Number);
            return Number(Math.min(max, Math.max(min, min + rnd() * (max - min))).toFixed(dec));
          }
          case 'booleano': return rnd() < 0.5;
          case 'fecha':
          case 'fecha_hora': {
            const a = parseLocalDate(f.args[0] ?? '2025-01-01')!.getTime();
            const b = parseLocalDate(f.args[1] ?? '2026-12-31')!.getTime();
            const step = f.type === 'fecha' ? 86_400_000 : 1000;
            const iso = new Date(a + int(0, Math.floor((b - a) / step)) * step).toISOString();
            return f.type === 'fecha' ? iso.slice(0, 10) : `${iso.slice(0, 19)}Z`;
          }
          case 'opcion': return from(f.args);
          case 'texto': return Array.from({ length: Number(f.args[0] ?? 5) }, () => from(d.words)).join(' ');
        }
      })();
      return isNull ? null : value;
    });
  });
}

export interface MockOptions {
  count: number;
  seed: string;
  locale: MockLocale;
  format: MockFormat;
  tableName: string;
  dialect: SqlDialect;
}

export function generateMockData(schema: string, o: MockOptions, tr: Tr = ES): ToolResult<string> {
  if (!Number.isInteger(o.count) || o.count < 1 || o.count > 10_000) return fail('COUNT', tr('La cantidad debe estar entre 1 y 10,000.', 'Count must be between 1 and 10,000.'));
  const fields = parseMockSchema(schema, tr);
  if (!fields.ok) return fields;
  const rows = generateMockRows(fields.data, o.count, o.seed, o.locale);
  const note = [tr('Datos ficticios. La misma semilla y el mismo esquema producen siempre el mismo resultado.', 'Synthetic data. The same seed and schema always produce the same output.')];
  if (o.format === 'json') return ok(JSON.stringify(rows.map((r) => Object.fromEntries(r.map((v, i) => [fields.data[i]!.name, v]))), null, 2), note);
  if (o.format === 'csv') {
    const cell = (v: MockValue) => {
      const s = v === null ? '' : typeof v === 'string' ? sanitizeSpreadsheetCell(v) : String(v);
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return ok([fields.data.map((f) => cell(f.name)), ...rows.map((r) => r.map(cell))].map((r) => r.join(',')).join('\r\n'), note);
  }
  if (!o.tableName.trim()) return fail('NAME', tr('Indica el nombre de la tabla.', 'Enter the table name.'));
  const sql = buildInsert(quoteSqlIdentifier(o.tableName, o.dialect), fields.data.map((f) => ({ name: f.name, kind: SQL_KIND[f.type] })), rows.map((r) => r.map((v) => (v === null ? 'NULL' : String(v)))), o.dialect, tr);
  return sql.ok ? ok(sql.data, note) : sql;
}
