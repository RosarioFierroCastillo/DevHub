<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import type { ToolCategory } from '@/core/contracts';
import { CATEGORY_ORDER } from '@/i18n/messages';
import { useI18n } from '@/i18n/useI18n';
import { useAppStore } from '@/stores/appStore';
import {
  filterCatalogTools,
  findToolById,
  getAllRegisteredTools,
} from '@/tools/registry';
import ExecutionBadge from '@/components/tool/ExecutionBadge.vue';
import { Search, Star, Clock, ArrowRight } from '@lucide/vue';

const route = useRoute();
const router = useRouter();
const store = useAppStore();
const { t, locale } = useI18n();

const searchQuery = ref('');

const selectedCategory = computed<ToolCategory | 'all'>(() => {
  const cat = route.query.cat;
  if (typeof cat === 'string' && CATEGORY_ORDER.includes(cat as ToolCategory)) {
    return cat as ToolCategory;
  }
  return 'all';
});

function selectCategory(cat: ToolCategory | 'all'): void {
  if (cat === 'all') {
    router.replace({ path: '/' });
  } else {
    router.replace({ path: '/', query: { cat } });
  }
}

function clearFilters(): void {
  searchQuery.value = '';
  selectCategory('all');
}

const filteredTools = computed(() =>
  filterCatalogTools({
    tools: getAllRegisteredTools(),
    query: searchQuery.value,
    category: selectedCategory.value,
    locale: locale.value,
    isEnabled: store.isToolEnabled,
  })
);

const favoriteTools = computed(() =>
  store.favorites
    .map((id) => findToolById(id))
    .filter((item): item is NonNullable<typeof item> =>
      Boolean(item && store.isToolEnabled(item.manifest.id, item.manifest.phase))
    )
);

