<script setup lang="ts">
import { watch } from 'vue';
import { AudioLines, Download, X } from '@lucide/vue';
import { formatBytes } from '@/core/limits';
import { formatTime, type AudioResult } from '@/core/media/audioEngine';
import { downloadBlob } from '@/core/security';
import { useI18n } from '@/i18n/useI18n';
import { useObjectUrl } from './useObjectUrl';

const props = defineProps<{
  action: string;
  disabled?: boolean;
  running: boolean;
  progress: number;
  result: (AudioResult & { name: string }) | null;
  testId: string;
}>();
defineEmits<{ run: []; cancel: [] }>();
const { t, locale } = useI18n();
const tr = (es: string, en: string) => (locale.value === 'en' ? en : es);
const { url, set } = useObjectUrl();
watch(() => props.result, (r) => set(r?.blob ?? null), { immediate: true });
</script>

<template>
  <div class="space-y-4">
    <button type="button" class="btn-primary w-full" :disabled="disabled || running" :data-testid="`${testId}-run`" @click="$emit('run')">
      <AudioLines class="w-4 h-4" aria-hidden="true" />
      <span>{{ action }}</span>
    </button>
    <div v-if="running" class="space-y-2">
      <div class="flex items-center justify-between text-xs text-muted">
        <span role="status">{{ tr('Procesando…', 'Working…') }}</span>
        <span class="tabular-nums">{{ Math.floor(progress * 100) }}%</span>
      </div>
      <progress class="bar" :value="progress" max="1" :aria-label="tr('Avance', 'Progress')" />
      <button type="button" class="btn-secondary text-xs w-full" :data-testid="`${testId}-cancel`" @click="$emit('cancel')">
        <X class="w-4 h-4" aria-hidden="true" />
        <span>{{ tr('Cancelar', 'Cancel') }}</span>
      </button>
    </div>
    <div v-if="result" class="rounded-brand border border-success/50 bg-success/10 p-4 space-y-3" :data-testid="`${testId}-result`">
      <div role="status">
        <p class="text-sm font-semibold text-text">{{ tr('Audio listo', 'Audio ready') }}</p>
        <p class="text-xs text-muted break-all">{{ result.name }} · {{ formatTime(result.duration) }} · {{ formatBytes(result.blob.size) }}</p>
      </div>
      <audio v-if="url" :src="url" controls class="w-full" :aria-label="result.name" />
      <button type="button" class="btn-primary w-full" :data-testid="`${testId}-download`" @click="downloadBlob(result.blob, result.name, result.blob.type)">
        <Download class="w-4 h-4" aria-hidden="true" />
        <span>{{ t('tool.download') }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.bar {
  width: 100%;
  height: 0.5rem;
  accent-color: var(--color-primary);
}
</style>
