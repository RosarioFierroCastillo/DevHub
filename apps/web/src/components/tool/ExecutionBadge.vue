<script setup lang="ts">
import { computed } from 'vue';
import type { ExecutionMode } from '@/core/contracts';
import { useI18n } from '@/i18n/useI18n';
import { ShieldCheck, Server, Layers } from '@lucide/vue';

const props = defineProps<{
  mode: ExecutionMode;
}>();

const { t } = useI18n();

const label = computed(() => {
  if (props.mode === 'local') return t('exec.local');
  if (props.mode === 'server') return t('exec.server');
  return t('exec.hybrid');
});

const hint = computed(() => t(props.mode === 'local' ? 'exec.localHint' : 'exec.serverHint'));
</script>

<template>
  <span
    :title="hint"
    data-testid="execution-badge"
    class="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold border rounded-brand"
    :class="
      mode === 'local'
        ? 'border-success/40 bg-success/10 text-success'
        : 'border-warning/40 bg-warning/10 text-warning'
    "
  >
    <ShieldCheck v-if="mode === 'local'" class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
    <Server v-else-if="mode === 'server'" class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
    <Layers v-else class="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
    <span>{{ label }}</span>
  </span>
</template>
