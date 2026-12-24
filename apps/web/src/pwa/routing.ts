import { BRAND_PATH, MANIFEST_PATH } from './webManifest';

export type Strategy = 'manifest' | 'network-first' | 'cache-first' | 'app-shell' | 'bypass';

/** Only public application files are ever cached. The API, other origins and anything unknown go straight to the network. */
export function chooseStrategy(r: { method: string; url: string; mode: string }, origin: string, precached: ReadonlySet<string>): Strategy {
  const url = new URL(r.url);
  if (r.method !== 'GET' || url.origin !== origin) return 'bypass';
  const path = url.pathname;
  if (/^\/(api|health)(\/|$)/.test(path) || path === '/sw.js') return 'bypass';
  if (path === MANIFEST_PATH) return 'manifest';
  if (path === BRAND_PATH || path.startsWith('/branding/')) return 'network-first';
  if (r.mode === 'navigate') return 'app-shell';
  // Old hashed files stay reachable for tabs that have not been updated yet
  if (path.startsWith('/assets/') || precached.has(path)) return 'cache-first';
  return 'bypass';
}

/** A SPA fallback answers missing files with index.html; caching that as a script would break the app */
export function isCacheable(path: string, response: Pick<Response, 'ok' | 'redirected' | 'headers'>): boolean {
  if (!response.ok || response.redirected) return false;
  const html = (response.headers.get('content-type') ?? '').includes('text/html');
  return html === (path === '/' || path.endsWith('.html'));
}

/** Keeps the current version and the one before it. `names` comes in creation order. */
export function staleCaches(names: string[], prefix: string, current: string): string[] {
  const others = names.filter((n) => n.startsWith(prefix) && n !== current);
  return others.slice(0, -1);
}
