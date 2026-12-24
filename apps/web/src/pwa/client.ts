import { reactive, readonly } from 'vue';
import { CACHE_PREFIX, MANIFEST_PATH } from './webManifest';

export type OfflineStatus = 'unavailable' | 'preparing' | 'ready' | 'error' | 'cleared';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const state = reactive({ status: 'unavailable' as OfflineStatus, updateReady: false, canInstall: false, installed: false });
export const offlineState = readonly(state);

let promptEvent: InstallPromptEvent | null = null;
let registration: ServiceWorkerRegistration | null = null;
let reloading = false;
const UPDATE_EVERY_MS = 60 * 60 * 1000;

function linkManifest(): void {
  if (document.querySelector('link[rel="manifest"]')) return;
  const link = document.createElement('link');
  link.rel = 'manifest';
  link.href = MANIFEST_PATH;
  document.head.append(link);
}

function watch(worker: ServiceWorker | null): void {
  worker?.addEventListener('statechange', () => {
    // With a controller this is a new version waiting; without one it is the first installation
    if (worker.state === 'installed' && navigator.serviceWorker.controller) state.updateReady = true;
    if (worker.state === 'redundant' && state.status === 'preparing') state.status = 'error';
  });
}

async function register(): Promise<void> {
  try {
    registration = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
    if (registration.waiting && navigator.serviceWorker.controller) state.updateReady = true;
    watch(registration.installing);
    registration.addEventListener('updatefound', () => watch(registration?.installing ?? null));
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true }));
    }
    state.status = 'ready';
    // Linked only now so the browser receives the manifest built from the live brand
    linkManifest();
  } catch {
    state.status = 'error';
  }
}

export function initOffline(): void {
  state.installed = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    promptEvent = event as InstallPromptEvent;
    state.canInstall = true;
  });
  window.addEventListener('appinstalled', () => {
    promptEvent = null;
    state.canInstall = false;
    state.installed = true;
  });
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  state.status = 'preparing';
  if (document.readyState === 'complete') void register();
  else window.addEventListener('load', () => void register(), { once: true });

  let lastCheck = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !registration || Date.now() - lastCheck < UPDATE_EVERY_MS) return;
    lastCheck = Date.now();
    registration.update().catch(() => undefined); // offline: try again later
  });
}

export async function installApp(): Promise<void> {
  const event = promptEvent;
  if (!event) return;
  promptEvent = null;
  state.canInstall = false;
  await event.prompt();
}

/** Asks the server for a newer version. Returns whether one was found. */
export async function checkForUpdate(): Promise<boolean | 'failed'> {
  try {
    await registration?.update();
    return Boolean(registration?.installing || registration?.waiting);
  } catch {
    return 'failed';
  }
}

/** Reloads the page, so it only runs when the person asks for it */
export function applyUpdate(): void {
  if (!registration?.waiting) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });
  registration.waiting.postMessage('SKIP_WAITING');
}

export async function offlineCopies(): Promise<Array<{ version: string; files: number }>> {
  if (!('caches' in window)) return [];
  const names = (await caches.keys()).filter((n) => n.startsWith(CACHE_PREFIX));
  return Promise.all(names.map(async (n) => ({ version: n.slice(CACHE_PREFIX.length), files: (await (await caches.open(n)).keys()).length })));
}

export async function clearOfflineCopy(): Promise<void> {
  await registration?.unregister();
  registration = null;
  for (const n of await caches.keys()) if (n.startsWith(CACHE_PREFIX)) await caches.delete(n);
  state.status = 'cleared';
  state.updateReady = false;
}