const recentTools = computed(() =>
  store.recents
    .map((entry) => {
      const tool = findToolById(entry.id);
      return tool && store.isToolEnabled(tool.manifest.id, tool.manifest.phase)
        ? { tool, usedAt: entry.usedAt }
        : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
);

watch(
  () => [store.brandConfig.brand.name, store.brandConfig.brand.tagline],
  ([name, tagline]) => {
    if (typeof document !== 'undefined') {
      document.title = `${name} — ${tagline}`;
    }
  },
  { immediate: true }
);
</script>

<template>
  <div class="space-y-8">
    <!-- Hero & Search -->
    <section class="panel-card p-6 space-y-4">
      <div class="space-y-2">
        <span
          class="inline-block text-xs font-semibold px-2.5 py-1 rounded-brand bg-primary/10 text-primary border border-primary/30"
        >
          {{ t('home.heroBadge') }}
        </span>
        <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-text">
          {{ t('home.heroTitle') }}
        </h1>
        <p class="text-sm text-muted">
          {{ t('home.toolsCount', { count: filteredTools.length }) }}
        </p>
      </div>

      <!-- Inline Search Input -->
      <div class="relative">
        <Search
          class="w-5 h-5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          v-model="searchQuery"
          type="search"
          data-testid="catalog-search-input"
          :placeholder="t('nav.searchPlaceholder')"
          :aria-label="t('nav.openSearch')"
          class="input-control pl-11 py-2.5 text-sm"
        />
      </div>

      <!-- Mobile/Quick Category Pills -->
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          class="px-3 py-1.5 text-xs font-medium rounded-brand border transition-colors"
          :class="
            selectedCategory === 'all'
              ? 'bg-primary text-background border-primary'
              : 'bg-background text-text border-border hover:border-primary'
          "
          @click="selectCategory('all')"
        >
          {{ t('nav.allTools') }}
        </button>

        <button
          v-for="cat in CATEGORY_ORDER"
          :key="cat"
          type="button"
          class="px-3 py-1.5 text-xs font-medium rounded-brand border transition-colors"
          :class="
            selectedCategory === cat
              ? 'bg-primary text-background border-primary'
              : 'bg-background text-text border-border hover:border-primary'
          "
          @click="selectCategory(cat)"
        >
          {{ t(`cat.${cat}`) }}
        </button>
      </div>
    </section>

    <!-- Favorites & Recents row (shown when no active filter query) -->
    <section
      v-if="!searchQuery.trim() && selectedCategory === 'all' && (favoriteTools.length > 0 || recentTools.length > 0)"
      class="grid grid-cols-1 md:grid-cols-2 gap-4"
    >
      <!-- Favorites -->
      <div class="panel-card p-4 space-y-3" data-testid="favorites-section">
        <h2 class="text-xs font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
          <Star class="w-3.5 h-3.5 text-warning fill-warning" aria-hidden="true" />
          <span>{{ t('nav.favorites') }}</span>
        </h2>
        <div v-if="favoriteTools.length > 0" class="flex flex-wrap gap-2">
          <RouterLink
            v-for="fav in favoriteTools"
            :key="fav.manifest.id"
            :to="`/herramientas/${fav.manifest.slug}`"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-brand border border-border bg-background hover:border-primary text-text transition-colors"
          >
            <span class="font-mono text-muted">{{ fav.manifest.id }}</span>
            <span>{{ t(fav.manifest.titleKey) }}</span>
          </RouterLink>
        </div>
        <p v-else class="text-xs text-muted">{{ t('home.favoritesEmpty') }}</p>
      </div>

      <!-- Recents -->
      <div class="panel-card p-4 space-y-3" data-testid="recents-section">
        <h2 class="text-xs font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
          <Clock class="w-3.5 h-3.5 text-accent" aria-hidden="true" />
          <span>{{ t('nav.recents') }}</span>
        </h2>
        <div v-if="recentTools.length > 0" class="flex flex-wrap gap-2">
          <RouterLink
            v-for="rec in recentTools"
            :key="rec.tool.manifest.id"
            :to="`/herramientas/${rec.tool.manifest.slug}`"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-brand border border-border bg-background hover:border-primary text-text transition-colors"
          >
            <span class="font-mono text-muted">{{ rec.tool.manifest.id }}</span>
            <span>{{ t(rec.tool.manifest.titleKey) }}</span>
          </RouterLink>
        </div>
        <p v-else class="text-xs text-muted">{{ t('home.recentsEmpty') }}</p>
      </div>
    </section>

    <!-- Tool Cards Grid -->
    <section v-if="filteredTools.length > 0">
      <div
        class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4"
        data-testid="catalog-grid"
      >
        <div
          v-for="item in filteredTools"
          :key="item.manifest.id"
          :data-testid="`tool-card-${item.manifest.id}`"
          class="panel-card p-5 flex flex-col justify-between gap-4 hover:border-primary transition-colors group"
        >
          <div class="space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span
                  class="font-mono text-xs px-2 py-0.5 rounded-brand border border-border bg-background text-muted"
                >
                  {{ item.manifest.id }}
                </span>
                <ExecutionBadge :mode="item.manifest.execution" />
              </div>

              <button
                type="button"
                class="p-1.5 rounded-brand hover:bg-background transition-colors"
                :aria-pressed="store.isFavorite(item.manifest.id)"
                :aria-label="
                  store.isFavorite(item.manifest.id)
                    ? t('home.favoriteRemove')
                    : t('home.favoriteAdd')
                "
                :data-testid="`fav-btn-${item.manifest.id}`"
                @click="store.toggleFavorite(item.manifest.id)"
              >
                <Star
                  class="w-4 h-4"
                  :class="
                    store.isFavorite(item.manifest.id)
                      ? 'fill-warning text-warning'
                      : 'text-muted'
                  "
                  aria-hidden="true"
                />
              </button>
            </div>

            <RouterLink
              :to="`/herramientas/${item.manifest.slug}`"
              class="block space-y-1 focus:outline-none"
            >
              <h3 class="text-base font-bold text-text group-hover:text-primary transition-colors">
                {{ t(item.manifest.titleKey) }}
              </h3>
              <p class="text-xs sm:text-sm text-muted line-clamp-2">
                {{ t(item.manifest.descriptionKey) }}
              </p>
            </RouterLink>
          </div>

          <div class="flex items-center justify-between pt-2 border-t border-border/60 text-xs">
            <span class="text-muted">{{ t(`cat.${item.manifest.category}`) }}</span>
            <RouterLink
              :to="`/herramientas/${item.manifest.slug}`"
              :data-testid="`open-tool-${item.manifest.id}`"
              class="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              <span>{{ t('home.openTool') }}</span>
              <ArrowRight class="w-3.5 h-3.5" aria-hidden="true" />
            </RouterLink>
          </div>
        </div>
      </div>
    </section>

    <!-- Empty search state -->
    <section v-else class="panel-card p-10 text-center space-y-3">
      <p class="text-sm text-muted">{{ t('home.searchEmpty') }}</p>
      <button type="button" class="btn-secondary text-xs" @click="clearFilters">
        {{ t('home.clearFilters') }}
      </button>
    </section>
  </div>
</template>
