<script setup lang="ts">
import { computed, shallowRef, watch, watchEffect } from 'vue';
import type { Component } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { findToolBySlug } from '@/tools/registry';
import { useAppStore } from '@/stores/appStore';
import { setHead } from '@/core/seo/head';
import ToolGuide from '@/components/tool/ToolGuide.vue';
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
    if (!tool) return;

    store.recordRecentTool(tool.manifest.id);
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

watchEffect(() => {
  const { name, siteUrl } = store.brandConfig.brand;
  const m = activeTool.value?.manifest;
  setHead(
    m
      ? { title: `${t(m.titleKey)} · ${name}`, description: t(m.descriptionKey), path: `/herramientas/${m.slug}` }
      : { title: `${t('notFound.title')} · ${name}`, description: t('notFound.body'), path: '', index: false },
    siteUrl
  );
});
</script>

<template>
  <div>
    <div v-if="loading" class="panel-card p-8 text-center text-sm text-muted">
      …
    </div>
    <template v-else-if="activeTool && loadedComponent">
      <component :is="loadedComponent" />
      <ToolGuide :key="activeTool.manifest.id" :manifest="activeTool.manifest" />
    </template>
    <section v-else class="panel-card p-8 text-center space-y-4">
      <h1 class="text-xl font-bold text-text">{{ t('notFound.title') }}</h1>
      <p class="text-sm text-muted">{{ t('notFound.body') }}</p>
      <RouterLink to="/" class="btn-primary text-xs">
        {{ t('tool.backToCatalog') }}
      </RouterLink>
    </section>
  </div>
</template>
