// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { generateSqlDates, generateWhere, parseLocalDate } from './engine';

const d = { dialect: 'postgresql', column: 'f', range: 'month', from: '2026-12-15', to: '' } as const;
const w = { dialect: 'postgresql', inner: 'AND', outer: 'OR' } as const;

describe('F2-03 SQL dates and WHERE', () => {
  it('builds half-open ranges across year and leap boundaries', () => {
    const last = (o: Parameters<typeof generateSqlDates>[0]) => {
      const r = generateSqlDates(o);
      return r.ok ? r.data[r.data.length - 1]![1] : r.message;
    };
    expect(last(d)).toBe(`"f" >= DATE '2026-12-01' AND "f" < DATE '2027-01-01'`);
    expect(last({ ...d, range: 'day', from: '2028-02-28T23:59' })).toBe(`"f" >= DATE '2028-02-28' AND "f" < DATE '2028-02-29'`);
    expect(last({ ...d, range: 'between', from: '2026-01-01', to: '2026-01-31', dialect: 'sqlserver' })).toBe("[f] >= '20260101' AND [f] < '20260201'");
  });
  it('rejects impossible or reversed dates', () => {
    expect(parseLocalDate('2026-02-30')).toBeNull();
    expect(generateSqlDates({ ...d, from: '2026-13-01' }).ok).toBe(false);
    expect(generateSqlDates({ ...d, range: 'between', to: '2020-01-01' }).ok).toBe(false);
  });
  it('groups, escapes and types values', () => {
    expect(generateWhere("a | = | O'Neil\nb|in|1, \"02\", x\n\nc|contains|50%_!", w)).toMatchObject({
      data: `WHERE ("a" = 'O''Neil' AND "b" IN (1, '02', 'x'))\n  OR "c" LIKE '%50!%!_!!%' ESCAPE '!'`,
    });
    expect(generateWhere('a|starts|[x', { ...w, dialect: 'sqlserver' })).toMatchObject({ data: "WHERE [a] LIKE '![x%' ESCAPE '!'" });
    expect(generateWhere('a|is null', w)).toMatchObject({ data: 'WHERE "a" IS NULL' });
  });
  it('neutralizes injection attempts and rejects invalid lines', () => {
    expect(generateWhere(`a" OR 1=1 -- | = | x'; DROP TABLE t; --`, w)).toMatchObject({ data: `WHERE "a"" OR 1=1 --" = 'x''; DROP TABLE t; --'` });
    for (const bad of ['', 'a | ; DROP | 1', 'a | =', 'a | = | NULL', 'a | BETWEEN | 1']) expect(generateWhere(bad, w).ok).toBe(false);
  });
});
