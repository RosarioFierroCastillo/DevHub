<script setup lang="ts">
import { RouterLink } from 'vue-router';
import { useI18n } from '@/i18n/useI18n';
import { useAppStore } from '@/stores/appStore';

defineProps<{
  kind: 'privacy' | 'terms';
}>();

const { t } = useI18n();
const store = useAppStore();
</script>

<template>
  <section class="panel-card p-6 sm:p-8 space-y-4 max-w-3xl">
    <h1 class="text-xl sm:text-2xl font-bold text-text">
      {{ kind === 'privacy' ? t('legal.privacyTitle') : t('legal.termsTitle') }}
    </h1>
    <p class="text-sm text-muted leading-relaxed">
      {{ kind === 'privacy' ? t('legal.privacyBody') : t('legal.termsBody') }}
    </p>
    <p
      v-if="kind === 'privacy' && store.brandConfig.features.networkTools"
      class="text-sm text-muted leading-relaxed"
    >
      {{ t('legal.privacyNetwork') }}
    </p>
    <div>
      <RouterLink to="/" class="btn-secondary text-xs">
        {{ t('tool.backToCatalog') }}
      </RouterLink>
    </div>
  </section>
</template>
