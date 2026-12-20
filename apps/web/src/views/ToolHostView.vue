<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue';
import type { Component } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { findToolBySlug } from '@/tools/registry';
import { useAppStore } from '@/stores/appStore';
import { useI18n } from '@/i18n/useI18n';

const route = useRoute();
const store = useAppStore();
const { t } = useI18n();

const loadedComponent = shallowRef<Component | null>(null);
const loading = shallowRef(false);

const activeTool = computed(() => {
  const slug = typeof route.params.slug === 'string' ? route.params.slug : '';
  const found = findToolBySlug(slug);
  if (!found) return null;
  if (!store.isToolEnabled(found.manifest.id, found.manifest.phase)) return null;
  return found;
});

watch(
  activeTool,
  async (tool) => {
    loadedComponent.value = null;
    if (!tool) {
      if (typeof document !== 'undefined') {
        document.title = `${t('notFound.title')} · ${store.brandConfig.brand.name}`;
      }
      return;
    }

    store.recordRecentTool(tool.manifest.id);
    if (typeof document !== 'undefined') {
      document.title = `${t(tool.manifest.titleKey)} · ${store.brandConfig.brand.name}`;
    }

    loading.value = true;
    try {
      const mod = await tool.loadComponent();
      loadedComponent.value = mod.default;
    } finally {
      loading.value = false;
    }
  },
  { immediate: true }
);
</script>

<template>
  <div>
    <div v-if="loading" class="panel-card p-8 text-center text-sm text-muted">
      …
    </div>
    <component :is="loadedComponent" v-else-if="activeTool && loadedComponent" />
    <section v-else class="panel-card p-8 text-center space-y-4">
      <h1 class="text-xl font-bold text-text">{{ t('notFound.title') }}</h1>
      <p class="text-sm text-muted">{{ t('notFound.body') }}</p>
      <RouterLink to="/" class="btn-primary text-xs">
        {{ t('tool.backToCatalog') }}
      </RouterLink>
    </section>
  </div>
</template>
