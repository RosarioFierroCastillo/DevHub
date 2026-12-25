// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AD_FREE_TOOLS, adState } from '@/core/ads/ads';
import { FALLBACK_BRAND_CONFIG, validateBrandConfig } from '@/config/brandSchema';
import { GUIDE_FILES } from '@/content/guides';
import { PAGES } from '@/content/pages';
import { CATEGORY_ORDER } from '@/i18n/messages';
import { fillShell, rootFiles, staticPages } from '@/seo/pages';
import { registerAllTools } from '@/tools/registerAll';
import { getAllRegisteredTools, relatedTools } from '@/tools/registry';

registerAllTools();
const tools = getAllRegisteredTools().map((t) => t.manifest);
const brand = JSON.parse(readFileSync('public/config/brand.json', 'utf8')) as Record<string, unknown>;
const live = { mode: 'live', client: 'ca-pub-1234567890123456', slots: { home: '1234567890', guide: '2234567890' } };
const withBrand = (ads: unknown, siteUrl: unknown = null) => ({ ...brand, brand: { ...(brand.brand as object), siteUrl }, ads });

describe('Guides', () => {
  it('has one of its own for every tool, in both languages', async () => {
    const seen = new Set<string>();
    for (const category of CATEGORY_ORDER) {
      const { GUIDES } = await GUIDE_FILES[category]();
      expect(Object.keys(GUIDES).sort(), category).toEqual(tools.filter((m) => m.category === category).map((m) => m.id).sort());
      for (const [id, [about, steps, faq]] of Object.entries(GUIDES)) {
        expect(steps.length, id).toBeGreaterThanOrEqual(3);
        expect(faq.length, id).toBeGreaterThanOrEqual(2);
        for (const text of [about, ...steps, ...faq.flat()]) expect(text.length === 2 && text.every((x) => x.trim().length > 1), id).toBe(true);
        for (const text of [about, ...faq.map((f) => f[1])]) {
          expect(seen.has(text[0]), `${id}: ${text[0]}`).toBe(false);
          seen.add(text[0]);
        }
      }
    }
  });
  it('links every tool from another one', () => {
    const linked = new Set(tools.flatMap((m) => relatedTools(m, () => true).map((r) => r.id)));
    expect(tools.filter((m) => !linked.has(m.id)).map((m) => m.id)).toEqual([]);
    expect(relatedTools(tools[0]!, () => true).some((m) => m.id === tools[0]!.id)).toBe(false);
  });
});

describe('Ads', () => {
  it('ships as a test version, without contacting anyone', () => {
    const { config, warnings } = validateBrandConfig(brand);
    expect(warnings).toEqual([]);
    expect(config.ads).toEqual({ mode: 'preview', client: null, slots: { home: null, sides: null, sidebar: null, guide: null } });
    expect(FALLBACK_BRAND_CONFIG.ads.mode).toBe('off');
  });
  it('turns off when the account is missing or malformed', () => {
    for (const bad of [{ ...live, client: 'pub-1' }, { ...live, client: null }, { ...live, slots: {} }, { ...live, slots: { home: '"><script>' } }]) {
      const r = validateBrandConfig(withBrand(bad));
      expect(r.config.ads.mode).toBe('off');
      expect(r.warnings).toHaveLength(1);
    }
  });
  it('never appears in the tools that handle private data', () => {
    const { ads } = validateBrandConfig(withBrand(live)).config;
    expect([...AD_FREE_TOOLS].filter((id) => !tools.some((m) => m.id === id))).toEqual([]);
    for (const id of AD_FREE_TOOLS) for (const mode of ['live', 'preview'] as const) expect(adState({ ...ads, mode }, 'guide', id)).toBe('none');
    expect([adState(ads, 'home'), adState(ads, 'guide', 'F2-18A'), adState(ads, 'sidebar', 'F2-18A')]).toEqual(['live', 'live', 'none']);
  });
});

describe('Pages for search engines', () => {
  it('writes each page with its own title, description and texts', async () => {
    const { pages, config } = await staticPages(withBrand(live, 'https://toolix.example/'));
    expect(new Set(pages.map((p) => p.title)).size).toBe(pages.length);
    expect(pages.some((p) => p.path === '/herramientas/mi-ip-publica')).toBe(false);
    for (const page of Object.values(PAGES)) expect(pages.map((p) => p.path)).toContain(page.path);
    const merge = pages.find((p) => p.path === '/herramientas/unir-pdf')!;
    const html = fillShell(readFileSync('index.html', 'utf8'), merge, config.brand.siteUrl);
    expect(html).toContain('<title>Unir PDF · Toolix</title>');
    expect(html).toContain('<link rel="canonical" href="https://toolix.example/herramientas/unir-pdf" />');
    expect(html).toContain('<h1>Unir PDF</h1>');
    const files = rootFiles(config, ['/', ...pages.map((p) => p.path)]);
    expect(files['sitemap.xml']!.match(/<loc>/g)).toHaveLength(pages.length + 1);
    expect(files['robots.txt']).toContain('Sitemap: https://toolix.example/sitemap.xml');
    expect(files['ads.txt']).toBe('google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n');
  });
  it('writes neither the site map nor ads.txt without an address and an account', async () => {
    const { config } = await staticPages(brand);
    expect(Object.keys(rootFiles(config, ['/']))).toEqual(['robots.txt']);
  });
});
