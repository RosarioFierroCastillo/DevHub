<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from '@/i18n/useI18n';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import { f112Manifest } from './manifest';
import { calculateThroughput, type DurationUnit } from './engine';
import { F112_SAMPLE_INPUT } from './samples';

const { t } = useI18n();

const itemCountText = ref('1000');
const durationText = ref('2');
const unit = ref<DurationUnit>('s');
const workersText = ref('4');

const result = computed(() =>
  calculateThroughput({
    itemCount: Number(itemCountText.value),
    durationPerItem: Number(durationText.value),
    unit: unit.value,
    workers: Number(workersText.value),
  })
);

const errorMessage = computed(() => (!result.value.ok ? result.value.message : null));
const warnings = computed(() => (result.value.ok ? result.value.warnings : []));

const summaryReport = computed(() => {
  if (!result.value.ok) return '';
  const d = result.value.data;
  const b = d.humanBreakdown;
  return [
    `N = ${d.itemCount} | Duración = ${d.durationPerItem} ${d.unit} | W = ${d.workers}`,
    `ceil(N / W) = ${d.waves}`,
    `Tiempo total ideal = ${d.totalDurationInUnit} ${d.unit}`,
    `Desglose = ${b.days}d ${b.hours}h ${b.minutes}m ${b.seconds}s ${b.milliseconds}ms`,
    `Tasa = ${d.itemsPerMinute.toFixed(2)} elem/min (${d.itemsPerHour.toFixed(2)} elem/h)`,
    `Aprovechamiento = ${d.workerUtilizationPercent.toFixed(2)}%`,
  ].join('\n');
});

function loadSample(): void {
  itemCountText.value = String(F112_SAMPLE_INPUT.itemCount);
  durationText.value = String(F112_SAMPLE_INPUT.durationPerItem);
  unit.value = F112_SAMPLE_INPUT.unit;
  workersText.value = String(F112_SAMPLE_INPUT.workers);
}

function clearAll(): void {
  itemCountText.value = '1';
  durationText.value = '1';
  unit.value = 's';
  workersText.value = '1';
}
</script>

<template>
  <ToolWorkspace
    :manifest="f112Manifest"
    :output-text="summaryReport"
    download-file-name="calculo-procesamiento.txt"
    :warnings="warnings"
    :error-message="errorMessage"
    @load-sample="loadSample"
    @clear="clearAll"
  >
    <template #options>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="space-y-1">
          <label for="f112-n" class="block text-xs font-medium text-muted">
            {{ t('f112.itemCount') }}
          </label>
          <input
            id="f112-n"
            v-model="itemCountText"
            type="number"
            min="1"
            step="1"
            data-testid="f112-item-count"
            class="input-control font-mono text-sm"
          />
        </div>

        <div class="space-y-1">
          <label for="f112-dur" class="block text-xs font-medium text-muted">
            {{ t('f112.duration') }}
          </label>
          <input
            id="f112-dur"
            v-model="durationText"
            type="number"
            min="0.001"
            step="any"
            data-testid="f112-duration"
            class="input-control font-mono text-sm"
          />
        </div>

        <div class="space-y-1">
          <label for="f112-unit" class="block text-xs font-medium text-muted">
            {{ t('f112.unit') }}
          </label>
          <select
            id="f112-unit"
            v-model="unit"
            data-testid="f112-unit"
            class="input-control text-sm"
          >
            <option value="ms">{{ t('f112.unit.ms') }}</option>
            <option value="s">{{ t('f112.unit.s') }}</option>
            <option value="min">{{ t('f112.unit.min') }}</option>
            <option value="h">{{ t('f112.unit.h') }}</option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f112-w" class="block text-xs font-medium text-muted">
            {{ t('f112.workers') }}
          </label>
          <input
            id="f112-w"
            v-model="workersText"
            type="number"
            min="1"
            step="1"
            data-testid="f112-workers"
            class="input-control font-mono text-sm"
          />
        </div>
      </div>
    </template>

    <section v-if="result.ok" class="grid grid-cols-1 md:grid-cols-3 gap-4" data-testid="f112-results">
      <div class="panel-card p-5 space-y-1">
        <span class="text-xs text-muted uppercase font-semibold">{{ t('f112.totalIdeal') }}</span>
        <p class="text-2xl font-bold font-mono text-primary" data-testid="f112-total-in-unit">
          {{ result.data.totalDurationInUnit.toLocaleString() }} {{ result.data.unit }}
        </p>
        <p class="text-xs text-muted font-mono">
          {{ t('f112.breakdown') }}:
          {{ result.data.humanBreakdown.days }}d
          {{ result.data.humanBreakdown.hours }}h
          {{ result.data.humanBreakdown.minutes }}m
          {{ result.data.humanBreakdown.seconds }}s
        </p>
      </div>

      <div class="panel-card p-5 space-y-1">
        <span class="text-xs text-muted uppercase font-semibold">{{ t('f112.waves') }}</span>
        <p class="text-2xl font-bold font-mono text-text">
          {{ result.data.waves.toLocaleString() }}
        </p>
        <p class="text-xs text-muted">
          {{ t('f112.utilization') }}:
          <span class="font-mono font-semibold text-text">
            {{ result.data.workerUtilizationPercent.toFixed(1) }}%
          </span>
        </p>
      </div>

      <div class="panel-card p-5 space-y-1">
        <span class="text-xs text-muted uppercase font-semibold">{{ t('f112.rateTitle') }}</span>
        <p class="text-lg font-bold font-mono text-text">
          {{ result.data.itemsPerMinute.toFixed(2) }} {{ t('f112.itemsPerMin') }}
        </p>
        <p class="text-xs text-muted font-mono">
          {{ result.data.itemsPerSecond.toFixed(3) }} {{ t('f112.itemsPerSec') }} ·
          {{ result.data.itemsPerHour.toFixed(2) }} {{ t('f112.itemsPerHour') }}
        </p>
      </div>
    </section>
  </ToolWorkspace>
</template>
