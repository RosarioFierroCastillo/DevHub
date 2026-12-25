<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import type { SupportedLocale, ToolCategory } from '@/core/contracts';
import type { ThemeMode } from '@/config/brandSchema';
import { CATEGORY_ORDER } from '@/i18n/messages';
import { useI18n } from '@/i18n/useI18n';
import { useAppStore } from '@/stores/appStore';
import { applyUpdate, offlineState } from '@/pwa/client';
import AdSlot from '@/components/ads/AdSlot.vue';
import FileIcon from '@/components/catalog/FileIcon.vue';
import { CATEGORY_ICONS } from '@/components/catalog/icons';
import { FILE_ART } from '@/components/catalog/fileIcons';
import { findToolBySlug } from '@/tools/registry';
import CommandPaletteModal from '@/components/layout/CommandPaletteModal.vue';
import {
  Menu,
  X,
  Search,
  Sun,
  Moon,
  Monitor,
  Globe,
  LayoutGrid,
} from '@lucide/vue';

const store = useAppStore();
const route = useRoute();
const router = useRouter();
const { t } = useI18n();

const INFO_LINKS = [['/nosotros', 'nav.about'], ['/preguntas-frecuentes', 'nav.faq'], ['/contacto', 'nav.contact']] as const;

const mobileSidebarOpen = ref(false);
const logoFailed = ref(false);

/** The home page has its own category menu, so the side menu only appears elsewhere */
const isHome = computed(() => route.path === '/');

/** Tools that show a PDF use the whole width of large screens, so that it is seen larger */
const toolId = computed(() => (typeof route.params.slug === 'string' ? findToolBySlug(route.params.slug)?.manifest.id : undefined));
const width = computed(() => {
  const id = toolId.value;
  return id && FILE_ART[id]?.files.some((f) => f === 'pdf' || f === 'code') ? 'max-w-[110rem]' : 'max-w-7xl';
});

function handleGlobalKeyDown(e: KeyboardEvent): void {
  if (e.key === 'Escape') mobileSidebarOpen.value = false;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    store.commandPaletteOpen = !store.commandPaletteOpen;
  }
}

const wideQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(min-width: 1024px)') : null;
const wide = ref(wideQuery?.matches ?? false);
const onWide = (e: MediaQueryListEvent) => (wide.value = e.matches);

onMounted(() => {
  wideQuery?.addEventListener('change', onWide);
  window.addEventListener('keydown', handleGlobalKeyDown);
});

onBeforeUnmount(() => {
  wideQuery?.removeEventListener('change', onWide);
  window.removeEventListener('keydown', handleGlobalKeyDown);
});

function cycleTheme(): void {
  const order: ThemeMode[] = ['light', 'dark', 'system'];
  const idx = order.indexOf(store.themeMode);
  const next = order[(idx + 1) % order.length] ?? 'system';
  store.setThemeMode(next);
}

function onLocaleChange(event: Event): void {
  const value = (event.target as HTMLSelectElement).value as SupportedLocale;
  store.setLocale(value);
}

function navigateCategory(cat: ToolCategory | 'all'): void {
  mobileSidebarOpen.value = false;
  if (cat === 'all') {
    router.push({ path: '/' });
  } else {
    router.push({ path: '/', query: { cat } });
  }
}
</script>

