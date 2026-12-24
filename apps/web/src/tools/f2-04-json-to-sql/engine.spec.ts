// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { jsonToSql } from './engine';

const base = { dialect: 'postgresql', tableName: 's.t', nested: 'reject', mapping: '', includeCreate: false } as const;

describe('F2-04 JSON to SQL', () => {
  it('infers types, fills missing values and keeps numeric strings as text', () => {
    const r = jsonToSql('[{"a":1,"b":"007"},{"a":2.5,"c":true}]', { ...base, includeCreate: true });
    expect(r.ok && r.data).toBe('CREATE TABLE "s"."t" (\n  "a" NUMERIC,\n  "b" TEXT,\n  "c" BOOLEAN\n);\n\nINSERT INTO "s"."t" ("a", "b", "c") VALUES\n  (1, \'007\', NULL),\n  (2.5, NULL, TRUE);');
  });
  it('reports nesting and applies the chosen policy', () => {
    const src = '[{"a":{"b":1}}]';
    const rejected = jsonToSql(src, base);
    expect(!rejected.ok && rejected.message).toContain("'a'");
    expect(jsonToSql(src, { ...base, nested: 'flatten' })).toMatchObject({ data: 'INSERT INTO "s"."t" ("a_b") VALUES\n  (1);' });
    const text = jsonToSql(src, { ...base, nested: 'json-text' });
    expect(text.ok && text.data).toContain(`'{"b":1}'`);
    expect(jsonToSql('[{"a":[1]}]', { ...base, nested: 'flatten' }).ok).toBe(false);
  });
  it('applies mappings and validates them', () => {
    const r = jsonToSql('{"a":{"b":"x"},"z":1}', { ...base, nested: 'flatten', mapping: 'a.b = nombre VARCHAR(10)' });
    expect(r.ok && r.data).toBe('INSERT INTO "s"."t" ("nombre") VALUES\n  (\'x\');');
    expect(jsonToSql('{"a":1}', { ...base, mapping: 'q = x' }).ok).toBe(false);
    expect(jsonToSql('{"a":1}', { ...base, mapping: 'a = x INT); DROP TABLE y' }).ok).toBe(false);
  });
  it('never corrupts data silently', () => {
    expect(jsonToSql('[{"a":12345678901234567890}]', base).ok).toBe(false);
    expect(jsonToSql('[{"a":"NULL"}]', base).ok).toBe(false);
    expect(jsonToSql('[{"a b":1,"a-b":2}]', base).ok).toBe(false);
    expect(jsonToSql('[]', base).ok).toBe(false);
  });
});
