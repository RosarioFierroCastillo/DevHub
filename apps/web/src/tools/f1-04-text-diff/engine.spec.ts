import { describe, expect, it } from 'vitest';
import { compareTexts } from './engine';

describe('F1-04 Text Comparator (Diff) Engine', () => {
  it('reports identical=true and 0 differences when comparing equal texts', () => {
    const res = compareTexts('linea 1\nlinea 2', 'linea 1\r\nlinea 2', {
      granularity: 'line',
      normalizeLineEndings: true,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.identical).toBe(true);
    expect(res.data.stats.totalChanges).toBe(0);
    expect(res.data.unifiedPatch).toBe('');
  });

  it('detects insertions, deletions, and replacements in line, word, and char modes', () => {
    const lineRes = compareTexts('alpha\nbeta\ngamma\n', 'alpha\nbeta-mod\ngamma\ndelta\n', {
      granularity: 'line',
    });
    expect(lineRes.ok).toBe(true);
    if (!lineRes.ok) return;
    expect(lineRes.data.identical).toBe(false);
    expect(lineRes.data.stats.addedUnits).toBe(2);
    expect(lineRes.data.stats.removedUnits).toBe(1);
    expect(lineRes.data.unifiedPatch).toContain('-beta');
    expect(lineRes.data.unifiedPatch).toContain('+beta-mod');

    const wordRes = compareTexts('SELECT id FROM clientes', 'SELECT id, nombre FROM clientes', {
      granularity: 'word',
    });
    expect(wordRes.ok).toBe(true);
    if (wordRes.ok) {
      expect(wordRes.data.segments.some((s) => s.kind === 'added' && s.value.includes('nombre'))).toBe(true);
    }

    const charRes = compareTexts('v1.2.0', 'v1.3.0', { granularity: 'char' });
    expect(charRes.ok).toBe(true);
    if (charRes.ok) {
      expect(charRes.data.segments.some((s) => s.kind === 'removed' && s.value === '2')).toBe(true);
      expect(charRes.data.segments.some((s) => s.kind === 'added' && s.value === '3')).toBe(true);
    }
  });

  it('escapes HTML entities in escapedHtmlValue and handles <script> payloads safely', () => {
    const res = compareTexts('<div>safe</div>', '<script>alert("xss")</script>');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const added = res.data.segments.find((s) => s.kind === 'added');
    expect(added?.escapedHtmlValue).toContain('&lt;script&gt;');
  });
});
