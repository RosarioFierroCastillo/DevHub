import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FILE_ART } from '@/components/catalog/fileIcons';
import { CATEGORY_ICONS, hasToolIcon } from '@/components/catalog/icons';
import { calculateContrastRatio, FALLBACK_BRAND_CONFIG, validateBrandConfig } from '@/config/brandSchema';
import { formatTime, parseTime } from '@/core/media/audioEngine';
import { CATEGORY_ORDER } from '@/i18n/messages';
import { translate } from '@/i18n/useI18n';
import { TOOL_HIGHLIGHTS, toolHighlights } from '@/tools/highlights';
import { registerAllTools } from '@/tools/registerAll';
import { getAllRegisteredTools } from '@/tools/registry';

registerAllTools();
const tools = getAllRegisteredTools().map((t) => t.manifest);

describe('Home catalog', () => {
  it('describes every tool, and only existing ones, in both languages', () => {
    expect(Object.keys(TOOL_HIGHLIGHTS).sort()).toEqual(tools.map((m) => m.id).sort());
    for (const m of tools) {
      for (const locale of ['es-MX', 'en'] as const) {
        const list = toolHighlights(m.id, locale);
        expect(list.length, m.id).toBeGreaterThanOrEqual(3);
        expect(list.length, m.id).toBeLessThanOrEqual(4);
        expect(new Set(list).size, m.id).toBe(list.length);
        expect(list.every((l) => l.trim().length > 0), m.id).toBe(true);
        expect(translate(locale, m.titleKey), m.id).not.toBe(m.titleKey);
      }
    }
  });
  it('shows the kind of file in every PDF tool, and only in tools that exist', () => {
    const ids = tools.map((m) => m.id);
    expect(Object.keys(FILE_ART).filter((id) => !ids.includes(id))).toEqual([]);
    expect(tools.filter((m) => m.category === 'pdf' && !(m.id in FILE_ART)).map((m) => m.id)).toEqual([]);
    // A colour without a definition would leave the drawing black
    const css = readFileSync('src/styles/main.css', 'utf8');
    for (const kind of new Set(Object.values(FILE_ART).flatMap((a) => a.files))) expect(css).toContain(`--file-${kind}:`);
  });
  it('has an icon and a place in the menu for every tool', () => {
    for (const m of tools) {
      expect(hasToolIcon(m.iconName), `${m.id} ${m.iconName}`).toBe(true);
      expect(CATEGORY_ORDER, m.id).toContain(m.category);
    }
    expect(Object.keys(CATEGORY_ICONS).sort()).toEqual([...CATEGORY_ORDER].sort());
    expect(new Set(tools.map((m) => m.slug)).size).toBe(tools.length);
  });
});

describe('Category colours', () => {
  const shipped = JSON.parse(readFileSync('public/config/brand.json', 'utf8')) as Record<string, unknown>;
  it('ships colours on which white text is readable', () => {
    const r = validateBrandConfig(shipped);
    expect(r.warnings).toEqual([]);
    expect(Object.keys(r.config.theme.categories).sort()).toEqual([...CATEGORY_ORDER].sort());
    for (const [id, color] of Object.entries(r.config.theme.categories)) expect(calculateContrastRatio(color, '#ffffff'), id).toBeGreaterThanOrEqual(4.5);
  });
  it('replaces pale or malformed colours and says so', () => {
    const theme = { ...(shipped.theme as object), categories: { pdf: '#ffdddd', audio: 'url(x)', image: '#123456' } };
    const r = validateBrandConfig({ ...shipped, theme });
    expect(r.config.theme.categories).toEqual({ ...FALLBACK_BRAND_CONFIG.theme.categories, image: '#123456' });
    expect(r.warnings.length).toBeGreaterThanOrEqual(2);
  });
});

describe('Clip times', () => {
  it('reads the usual ways to write a time', () => {
    expect(['1:02:03.5', '2:03', '45,2', '90', '0:00'].map(parseTime)).toEqual([3723.5, 123, 45.2, 90, 0]);
    expect(['', 'a', '1:', '-3', '1:2:3:4'].map(parseTime)).toEqual([null, null, null, null, null]);
  });
  it('writes them back, carrying the rounding', () => {
    expect([formatTime(3723.5), formatTime(59.96, 1), formatTime(5, 1), formatTime(119.6)]).toEqual(['1:02:04', '1:00.0', '0:05.0', '2:00']);
  });
});
