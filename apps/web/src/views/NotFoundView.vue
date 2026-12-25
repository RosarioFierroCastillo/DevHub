<script setup lang="ts">
import { RouterLink } from 'vue-router';
import { setHead } from '@/core/seo/head';
import { useI18n } from '@/i18n/useI18n';
import { useAppStore } from '@/stores/appStore';

const { t } = useI18n();
const store = useAppStore();
setHead({ title: `${t('notFound.title')} · ${store.brandConfig.brand.name}`, description: t('notFound.body'), path: '', index: false }, null);
</script>

<template>
  <section class="panel-card p-8 text-center space-y-4">
    <h1 class="text-xl font-bold text-text">{{ t('notFound.title') }}</h1>
    <p class="text-sm text-muted">{{ t('notFound.body') }}</p>
    <RouterLink to="/" class="btn-primary text-xs">
      {{ t('tool.backToCatalog') }}
    </RouterLink>
  </section>
</template>
