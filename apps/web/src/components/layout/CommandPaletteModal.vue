<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { getAllRegisteredTools, filterCatalogTools } from '@/tools/registry';
import { useAppStore } from '@/stores/appStore';
import { useI18n } from '@/i18n/useI18n';
import ExecutionBadge from '@/components/tool/ExecutionBadge.vue';
import { Search, X } from '@lucide/vue';

const store = useAppStore();
const router = useRouter();
const { t, locale } = useI18n();

const query = ref('');
const selectedIndex = ref(0);
const searchInput = ref<HTMLInputElement | null>(null);

const results = computed(() =>
  filterCatalogTools({
    tools: getAllRegisteredTools(),
    query: query.value,
    category: 'all',
    locale: locale.value,
    isEnabled: store.isToolEnabled,
  })
);

watch(
  () => store.commandPaletteOpen,
  async (open) => {
    if (open) {
      query.value = '';
      selectedIndex.value = 0;
      await nextTick();
      searchInput.value?.focus();
    }
  }
);

watch(query, () => {
  selectedIndex.value = 0;
});

function closeModal(): void {
  store.commandPaletteOpen = false;
}

function selectTool(slug: string): void {
  closeModal();
  router.push(`/herramientas/${slug}`);
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    e.preventDefault();
    closeModal();
    return;
  }
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (results.value.length > 0) {
      selectedIndex.value = (selectedIndex.value + 1) % results.value.length;
    }
    return;
  }
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (results.value.length > 0) {
      selectedIndex.value =
        (selectedIndex.value - 1 + results.value.length) % results.value.length;
    }
    return;
  }
  if (e.key === 'Enter') {
    const chosen = results.value[selectedIndex.value];
    if (chosen) {
      e.preventDefault();
      selectTool(chosen.manifest.slug);
    }
  }
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="store.commandPaletteOpen"
      class="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-text/40 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      :aria-label="t('cmdPalette.title')"
      data-testid="command-palette-dialog"
      @click.self="closeModal"
      @keydown="onKeyDown"
    >
      <div class="panel-card w-full max-w-2xl shadow-xl overflow-hidden">
        <div class="flex items-center gap-3 px-4 py-3 border-b border-border">
          <Search class="w-5 h-5 text-muted shrink-0" aria-hidden="true" />
          <input
            ref="searchInput"
            v-model="query"
            type="search"
            :placeholder="t('cmdPalette.placeholder')"
            :aria-label="t('cmdPalette.title')"
            data-testid="command-palette-input"
            class="w-full bg-transparent text-text text-sm focus:outline-none"
          />
          <button
            type="button"
            class="p-1 text-muted hover:text-text rounded-brand"
            :aria-label="t('cmdPalette.close')"
            @click="closeModal"
          >
            <X class="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <ul
          v-if="results.length > 0"
          role="listbox"
          class="max-h-96 overflow-y-auto divide-y divide-border"
        >
          <li
            v-for="(item, index) in results"
            :key="item.manifest.id"
            role="option"
            :aria-selected="index === selectedIndex"
          >
            <button
              type="button"
              class="w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors"
              :class="index === selectedIndex ? 'bg-primary/10' : 'hover:bg-background'"
              @mouseenter="selectedIndex = index"
              @click="selectTool(item.manifest.slug)"
            >
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class="font-mono text-xs text-muted">{{ item.manifest.id }}</span>
                  <span class="font-semibold text-sm text-text truncate">
                    {{ t(item.manifest.titleKey) }}
                  </span>
                </div>
                <p class="text-xs text-muted truncate mt-0.5">
                  {{ t(item.manifest.descriptionKey) }}
                </p>
              </div>
              <ExecutionBadge :mode="item.manifest.execution" class="shrink-0" />
            </button>
          </li>
        </ul>

        <div v-else class="p-8 text-center text-sm text-muted">
          {{ t('cmdPalette.noResults') }}
        </div>
      </div>
    </div>
  </Teleport>
</template>
