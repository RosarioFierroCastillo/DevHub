// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { escapeString, minifySource, unescapeString, type EscapeTarget } from './engine';

const min = async (s: string, l: 'json' | 'css' | 'js' | 'html') => {
  const r = await minifySource(s, l);
  if (!r.ok) throw new Error(r.message);
  return r.data.code;
};

describe('F2-14 escape and minify', () => {
  it('round-trips tricky text in every format', () => {
    const texts = [`O'Neil "x" \\ <b>&amp;</b> 100%`, 'línea 1\nlínea 2\t😀', '\u0001\u2028fin'];
    for (const target of ['sql', 'json', 'html', 'csharp', 'url'] as EscapeTarget[]) {
      for (const t of texts) {
        const e = escapeString(t, target);
        expect(e.ok && unescapeString(e.data, target), `${target}: ${t}`).toMatchObject({ ok: true, data: t });
      }
    }
  });
  it('rejects invalid encoded strings', () => {
    expect(unescapeString("'a'b'", 'sql').ok).toBe(false);
    expect(unescapeString('"a\\q"', 'csharp').ok).toBe(false);
    expect(unescapeString('%E0%A4%A', 'url').ok).toBe(false);
    expect(unescapeString('"a\\x"', 'json').ok).toBe(false);
    expect(unescapeString('@"a""b\\"', 'csharp')).toMatchObject({ data: 'a"b\\' });
  });
  it('minifies JavaScript without renaming globals and reports the error position', async () => {
    expect(await min('// c\nfunction suma(primero, segundo) { return primero + segundo; }', 'js')).toMatch(/^function suma\((\w),(\w)\)\{return \1\+\2\}$/);
    const r = await minifySource('let a = ;', 'js');
    expect(!r.ok && r.message).toContain('línea 1');
  });
  it('minifies CSS preserving order, and rejects malformed CSS', async () => {
    expect(await min('/* x */ a { color : #ff0000 ; }\n\n@media (min-width: 10px) { b { margin: 0px } }', 'css')).toBe('a{color:red}@media (min-width:10px){b{margin:0}}');
    expect((await minifySource('a { color red; }', 'css')).ok).toBe(false);
  });
  it('minifies HTML keeping inline spaces, pre and conditional comments', async () => {
    expect(await min('<p>\n  <b>a</b>   <i>b</i>\n</p><!-- x --><pre>a\n  b</pre><!--[if mso]>k<![endif]-->', 'html')).toBe('<p> <b>a</b> <i>b</i> </p><pre>a\n  b</pre><!--[if mso]>k<![endif]-->');
    expect(await min('<!doctype html><html><head></head><body> x </body></html>', 'html')).toMatch(/^<!DOCTYPE html><html>/);
    expect((await minifySource('<div a="1" a="2"></div>', 'html')).ok).toBe(false);
  });
  it('minifies JSON without altering big numbers', async () => {
    expect(await min('{ "a" : 12345678901234567890 }', 'json')).toBe('{"a":12345678901234567890}');
  });
});
