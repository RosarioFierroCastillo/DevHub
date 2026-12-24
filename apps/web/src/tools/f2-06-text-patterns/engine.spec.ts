// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { countText, extractPatterns, findPatterns, replaceMany } from './engine';

describe('F2-06 patterns, replace and counter', () => {
  it('validates ranges instead of matching shape only', () => {
    expect(findPatterns('10.0.0.1 999.1.1.1 1.2.3.4.5', ['ipv4']).map((m) => m.value)).toEqual(['10.0.0.1']);
    expect(findPatterns('2026-02-30 2026-02-28 31/12/2025', ['date']).map((m) => m.value)).toEqual(['2026-02-28', '31/12/2025']);
    expect(findPatterns('2026-02-28 y 55 1234 5678', ['phone']).map((m) => m.value)).toEqual(['55 1234 5678']);
    expect(findPatterns('a.b+c@mail.example.com, x@y', ['email']).map((m) => m.value)).toEqual(['a.b+c@mail.example.com']);
    expect(findPatterns('ver https://example.com/a?b=1.', ['url'])[0]?.value).toBe('https://example.com/a?b=1');
    expect(findPatterns('-1,250.50 abc12 7', ['number']).map((m) => m.value)).toEqual(['-1,250.50', '7']);
  });
  it('reports line numbers, uniqueness and empty selections', () => {
    const r = extractPatterns('a@b.com\na@b.com', ['email'], true);
    expect(r).toMatchObject({ ok: true, data: [{ line: 1 }] });
    expect(extractPatterns('x', [], true).ok).toBe(false);
  });
  it('applies rules in order, literally', () => {
    const r = replaceMany('a.a $1', 'a. => b\nb => $&\n$1 => ok', { caseSensitive: true, wholeWord: false });
    expect(r).toMatchObject({ ok: true, data: { text: '$&a ok' } });
    expect(replaceMany('caso casos', 'caso => x', { caseSensitive: true, wholeWord: true })).toMatchObject({ data: { text: 'x casos' } });
    expect(replaceMany('a', 'sin flecha', { caseSensitive: true, wholeWord: false }).ok).toBe(false);
  });
  it('counts Unicode code points and words', () => {
    expect(countText('Niño niño 😀\nfin')).toMatchObject({ data: { characters: 15, words: 3, uniqueWords: 2, lines: 2 } });
  });
  it('finishes quickly on adversarial input', () => {
    const start = performance.now();
    findPatterns('1 '.repeat(50_000) + 'a'.repeat(100_000) + '@', ['email', 'phone', 'number', 'date']);
    expect(performance.now() - start).toBeLessThan(3000);
  });
});
