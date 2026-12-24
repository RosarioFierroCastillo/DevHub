export const MANIFEST_PATH = '/manifest.webmanifest';
export const BRAND_PATH = '/config/brand.json';
export const CACHE_PREFIX = 'offline-assets-';

const SHORTCUTS: Array<[slug: string, es: string, en: string]> = [
  ['json-formatter', 'Formatear JSON', 'Format JSON'],
  ['generador-in-sql', 'Generar IN de SQL', 'Generate SQL IN'],
  ['generador-guid', 'Generar GUID', 'Generate GUIDs'],
  ['comparador-textos', 'Comparar textos', 'Compare text'],
];
const ICON_TYPES: Record<string, string> = { svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp' };

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (typeof v === 'object' && v !== null ? (v as Obj) : {});
const text = (v: unknown, fallback: string, max: number): string => (typeof v === 'string' && v.trim() ? v.replace(/[<>]/g, '').trim().slice(0, max) : fallback);
const color = (v: unknown): string | undefined => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : undefined);

/** Same-origin assets named by the brand, so custom logos also work offline */
export function brandAssets(brandJson: unknown): string[] {
  const b = obj(obj(brandJson).brand);
  return [...new Set([b.faviconUrl, b.logoUrl].filter((u): u is string => typeof u === 'string' && /^\/(?!\/)[\w./-]+$/.test(u) && !u.includes('..')))];
}

/** Built from brand.json, the single source of branding. Used by the build and by the service worker. */
export function buildWebManifest(brandJson: unknown): Obj {
  const root = obj(brandJson);
  const b = obj(root.brand);
  const palette = obj(obj(root.theme).light);
  const en = obj(root.locale).default === 'en';
  const name = text(b.name, 'App', 80);
  const icons = brandAssets(brandJson).flatMap((src) => {
    const type = ICON_TYPES[src.split('.').pop()?.toLowerCase() ?? ''];
    return type ? [{ src, type, sizes: 'any', purpose: 'any' }] : [];
  });
  return {
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    lang: en ? 'en' : 'es-MX',
    name,
    short_name: text(b.shortName, name, 32),
    description: text(b.tagline, name, 160),
    ...(color(palette.background) ? { background_color: color(palette.background) } : {}),
    ...(color(palette.surface) ? { theme_color: color(palette.surface) } : {}),
    icons,
    shortcuts: SHORTCUTS.map(([slug, es, enName]) => ({ name: en ? enName : es, url: `/herramientas/${slug}` })),
  };
}
