// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { SAMPLE_EC } from '@/tools/f3-05-certificates/samples';
import { registerAllTools } from '@/tools/registerAll';
import { findToolBySlug } from '@/tools/registry';
import { detectFormats } from './engine';
import { FORMATS } from './formats';

const top = (t: string) => {
  const r = detectFormats(t);
  if (!r.ok) throw new Error(r.message);
  return r.data[0] ? [r.data[0].format, r.data[0].confidence] : null;
};

describe('F3-12 format detector', () => {
  it.each([
    ['{"a":1}', 'json', 3], ['[1,2]', 'json', 3], ["{'a': 1}", 'json', 1], ['{"a":1}\n{"a":2}', 'jsonl', 3],
    ['<a><b/></a>', 'xml', 3], ['<!DOCTYPE html><html></html>', 'html', 3], ['<p>hola<br></p>', 'html', 2],
    ['SELECT * FROM x', 'sql', 2], ['-- nota\ncreate table x (id int)', 'sql', 2],
    ['a,b\n1,2\n3,4', 'csv', 2], ['a\tb\n1\t2', 'csv', 2],
    ['SG9sYSBtdW5kbyE=', 'base64', 2], ['iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB', 'base64', 3],
    ['eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc', 'jwt', 3], [SAMPLE_EC, 'certificate', 3],
    ['2026-01-31\n2026-02-01', 'date', 3], ['31/01/2026', 'date', 2], ['01/02/2026', 'date', 1],
    ['1767225600', 'timestamp', 2], ['0 9 * * 1-5', 'cron', 2], ['10.0.0.1\n10.0.0.0/8', 'ip', 3],
    ['6f9619ff-8b86-4011-b42d-00c04fc964ff', 'guid', 3], ['https://x.test/a', 'url', 3],
    ['2026-01-01 10:00:00 INFO arranque listo\n2026-01-01 10:00:01 ERROR falla de red', 'log', 2],
    ['d41d8cd98f00b204e9800998ecf8427e', 'hex', 2], ['manzana\npera\nuva', 'list', 2], ['uno, dos, tres', 'list', 1],
  ])('%s', (text, format, confidence) => {
    expect(top(text)).toEqual([format, confidence]);
  });
  it('reports ambiguity and unknown text', () => {
    const a = detectFormats('01/02/2026');
    expect(a.ok && a.warnings).toHaveLength(1);
    expect(top('Hola, buen día')).toBeNull();
    expect(detectFormats('').ok).toBe(false);
  });
  it('stays fast on hostile input', () => {
    const start = performance.now();
    for (const t of ['* '.repeat(50_000), '1.'.repeat(100_000), '<'.repeat(100_000), `${'1,'.repeat(50_000)}x`, '{"a":'.repeat(20_000)]) detectFormats(t);
    expect(performance.now() - start).toBeLessThan(5000);
  });
  it('suggests only existing tools', () => {
    registerAllTools();
    for (const f of Object.values(FORMATS)) for (const s of f.tools) expect(findToolBySlug(s), s).toBeTruthy();
  });
});
