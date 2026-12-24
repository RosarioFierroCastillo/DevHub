// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { generateTempTable, literalKind } from './engine';

const base = { dialect: 'postgresql', tableName: 't', overrides: '', hasHeader: true } as const;

describe('F2-02 temporary tables', () => {
  it('creates PostgreSQL and SQL Server scripts', () => {
    expect(generateTempTable("id,nombre\n1,O'Neil", base)).toMatchObject({
      data: 'CREATE TEMP TABLE "t" (\n  "id" BIGINT,\n  "nombre" TEXT\n);\n\nINSERT INTO "t" ("id", "nombre") VALUES\n  (1, \'O\'\'Neil\');',
    });
    const ms = generateTempTable('n\nñ', { ...base, dialect: 'sqlserver', tableName: '#t' });
    expect(ms.ok && ms.data).toContain('CREATE TABLE [#t]');
    expect(ms.ok && ms.data).toContain("(N'ñ')");
  });
  it('honours edited types and keeps leading zeros', () => {
    const r = generateTempTable('c,p\n007,1', { ...base, overrides: 'p: numeric(10,2)\nC: varchar(5)' });
    expect(r.ok && r.data).toContain('"p" NUMERIC(10,2)');
    expect(r.ok && r.data).toContain("('007', 1)");
    expect(literalKind('INTERVAL')).toBe('text');
  });
  it('splits batches at 1000 rows', () => {
    const r = generateTempTable(['n', ...Array.from({ length: 1001 }, (_, i) => i)].join('\n'), base);
    expect(r.ok && r.data.match(/INSERT INTO/g)).toHaveLength(2);
  });
  it('rejects injection, unknown columns and invalid values', () => {
    expect(generateTempTable('a\n1', { ...base, tableName: 't; DROP TABLE x' }).ok).toBe(false);
    expect(generateTempTable('a\n1', { ...base, overrides: 'a: INT); DROP TABLE x;--' }).ok).toBe(false);
    expect(generateTempTable('a\n1', { ...base, overrides: 'z: INT' }).ok).toBe(false);
    expect(generateTempTable('a\nx', { ...base, overrides: 'a: INT' }).ok).toBe(false);
    expect(generateTempTable('', base).ok).toBe(false);
  });
});
