import { chooseStrategy, isCacheable, staleCaches } from './routing';
import { BRAND_PATH, brandAssets, buildWebManifest, CACHE_PREFIX } from './webManifest';

declare const self: ServiceWorkerGlobalScope;
// Replaced at build time by pwa/offlinePlugin.ts
declare const __SW_FILES__: string[];
declare const __SW_VERSION__: string;

const FILES = __SW_FILES__;
const PRECACHED = new Set(FILES);
const CACHE = CACHE_PREFIX + __SW_VERSION__;
const MATCH: CacheQueryOptions = { ignoreVary: true };

async function store(cache: Cache, path: string): Promise<void> {
  // Hashed names never change content, so an earlier version's copy can be reused
  const reusable = path.startsWith('/assets/') ? await caches.match(path, MATCH) : undefined;
  const response = reusable ?? (await fetch(path, { cache: path.startsWith('/assets/') ? 'default' : 'reload', credentials: 'same-origin' }));
  if (!isCacheable(path, response)) throw new Error(`Not cacheable: ${path}`);
  await cache.put(path, response);
}

async function precache(): Promise<void> {
  const cache = await caches.open(CACHE);
  const queue = [...FILES];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let path = queue.shift(); path !== undefined; path = queue.shift()) await store(cache, path);
    })
  );
  const brand = await cache.match(BRAND_PATH);
  // A missing custom logo must not prevent the tools from working offline
  if (brand) await Promise.allSettled(brandAssets(await brand.json()).filter((p) => !PRECACHED.has(p)).map((p) => store(cache, p)));
}

async function networkFirst(path: string, request: Request): Promise<Response> {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (isCacheable(path, response)) await cache.put(path, response.clone());
    return response;
  } catch (error) {
    const saved = await cache.match(path, MATCH);
    if (saved) return saved;
    throw error;
  }
}

async function cacheFirst(path: string, request: Request): Promise<Response> {
  const current = await (await caches.open(CACHE)).match(path, MATCH);
  return current ?? (await caches.match(path, MATCH)) ?? fetch(request);
}

async function manifest(): Promise<Response> {
  const brand = await networkFirst(BRAND_PATH, new Request(BRAND_PATH, { cache: 'no-cache' }));
  return new Response(JSON.stringify(buildWebManifest(await brand.json())), { headers: { 'content-type': 'application/manifest+json' } });
}

self.addEventListener('install', (event) => event.waitUntil(precache()));

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await Promise.all(staleCaches(await caches.keys(), CACHE_PREFIX, CACHE).map((n) => caches.delete(n)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') void self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const path = new URL(request.url).pathname;
  switch (chooseStrategy(request, self.location.origin, PRECACHED)) {
    case 'manifest':
      return event.respondWith(manifest().catch(() => fetch(request)));
    case 'network-first':
      return event.respondWith(networkFirst(path, request));
    case 'cache-first':
      return event.respondWith(cacheFirst(path, request));
    case 'app-shell':
      return event.respondWith(cacheFirst('/', request));
    case 'bypass':
      return;
  }
});
