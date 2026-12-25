<script setup lang="ts">
import { ref } from 'vue';
import { RouterLink } from 'vue-router';
import type { ToolManifest } from '@/core/contracts';
import { copyTextToClipboard, downloadBlob } from '@/core/security';
import { LIMITS } from '@/core/limits';
import { useI18n } from '@/i18n/useI18n';
import { useAppStore } from '@/stores/appStore';
import { FILE_ART } from '@/components/catalog/fileIcons';
import ToolIcon from '@/components/catalog/ToolIcon.vue';
import ExecutionBadge from '@/components/tool/ExecutionBadge.vue';
import {
  ArrowLeft,
  Star,
  Sparkles,
  Copy,
  Check,
  Download,
  Trash2,
  AlertTriangle,
  AlertCircle,
} from '@lucide/vue';

const props = withDefaults(
  defineProps<{
    manifest: ToolManifest;
    outputText?: string;
    downloadFileName?: string;
    downloadMimeType?: string;
    warnings?: string[];
    errorMessage?: string | null;
    hasLargeInput?: boolean;
    currentInputLength?: number;
    showSensitiveNotice?: boolean;
  }>(),
  {
    outputText: '',
    downloadFileName: 'output.txt',
    downloadMimeType: 'text/plain;charset=utf-8',
    warnings: () => [],
    errorMessage: null,
    hasLargeInput: false,
    currentInputLength: 0,
    showSensitiveNotice: false,
  }
);

const emit = defineEmits<{
  loadSample: [];
  clear: [];
}>();

const { t } = useI18n();
const store = useAppStore();
const copied = ref(false);
const copyError = ref(false);

function shouldConfirmDestructiveAction(): boolean {
  if (props.hasLargeInput || props.currentInputLength >= LIMITS.LARGE_INPUT_CONFIRM_CHARS) {
    return window.confirm(t('tool.confirmReplaceLarge'));
  }
  return true;
}

function handleLoadSample(): void {
  if (!shouldConfirmDestructiveAction()) return;
  emit('loadSample');
}

function handleClear(): void {
  if (!shouldConfirmDestructiveAction()) return;
  emit('clear');
}

async function handleCopy(): Promise<void> {
  if (!props.outputText) return;
  const ok = await copyTextToClipboard(props.outputText);
  if (ok) {
    copied.value = true;
    copyError.value = false;
    setTimeout(() => {
      copied.value = false;
    }, 2000);
  } else {
    copyError.value = true;
    setTimeout(() => {
      copyError.value = false;
    }, 2500);
  }
}

function handleDownload(): void {
  if (!props.outputText) return;
  downloadBlob(props.outputText, props.downloadFileName, props.downloadMimeType);
}
</script>

