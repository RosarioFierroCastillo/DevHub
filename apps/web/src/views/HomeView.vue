<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue';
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
import { setHead } from '@/core/seo/head';
import { useMedia } from '@/core/ui/useMedia';
import AdSlot from '@/components/ads/AdSlot.vue';
import ToolCard from '@/components/catalog/ToolCard.vue';
import FileIcon from '@/components/catalog/FileIcon.vue';
import { CATEGORY_ICONS } from '@/components/catalog/icons';
import { Search, Star, Clock, Eye, ShieldCheck, Zap } from '@lucide/vue';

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

const isFiltered = computed(() => searchQuery.value.trim() !== '' || selectedCategory.value !== 'all');

/** Catalog split by category, in menu order, without empty groups */
const groups = computed(() =>
  CATEGORY_ORDER.map((id) => ({
    id,
    tools: filteredTools.value.filter((tool) => tool.manifest.category === id),
  })).filter((group) => group.tools.length > 0)
);

/** The menu keeps its counts while searching or filtering, so it never jumps around */
const menu = computed(() =>
  CATEGORY_ORDER.map((id) => ({
    id,
    count: getAllRegisteredTools().filter(
      ({ manifest }) => manifest.category === id && store.isToolEnabled(manifest.id, manifest.phase)
    ).length,
  })).filter((entry) => entry.count > 0)
);

const count = (key: string, n: number) => t(n === 1 ? `${key}One` : key, { count: n });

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

watchEffect(() => {
  const { name, tagline, siteUrl } = store.brandConfig.brand;
  setHead({ title: `${name} — ${tagline}`, description: `${t('home.heroTitle')}. ${t('home.heroText')}`, path: '/' }, siteUrl);
});

/** Ads go between categories, never at the start or next to the search */
const AD_AFTER = [1, 5];
/** Both sides appear only where four cards per row still fit */
const rightAd = useMedia('(min-width: 1280px)');
const leftAd = useMedia('(min-width: 1460px)');
const WHY = [['why1', ShieldCheck], ['why2', Zap], ['why3', Eye]] as const;
</script>

