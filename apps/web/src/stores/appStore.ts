import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import type { SupportedLocale } from '@/core/contracts';
import {
  applyBrandTokensToDocument,
  FALLBACK_BRAND_CONFIG,
  loadRuntimeBrandConfig,
  NETWORK_TOOL_IDS,
  type BrandConfig,
  type ThemeMode,
} from '@/config/brandSchema';

const STORAGE_KEY = 'platform.prefs.v1';
const MAX_RECENTS = 8;

export interface RecentToolEntry {
  id: string;
  usedAt: string;
}

interface StoredPreferencesV1 {
  schemaVersion: 1;
  themeMode?: ThemeMode;
  locale?: SupportedLocale;
  favorites: string[];
  recents: RecentToolEntry[];
}

function readStoredPreferences(): StoredPreferencesV1 | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed.schemaVersion !== 1) return null;

    const favorites = Array.isArray(parsed.favorites)
      ? parsed.favorites.filter(
          (id): id is string => typeof id === 'string' && /^[A-Z0-9-]{3,16}$/.test(id)
        )
      : [];

    const recents = Array.isArray(parsed.recents)
      ? parsed.recents
          .filter(
            (item): item is RecentToolEntry =>
              typeof item === 'object' &&
              item !== null &&
              typeof (item as RecentToolEntry).id === 'string' &&
              /^[A-Z0-9-]{3,16}$/.test((item as RecentToolEntry).id) &&
              typeof (item as RecentToolEntry).usedAt === 'string'
          )
          .slice(0, MAX_RECENTS)
      : [];

    const themeMode: ThemeMode | undefined =
      parsed.themeMode === 'light' ||
      parsed.themeMode === 'dark' ||
      parsed.themeMode === 'system'
        ? parsed.themeMode
        : undefined;

    const locale: SupportedLocale | undefined =
      parsed.locale === 'es-MX' || parsed.locale === 'en' ? parsed.locale : undefined;

    return {
      schemaVersion: 1,
      themeMode,
      locale,
      favorites,
      recents,
    };
  } catch {
    return null;
  }
}

export const useAppStore = defineStore('app', () => {
  const brandConfig = ref<BrandConfig>(structuredClone(FALLBACK_BRAND_CONFIG));
  const brandWarnings = ref<string[]>([]);
  const themeMode = ref<ThemeMode>('system');
  const systemPrefersDark = ref<boolean>(false);
  const locale = ref<SupportedLocale>('es-MX');
  const favorites = ref<string[]>([]);
  const recents = ref<RecentToolEntry[]>([]);
  const commandPaletteOpen = ref<boolean>(false);
  const initialized = ref<boolean>(false);

  const effectiveTheme = computed<'light' | 'dark'>(() => {
    if (themeMode.value === 'system') {
      return systemPrefersDark.value ? 'dark' : 'light';
    }
    return themeMode.value;
  });

  function persistPreferences(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const payload: StoredPreferencesV1 = {
      schemaVersion: 1,
      themeMode: themeMode.value,
      locale: locale.value,
      favorites: favorites.value,
      recents: recents.value,
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Storage quota or private browsing restriction; fail gracefully
    }
  }

  function syncDomThemeAndLocale(): void {
    applyBrandTokensToDocument(brandConfig.value, effectiveTheme.value);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale.value;
    }
  }

  async function initialize(brandUrl: string = '/config/brand.json'): Promise<void> {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      systemPrefersDark.value = mq.matches;
      mq.addEventListener?.('change', (ev) => {
        systemPrefersDark.value = ev.matches;
        syncDomThemeAndLocale();
      });
    }

    const stored = readStoredPreferences();
    const loadedBrand = await loadRuntimeBrandConfig(brandUrl);
    brandConfig.value = loadedBrand.config;
    brandWarnings.value = loadedBrand.warnings;

    themeMode.value = stored?.themeMode ?? loadedBrand.config.theme.defaultMode;
    const candidateLocale = stored?.locale ?? loadedBrand.config.locale.default;
    locale.value = loadedBrand.config.locale.supported.includes(candidateLocale)
      ? candidateLocale
      : loadedBrand.config.locale.default;

    favorites.value = stored?.favorites ?? [];
    recents.value = stored?.recents ?? [];
    initialized.value = true;
    syncDomThemeAndLocale();
  }

  function setBrandConfigDirect(config: BrandConfig): void {
    brandConfig.value = config;
    syncDomThemeAndLocale();
  }

  function setThemeMode(mode: ThemeMode): void {
    themeMode.value = mode;
    syncDomThemeAndLocale();
    persistPreferences();
  }

  function setLocale(next: SupportedLocale): void {
    if (!brandConfig.value.locale.supported.includes(next)) return;
    locale.value = next;
    syncDomThemeAndLocale();
    persistPreferences();
  }

  function toggleFavorite(toolId: string): void {
    if (!/^[A-Z0-9-]{3,16}$/.test(toolId)) return;
    const idx = favorites.value.indexOf(toolId);
    if (idx >= 0) {
      favorites.value.splice(idx, 1);
    } else {
      favorites.value.push(toolId);
    }
    persistPreferences();
  }

  function isFavorite(toolId: string): boolean {
    return favorites.value.includes(toolId);
  }

  function recordRecentTool(toolId: string): void {
    if (!/^[A-Z0-9-]{3,16}$/.test(toolId)) return;
    const nowIso = new Date().toISOString();
    const filtered = recents.value.filter((entry) => entry.id !== toolId);
    recents.value = [{ id: toolId, usedAt: nowIso }, ...filtered].slice(0, MAX_RECENTS);
    persistPreferences();
  }

  function isToolEnabled(toolId: string, toolPhase: 1 | 2 | 3): boolean {
    if (toolPhase > brandConfig.value.features.maxEnabledPhase) return false;
    if (NETWORK_TOOL_IDS.has(toolId) && !brandConfig.value.features.networkTools) return false;
    const override = brandConfig.value.features.overrides[toolId];
    if (override === false) return false;
    return true;
  }

  return {
    brandConfig,
    brandWarnings,
    themeMode,
    effectiveTheme,
    locale,
    favorites,
    recents,
    commandPaletteOpen,
    initialized,
    initialize,
    setBrandConfigDirect,
    setThemeMode,
    setLocale,
    toggleFavorite,
    isFavorite,
    recordRecentTool,
    isToolEnabled,
  };
});