<template>
  <article class="space-y-6" :data-tool-id="manifest.id">
    <!-- Header -->
    <header class="panel-card p-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div class="space-y-1.5">
        <div class="flex flex-wrap items-center gap-2 text-xs text-muted">
          <RouterLink
            to="/"
            class="inline-flex items-center gap-1 py-1.5 hover:text-primary transition-colors font-medium"
          >
            <ArrowLeft class="w-3.5 h-3.5" aria-hidden="true" />
            <span>{{ t('tool.backToCatalog') }}</span>
          </RouterLink>
          <span aria-hidden="true">·</span>
          <span class="font-mono px-1.5 py-0.5 rounded-brand border border-border bg-background">
            {{ manifest.id }}
          </span>
          <ExecutionBadge :mode="manifest.execution" />
        </div>
        <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
          <ToolIcon v-if="manifest.id in FILE_ART" :manifest="manifest" class="text-muted" style="--art-size: 2.75rem" />
          <h1 class="text-xl sm:text-2xl font-bold tracking-tight text-text">
            {{ t(manifest.titleKey) }}
          </h1>
        </div>
        <p class="text-sm text-muted max-w-3xl">
          {{ t(manifest.descriptionKey) }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          class="btn-secondary text-xs"
          data-testid="btn-load-sample"
          @click="handleLoadSample"
        >
          <Sparkles class="w-4 h-4 text-primary" aria-hidden="true" />
          <span>{{ t('tool.loadSample') }}</span>
        </button>

        <button
          type="button"
          class="btn-secondary text-xs"
          data-testid="btn-clear"
          @click="handleClear"
        >
          <Trash2 class="w-4 h-4 text-muted" aria-hidden="true" />
          <span>{{ t('tool.clear') }}</span>
        </button>

        <button
          type="button"
          class="btn-secondary text-xs"
          :aria-pressed="store.isFavorite(manifest.id)"
          :aria-label="
            store.isFavorite(manifest.id) ? t('home.favoriteRemove') : t('home.favoriteAdd')
          "
          data-testid="btn-toggle-favorite"
          @click="store.toggleFavorite(manifest.id)"
        >
          <Star
            class="w-4 h-4"
            :class="store.isFavorite(manifest.id) ? 'fill-warning text-warning' : 'text-muted'"
            aria-hidden="true"
          />
        </button>
      </div>
    </header>

    <!-- Error alert (preserves input, announced via aria-live) -->
    <div
      v-if="errorMessage"
      role="alert"
      aria-live="assertive"
      data-testid="tool-error-alert"
      class="p-4 rounded-brand border border-danger/50 bg-danger/10 text-danger flex items-start gap-3 text-sm"
    >
      <AlertCircle class="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
      <div class="space-y-1">
        <p class="font-semibold">{{ t('tool.errorTitle') }}</p>
        <p class="text-text">{{ errorMessage }}</p>
      </div>
    </div>

    <!-- Warnings alert -->
    <div
      v-if="warnings.length > 0"
      role="status"
      aria-live="polite"
      data-testid="tool-warnings-box"
      class="p-4 rounded-brand border border-warning/50 bg-warning/10 text-text flex items-start gap-3 text-sm"
    >
      <AlertTriangle class="w-5 h-5 shrink-0 mt-0.5 text-warning" aria-hidden="true" />
      <div class="space-y-1">
        <p class="font-semibold">{{ t('tool.warningsTitle') }}</p>
        <ul class="list-disc pl-5 space-y-0.5 text-xs sm:text-sm">
          <li v-for="(warn, idx) in warnings" :key="idx">{{ warn }}</li>
        </ul>
      </div>
    </div>

    <!-- Options slot -->
    <section v-if="$slots.options" class="panel-card p-5 space-y-4">
      <h2 class="text-sm font-semibold uppercase tracking-wider text-muted">
        {{ t('tool.stepOptions') }}
      </h2>
      <slot name="options" />
    </section>

    <!-- Main workspace slot (Input & Output custom layout or default) -->
    <slot />

    <!-- Standard copy/download action bar when outputText is provided -->
    <footer
      v-if="outputText && !$slots['custom-actions']"
      class="panel-card p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
    >
      <p class="text-xs text-muted">
        {{ showSensitiveNotice ? t('tool.sensitiveNotice') : t('exec.localHint') }}
      </p>
      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          class="btn-secondary text-xs"
          data-testid="btn-copy-output"
          @click="handleCopy"
        >
          <Check v-if="copied" class="w-4 h-4 text-success" aria-hidden="true" />
          <Copy v-else class="w-4 h-4" aria-hidden="true" />
          <span>{{
            copied ? t('tool.copied') : copyError ? t('tool.copyFailed') : t('tool.copy')
          }}</span>
        </button>

        <button
          type="button"
          class="btn-primary text-xs"
          data-testid="btn-download-output"
          @click="handleDownload"
        >
          <Download class="w-4 h-4" aria-hidden="true" />
          <span>{{ t('tool.download') }}</span>
        </button>
      </div>
    </footer>
    <slot name="custom-actions" />
  </article>
</template>
