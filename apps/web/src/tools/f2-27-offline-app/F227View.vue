<script setup lang="ts">
import { ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { ArrowLeft, Download, RefreshCw, Trash2 } from '@lucide/vue';
import ExecutionBadge from '@/components/tool/ExecutionBadge.vue';
import { useI18n } from '@/i18n/useI18n';
import { applyUpdate, checkForUpdate, clearOfflineCopy, installApp, offlineCopies, offlineState } from '@/pwa/client';

const { t } = useI18n();
const copies = ref<Array<{ version: string; files: number }>>([]);
const message = ref('');
const busy = ref(false);

watch(() => offlineState.status, async () => (copies.value = await offlineCopies()), { immediate: true });

async function check(): Promise<void> {
  busy.value = true;
  const found = await checkForUpdate();
  busy.value = false;
  message.value = found === 'failed' ? t('f227.checkFailed') : found ? t('pwa.updateReady') : t('f227.upToDate');
}

async function clear(): Promise<void> {
  if (!window.confirm(t('f227.confirmClear'))) return;
  await clearOfflineCopy();
  message.value = '';
  copies.value = await offlineCopies();
}
</script>

<template>
  <article class="space-y-6" data-tool-id="F2-27">
    <header class="panel-card p-5 space-y-1.5">
      <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
        <RouterLink to="/" class="inline-flex items-center gap-1 hover:text-primary transition-colors font-medium">
          <ArrowLeft class="w-3.5 h-3.5" aria-hidden="true" />
          <span>{{ t('tool.backToCatalog') }}</span>
        </RouterLink>
        <span aria-hidden="true">·</span>
        <span class="font-mono px-1.5 py-0.5 rounded-brand border border-border bg-background">F2-27</span>
        <ExecutionBadge mode="local" />
      </div>
      <h1 class="text-xl sm:text-2xl font-bold tracking-tight text-text">{{ t('f227.title') }}</h1>
      <p class="text-sm text-muted max-w-3xl">{{ t('f227.description') }}</p>
    </header>

    <section class="panel-card p-5 space-y-4">
      <h2 class="text-sm font-semibold uppercase tracking-wider text-muted">{{ t('f227.status') }}</h2>
      <p role="status" data-testid="f227-status" :data-status="offlineState.status" class="text-sm text-text">
        {{ t(`f227.status.${offlineState.status}`) }}
      </p>
      <ul v-if="copies.length" class="text-xs text-muted space-y-1" data-testid="f227-copies">
        <li v-for="c in copies" :key="c.version">{{ t('f227.copy', c) }}</li>
      </ul>
      <p class="text-xs text-muted">{{ t('f227.privacy') }}</p>
      <div v-if="offlineState.status === 'ready'" class="flex flex-wrap gap-2">
        <button v-if="offlineState.updateReady" type="button" class="btn-primary text-xs" data-testid="f227-update" @click="applyUpdate">
          <RefreshCw class="w-4 h-4" aria-hidden="true" />
          <span>{{ t('pwa.update') }}</span>
        </button>
        <button v-else type="button" class="btn-secondary text-xs" data-testid="f227-check" :disabled="busy" @click="check">
          <RefreshCw class="w-4 h-4" aria-hidden="true" />
          <span>{{ t('f227.check') }}</span>
        </button>
        <button type="button" class="btn-secondary text-xs" data-testid="f227-clear" @click="clear">
          <Trash2 class="w-4 h-4" aria-hidden="true" />
          <span>{{ t('f227.clear') }}</span>
        </button>
      </div>
      <p v-if="message" role="status" class="text-sm text-text" data-testid="f227-message">{{ message }}</p>
    </section>

    <section class="panel-card p-5 space-y-3">
      <h2 class="text-sm font-semibold uppercase tracking-wider text-muted">{{ t('f227.install') }}</h2>
      <p v-if="offlineState.installed" class="text-sm text-text">{{ t('f227.installed') }}</p>
      <template v-else>
        <button v-if="offlineState.canInstall" type="button" class="btn-primary text-xs" data-testid="f227-install" @click="installApp">
          <Download class="w-4 h-4" aria-hidden="true" />
          <span>{{ t('f227.install') }}</span>
        </button>
        <p class="text-xs text-muted">{{ t('f227.installHelp') }}</p>
      </template>
    </section>
  </article>
</template>