<template>
  <div class="min-h-screen flex flex-col bg-background text-text">
    <!-- Top Header -->
    <header class="sticky top-0 z-30 bg-surface border-b border-border">
      <div :class="width" class="mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <button
            v-if="!isHome"
            type="button"
            class="lg:hidden p-2.5 rounded-brand border border-border text-muted hover:text-text"
            :aria-label="t('nav.toggleSidebar')"
            :aria-expanded="mobileSidebarOpen"
            @click="mobileSidebarOpen = !mobileSidebarOpen"
          >
            <X v-if="mobileSidebarOpen" class="w-5 h-5" aria-hidden="true" />
            <Menu v-else class="w-5 h-5" aria-hidden="true" />
          </button>

          <RouterLink
            to="/"
            class="flex items-center gap-2.5 min-w-0 group"
            data-testid="brand-home-link"
          >
            <img
              v-if="!logoFailed && store.brandConfig.brand.logoUrl"
              :src="store.brandConfig.brand.logoUrl"
              :alt="store.brandConfig.brand.name"
              class="w-8 h-8 rounded-brand shrink-0 object-contain"
              @error="logoFailed = true"
            />
            <div class="min-w-0">
              <span
                data-testid="brand-name"
                class="block font-bold text-base leading-tight text-text group-hover:text-primary transition-colors truncate"
              >
                {{ store.brandConfig.brand.name }}
              </span>
              <span
                data-testid="brand-tagline"
                class="hidden sm:block text-xs text-muted truncate max-w-xs"
              >
                {{ store.brandConfig.brand.tagline }}
              </span>
            </div>
          </RouterLink>
        </div>

        <!-- Quick Search Trigger + Controls -->
        <div class="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            data-testid="btn-open-command-palette"
            class="inline-flex items-center gap-2 px-3 py-1.5 text-xs sm:text-sm text-muted bg-background border border-border rounded-brand hover:border-primary transition-colors"
            :aria-label="t('nav.openSearch')"
            @click="store.commandPaletteOpen = true"
          >
            <Search class="w-4 h-4 shrink-0" aria-hidden="true" />
            <span v-if="!isHome" class="hidden md:inline">{{ t('nav.searchPlaceholder') }}</span>
            <kbd
              class="hidden sm:inline-block px-1.5 py-0.5 text-[11px] font-mono border border-border rounded-brand bg-surface"
            >
              Ctrl+K
            </kbd>
          </button>

          <!-- Locale selector -->
          <div
            v-if="store.brandConfig.locale.supported.length > 1"
            class="relative inline-flex items-center"
          >
            <Globe
              class="hidden sm:block w-4 h-4 text-muted absolute left-2.5 pointer-events-none"
              aria-hidden="true"
            />
            <select
              :value="store.locale"
              :aria-label="t('nav.locale.label')"
              data-testid="locale-selector"
              class="pl-2 sm:pl-8 pr-1 sm:pr-3 py-1.5 text-xs font-medium bg-surface border border-border rounded-brand text-text hover:border-primary cursor-pointer"
              @change="onLocaleChange"
            >
              <option
                v-for="loc in store.brandConfig.locale.supported"
                :key="loc"
                :value="loc"
              >
                {{ loc === 'es-MX' ? 'ES-MX' : 'EN' }}
              </option>
            </select>
          </div>

          <!-- Theme toggle -->
          <button
            type="button"
            data-testid="theme-toggle-btn"
            class="p-2 rounded-brand border border-border bg-surface text-text hover:border-primary transition-colors"
            :title="t(`nav.theme.${store.themeMode}`)"
            :aria-label="t(`nav.theme.${store.themeMode}`)"
            @click="cycleTheme"
          >
            <Sun v-if="store.themeMode === 'light'" class="w-4 h-4" aria-hidden="true" />
            <Moon v-else-if="store.themeMode === 'dark'" class="w-4 h-4" aria-hidden="true" />
            <Monitor v-else class="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>

    <div
      v-if="offlineState.updateReady"
      role="status"
      data-testid="update-banner"
      class="border-b border-border bg-surface"
    >
      <div class="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>{{ t('pwa.updateReady') }}</span>
        <button type="button" class="btn-primary text-xs" @click="applyUpdate">{{ t('pwa.update') }}</button>
      </div>
    </div>

    <!-- Body with collapsible category sidebar -->
    <div :class="width" class="flex-1 w-full mx-auto px-4 sm:px-6 py-6 flex gap-6">
      <!-- Touching outside the menu closes it -->
      <div v-if="!isHome && mobileSidebarOpen" class="veil fixed inset-0 top-16 z-10 lg:hidden" aria-hidden="true" @click="mobileSidebarOpen = false" />
      <aside
        v-if="!isHome"
        :class="
          mobileSidebarOpen
            ? 'fixed top-16 bottom-0 left-0 z-20 w-72 max-w-[85vw] bg-surface border-r border-border p-4 overflow-y-auto lg:static lg:block lg:w-60 lg:bg-transparent lg:border-none lg:p-0'
            : 'hidden lg:block lg:w-60 shrink-0'
        "
        :aria-label="t('nav.categories')"
      >
        <nav class="space-y-1">
          <button
            type="button"
            data-testid="sidebar-cat-all"
            class="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-brand transition-colors text-left text-text hover:bg-surface"
            @click="navigateCategory('all')"
          >
            <LayoutGrid class="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{{ t('nav.allTools') }}</span>
          </button>

          <div class="pt-3 pb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">
            {{ t('nav.categories') }}
          </div>

          <button
            v-for="cat in CATEGORY_ORDER"
            :key="cat"
            type="button"
            :data-testid="`sidebar-cat-${cat}`"
            class="w-full flex items-center gap-2.5 px-2 py-1.5 text-sm rounded-brand transition-colors text-left text-text hover:bg-surface"
            :style="{ '--cat': `var(--cat-${cat})` }"
            @click="navigateCategory(cat)"
          >
            <span v-if="cat === 'pdf'" class="grid place-items-center w-7 h-7 shrink-0"><FileIcon kind="pdf" class="h-7 w-auto" /></span>
            <span v-else class="category-dot">
              <component :is="CATEGORY_ICONS[cat]" class="w-4 h-4" aria-hidden="true" />
            </span>
            <span class="truncate">{{ t(`cat.${cat}`) }}</span>
          </button>
        </nav>
        <!-- The menu becomes a drawer on small screens; ads only go beside the page -->
        <AdSlot v-if="toolId && wide" :key="route.path" place="sidebar" :tool-id="toolId" :variant="1" class="mt-8" />
      </aside>

      <!-- Main View Area -->
      <main class="flex-1 min-w-0">
        <slot />
      </main>
    </div>

    <!-- Footer driven solely by brandConfig -->
    <footer class="border-t border-border bg-surface mt-auto">
      <div
        class="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted"
      >
        <div class="flex items-center gap-2">
          <span class="font-semibold text-text">{{ store.brandConfig.brand.shortName }}</span>
          <span>·</span>
          <span>{{ t('exec.localHint') }}</span>
        </div>

        <nav class="flex flex-wrap items-center justify-center gap-x-4">
          <RouterLink v-for="[path, key] in INFO_LINKS" :key="path" :to="path" class="inline-block py-2 hover:text-primary transition-colors">
            {{ t(key) }}
          </RouterLink>
          <RouterLink
            v-if="store.brandConfig.brand.privacyUrl?.startsWith('/')"
            :to="store.brandConfig.brand.privacyUrl"
            class="inline-block py-2 hover:text-primary transition-colors"
          >
            {{ t('nav.privacy') }}
          </RouterLink>
          <a
            v-else-if="store.brandConfig.brand.privacyUrl"
            :href="store.brandConfig.brand.privacyUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-block py-2 hover:text-primary transition-colors"
          >
            {{ t('nav.privacy') }}
          </a>

          <RouterLink
            v-if="store.brandConfig.brand.termsUrl?.startsWith('/')"
            :to="store.brandConfig.brand.termsUrl"
            class="inline-block py-2 hover:text-primary transition-colors"
          >
            {{ t('nav.terms') }}
          </RouterLink>
          <a
            v-else-if="store.brandConfig.brand.termsUrl"
            :href="store.brandConfig.brand.termsUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-block py-2 hover:text-primary transition-colors"
          >
            {{ t('nav.terms') }}
          </a>
        </nav>
      </div>
    </footer>

    <CommandPaletteModal />
  </div>
</template>

<style scoped>
.veil {
  background: rgb(0 0 0 / 0.45);
}
.category-dot {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 1.75rem;
  height: 1.75rem;
  color: white;
  background-color: var(--cat);
  border-radius: calc(var(--radius-base) * 0.75);
}
</style>
