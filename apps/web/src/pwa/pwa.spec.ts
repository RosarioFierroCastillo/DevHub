// @vitest-environment node
import { describe, expect, it } from 'vitest';
import brand from '../../public/config/brand.json';
import { registerAllTools } from '@/tools/registerAll';
import { findToolBySlug } from '@/tools/registry';
import { chooseStrategy, isCacheable, staleCaches } from './routing';
import { brandAssets, buildWebManifest } from './webManifest';

const origin = 'https://example.test';
const files = new Set(['/', '/assets/a.js', '/config/brand.json']);
const pick = (path: string, mode = 'cors', method = 'GET') => chooseStrategy({ url: new URL(path, origin).href, mode, method }, origin, files);

describe('F2-27 offline app', () => {
  it('never handles the API, other origins, writes or unknown files', () => {
    expect(pick('/api/v1/net/dns')).toBe('bypass');
    expect(pick('/api/v1/x', 'navigate')).toBe('bypass');
    expect(pick('/health/ready')).toBe('bypass');
    expect(pick('https://other.test/assets/a.js')).toBe('bypass');
    expect(pick('/assets/a.js', 'cors', 'POST')).toBe('bypass');
    expect(pick('/sw.js')).toBe('bypass');
    expect(pick('/otra-cosa.txt')).toBe('bypass');
  });
  it('serves the shell for any route and refreshes the brand from the network', () => {
    expect(pick('/herramientas/base64?x=1', 'navigate')).toBe('app-shell');
    expect(pick('/assets/a.js')).toBe('cache-first');
    expect(pick('/config/brand.json')).toBe('network-first');
    expect(pick('/branding/logo.svg')).toBe('network-first');
    expect(pick('/manifest.webmanifest')).toBe('manifest');
  });
  it('refuses to store HTML fallbacks, errors and redirects as scripts', () => {
    const res = (type: string, extra = {}) => ({ ok: true, redirected: false, headers: new Headers({ 'content-type': type }), ...extra });
    expect(isCacheable('/assets/a.js', res('text/javascript'))).toBe(true);
    expect(isCacheable('/assets/a.js', res('text/html; charset=utf-8'))).toBe(false);
    expect(isCacheable('/', res('text/html'))).toBe(true);
    expect(isCacheable('/', res('text/html', { redirected: true }))).toBe(false);
    expect(isCacheable('/assets/a.js', res('text/javascript', { ok: false }))).toBe(false);
  });
  it('keeps the current and previous versions only', () => {
    expect(staleCaches(['x', 'p-1', 'p-2', 'p-3'], 'p-', 'p-3')).toEqual(['p-1']);
    expect(staleCaches(['p-1'], 'p-', 'p-1')).toEqual([]);
  });
  it('builds the manifest from the brand and links existing tools', () => {
    registerAllTools();
    const m = buildWebManifest(brand);
    expect(m).toMatchObject({ name: brand.brand.name, short_name: brand.brand.shortName, theme_color: brand.theme.light.surface, start_url: '/' });
    for (const s of m.shortcuts as Array<{ url: string }>) expect(findToolBySlug(s.url.split('/').pop()!), s.url).toBeTruthy();
  });
  it('tolerates a broken brand and ignores unsafe assets', () => {
    expect(buildWebManifest(null)).toMatchObject({ name: 'App', icons: [] });
    expect(brandAssets({ brand: { logoUrl: 'https://cdn.test/x.png', faviconUrl: '//evil.test/x.svg' } })).toEqual([]);
    expect(brandAssets({ brand: { logoUrl: '/../x.svg' } })).toEqual([]);
  });
});