<template>
  <div class="home">
    <div class="home__main space-y-10">
      <section class="space-y-6 pt-2 sm:pt-6">
        <div class="max-w-3xl space-y-3">
          <h1 class="text-3xl sm:text-4xl font-extrabold tracking-tight text-text text-balance">
            {{ t('home.heroTitle') }}
          </h1>
          <p class="text-base text-muted text-pretty">{{ t('home.heroText') }}</p>
        </div>

        <div class="relative max-w-3xl">
          <Search
            class="w-5 h-5 text-muted absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            v-model="searchQuery"
            type="search"
            data-testid="catalog-search-input"
            :placeholder="t('nav.searchPlaceholder')"
            :aria-label="t('nav.openSearch')"
            class="input-control pl-12 py-3.5 text-base"
          />
        </div>

        <nav
          class="grid grid-cols-3 lg:grid-cols-9 gap-2 sm:gap-3"
          :aria-label="t('nav.categories')"
        >
          <button
            v-for="entry in menu"
            :key="entry.id"
            type="button"
            class="category-tile"
            :style="{ '--cat': `var(--cat-${entry.id})` }"
            :aria-pressed="selectedCategory === entry.id"
            :data-testid="`category-tile-${entry.id}`"
            @click="selectCategory(selectedCategory === entry.id ? 'all' : entry.id)"
          >
            <FileIcon v-if="entry.id === 'pdf'" kind="pdf" class="category-tile__file" />
            <span v-else class="category-tile__icon">
              <component :is="CATEGORY_ICONS[entry.id]" class="w-5 h-5" aria-hidden="true" />
            </span>
            <span class="text-[0.8125rem] font-semibold leading-tight">{{ t(`cat.${entry.id}`) }}</span>
            <span class="category-tile__count">{{ count('home.categoryCount', entry.count) }}</span>
          </button>
        </nav>
      </section>

      <section
        v-if="!isFiltered && (favoriteTools.length > 0 || recentTools.length > 0)"
        class="grid grid-cols-1 md:grid-cols-2 gap-6"
      >
        <div v-if="favoriteTools.length > 0" class="space-y-3" data-testid="favorites-section">
          <h2 class="text-sm font-semibold text-text flex items-center gap-2">
            <Star class="w-4 h-4 text-warning fill-warning" aria-hidden="true" />
            <span>{{ t('nav.favorites') }}</span>
          </h2>
          <div class="flex flex-wrap gap-2">
            <RouterLink
              v-for="fav in favoriteTools"
              :key="fav.manifest.id"
              :to="`/herramientas/${fav.manifest.slug}`"
              class="tool-chip"
              :style="{ '--cat': `var(--cat-${fav.manifest.category})` }"
            >
              {{ t(fav.manifest.titleKey) }}
            </RouterLink>
          </div>
        </div>

        <div v-if="recentTools.length > 0" class="space-y-3" data-testid="recents-section">
          <h2 class="text-sm font-semibold text-text flex items-center gap-2">
            <Clock class="w-4 h-4 text-accent" aria-hidden="true" />
            <span>{{ t('nav.recents') }}</span>
          </h2>
          <div class="flex flex-wrap gap-2">
            <RouterLink
              v-for="rec in recentTools"
              :key="rec.tool.manifest.id"
              :to="`/herramientas/${rec.tool.manifest.slug}`"
              class="tool-chip"
              :style="{ '--cat': `var(--cat-${rec.tool.manifest.category})` }"
            >
              {{ t(rec.tool.manifest.titleKey) }}
            </RouterLink>
          </div>
        </div>
      </section>

      <div v-if="groups.length > 0" class="space-y-10" data-testid="catalog-grid">
        <div class="flex flex-wrap items-center justify-between gap-2 -mb-4 text-sm text-muted">
          <p role="status">{{ count('home.toolsCount', filteredTools.length) }}</p>
          <button v-if="isFiltered" type="button" class="btn-secondary text-xs" data-testid="btn-show-all" @click="clearFilters">
            {{ t('home.showAll') }}
          </button>
        </div>

        <template v-for="(group, i) in groups" :key="group.id">
          <section class="space-y-4" :aria-labelledby="`group-${group.id}`">
            <h2 :id="`group-${group.id}`" class="text-xl font-bold text-text">{{ t(`cat.${group.id}`) }}</h2>
            <div class="tool-grid">
              <ToolCard v-for="item in group.tools" :key="item.manifest.id" :manifest="item.manifest" />
            </div>
          </section>
          <AdSlot v-if="!isFiltered && AD_AFTER.includes(i)" place="home" :variant="AD_AFTER.indexOf(i) * 2" />
        </template>
      </div>

      <section v-else class="panel-card p-10 text-center space-y-3">
        <p class="text-sm text-muted">{{ t('home.searchEmpty') }}</p>
        <button type="button" class="btn-secondary text-xs" @click="clearFilters">
          {{ t('home.clearFilters') }}
        </button>
      </section>

      <section v-if="!isFiltered" class="space-y-5 border-t border-border pt-10" aria-labelledby="why">
        <h2 id="why" class="text-xl font-bold text-text">{{ t('home.why', { name: store.brandConfig.brand.name }) }}</h2>
        <div class="grid gap-6 md:grid-cols-3">
          <div v-for="[key, icon] in WHY" :key="key" class="space-y-1.5">
            <component :is="icon" class="w-6 h-6 text-primary" aria-hidden="true" />
            <h3 class="font-semibold text-text">{{ t(`home.${key}.title`) }}</h3>
            <p class="text-sm text-muted leading-relaxed">{{ t(`home.${key}.text`) }}</p>
          </div>
        </div>
        <div class="flex flex-wrap gap-3">
          <RouterLink to="/nosotros" class="btn-secondary">{{ t('nav.about') }}</RouterLink>
          <RouterLink to="/preguntas-frecuentes" class="btn-secondary">{{ t('nav.faq') }}</RouterLink>
        </div>
      </section>
    </div>

    <!-- They stay during a search: taking them away would move the results -->
    <AdSlot v-if="rightAd" place="sides" :variant="3" class="home__side home__side--right" />
    <AdSlot v-if="leftAd" place="sides" :variant="1" class="home__side home__side--left" />
  </div>
</template>

<style scoped>
.home {
  display: flex;
  justify-content: center;
  gap: 2rem;
}
.home__main {
  flex: 1;
  min-width: 0;
  max-width: 77rem;
}
.home__side {
  flex-shrink: 0;
  align-self: flex-start;
}
.home__side--left {
  order: -1;
}
/* Google allows a single ad to follow the page, and only while it is seen whole */
@media (min-height: 730px) {
  .home__side--right {
    position: sticky;
    top: 5.5rem;
  }
}

.tool-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr));
  gap: 1rem;
}

.category-tile {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
  min-width: 0;
  padding: 0.75rem;
  text-align: left;
  overflow-wrap: anywhere;
  color: var(--color-text);
  background-color: color-mix(in srgb, var(--cat) 13%, var(--color-surface));
  border-radius: calc(var(--radius-base) * 1.5);
  transition: background-color 180ms ease, color 180ms ease;
}

.category-tile__icon {
  display: grid;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  color: white;
  background-color: var(--cat);
  border-radius: var(--radius-base);
  transition: transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.category-tile__file {
  width: auto;
  height: 2.25rem;
  transition: transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.category-tile__count {
  margin-top: auto;
  font-size: 0.75rem;
  line-height: 1rem;
  color: var(--color-muted);
}

.category-tile:hover {
  background-color: color-mix(in srgb, var(--cat) 24%, var(--color-surface));
}

.category-tile:hover .category-tile__icon,
.category-tile:hover .category-tile__file {
  transform: rotate(-8deg) scale(1.06);
}

.category-tile[aria-pressed='true'] {
  color: white;
  background-color: var(--cat);
}

.category-tile[aria-pressed='true'] .category-tile__icon {
  color: var(--cat);
  background-color: white;
}

.category-tile[aria-pressed='true'] .category-tile__count {
  color: white;
}

@media (prefers-reduced-motion: reduce) {
  .category-tile,
  .category-tile__icon,
  .category-tile__file {
    transition: none;
  }
}
</style>
