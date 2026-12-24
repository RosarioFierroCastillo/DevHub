// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { generateMockData, generateMockRows, MOCK_TYPES, parseMockSchema } from './engine';

const o = { count: 50, seed: 's', locale: 'es', format: 'json', tableName: 't', dialect: 'postgresql' } as const;

describe('F2-11 mock data', () => {
  it('is reproducible by seed', () => {
    const a = generateMockData('u: uuid\nn: nombre', o);
    expect(generateMockData('u: uuid\nn: nombre', o)).toEqual(a);
    expect(generateMockData('u: uuid\nn: nombre', { ...o, seed: 'z' })).not.toEqual(a);
  });
  it('respects ranges, options and null ratios', () => {
    const f = parseMockSchema('i: entero(-3,3)\nd: decimal(1,2,1)\nf: fecha(2026-02-01,2026-02-03)\no: opcion(A|B)\nn: id ?100%\nm: email');
    if (!f.ok) throw new Error(f.message);
    for (const [i, d, date, opt, nul, mail] of generateMockRows(f.data, 500, 'x', 'es')) {
      expect(i).toBeGreaterThanOrEqual(-3);
      expect(i).toBeLessThanOrEqual(3);
      expect(d).toBeGreaterThanOrEqual(1);
      expect(d).toBeLessThanOrEqual(2);
      expect(['2026-02-01', '2026-02-02', '2026-02-03']).toContain(date);
      expect(['A', 'B']).toContain(opt);
      expect(nul).toBeNull();
      expect(mail).toMatch(/^[a-z]+\.[a-z]+\d+@example\.com$/);
    }
  });
  it('supports every documented type in every format', () => {
    const schema = MOCK_TYPES.map((t) => `${t}_x: ${t}${t === 'opcion' ? "(O'A|=B)" : ''}`).join('\n');
    for (const format of ['csv', 'json', 'sql'] as const) {
      for (const dialect of ['postgresql', 'sqlserver'] as const) expect(generateMockData(schema, { ...o, format, dialect }).ok).toBe(true);
    }
    const csv = generateMockData('x: opcion(=1+1)', { ...o, format: 'csv', count: 1 });
    expect(csv).toMatchObject({ data: "x\r\n'=1+1" });
  });
  it('rejects invalid schemas and limits', () => {
    for (const bad of ['', 'a', 'a: nada', 'a: entero(5,1)', 'a: fecha(2026-02-30,2026-03-01)', 'a: opcion', 'a: id\nA: id', 'a: id ?101%', 'a: texto(0)']) {
      expect(generateMockData(bad, o).ok, bad).toBe(false);
    }
    expect(generateMockData('a: id', { ...o, count: 10_001 }).ok).toBe(false);
  });
});
