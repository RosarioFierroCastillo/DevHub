// @vitest-environment node
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { inferShape, jsonToModels, mergeShapes, tableToModels } from './engine';

const opts = { language: 'typescript', rootName: 'Root', packageName: '' } as const;
const run = (json: string, o: object = {}) => {
  const r = jsonToModels(json, { ...opts, ...o });
  if (!r.ok) throw new Error(r.message);
  return r.data;
};
const syntaxErrors = (code: string) => ts.transpileModule(code, { reportDiagnostics: true }).diagnostics ?? [];

describe('F2-10 model generators', () => {
  it('produces TypeScript that compiles, with optional, nullable and quoted keys', () => {
    const code = run('{"a-b":1,"items":[{"x":1,"n":null},{"y":"s","n":"t"}],"items2":[[1,null]]}');
    expect(syntaxErrors(code)).toHaveLength(0);
    expect(code).toContain('"a-b": number;');
    expect(code).toContain('x?: number;');
    expect(code).toContain('n: string | null;');
    expect(code).toContain('items2: (number | null)[][];');
  });
  it('merges numbers, marks mixed types and handles empty arrays', () => {
    expect(mergeShapes(inferShape(1), inferShape(2.5)).kind).toBe('decimal');
    expect(mergeShapes(inferShape(1), inferShape('a')).kind).toBe('mixed');
    expect(inferShape(3_000_000_000).kind).toBe('long');
    expect(run('{"e":[]}')).toContain('e: unknown[];');
  });
  it('avoids Java reserved words and collisions', () => {
    const code = run('{"class":1,"a_b":1,"aB":2,"9x":true,"list":{"q":1.5}}', { language: 'java', packageName: 'com.example' });
    expect(code).toContain('@JsonProperty("class") Integer class_');
    expect(code).toMatch(/Integer aB,[\s\S]*Integer aB2/);
    expect(code).toContain('Boolean _9x');
    expect(code).toContain('public record List2(');
    expect(code).toContain('import java.math.BigDecimal;');
    expect((code.match(/\{/g) ?? []).length).toBe((code.match(/\}/g) ?? []).length);
  });
  it('escapes keys inside annotations', () => {
    expect(run('{"a\\"b\\\\":1}', { language: 'java' })).toContain('@JsonProperty("a\\"b\\\\")');
  });
  it('builds C# models from tables with nullability', () => {
    const r = tableToModels('Producto,precio\nx,1.5\n,2', { language: 'csharp', rootName: 'producto', packageName: 'A.B' });
    expect(r.ok && r.data).toContain('public string? Producto2 { get; set; }');
    expect(r.ok && r.data).toContain('public decimal Precio { get; set; }');
  });
  it('rejects scalars, invalid JSON and invalid packages', () => {
    expect(jsonToModels('3', opts).ok).toBe(false);
    expect(jsonToModels('{', opts).ok).toBe(false);
    expect(jsonToModels('{"a":1}', { ...opts, language: 'java', packageName: 'a; b' }).ok).toBe(false);
  });
});
