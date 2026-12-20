<script setup lang="ts">
import { computed, ref } from 'vue';
import type { ToolResult } from '@/core/contracts';
import type { TabularDataset } from '@/core/tabular/tabularImporter';
import { useI18n } from '@/i18n/useI18n';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import TabularSourcePanel from '@/components/tool/TabularSourcePanel.vue';
import { f117Manifest } from './manifest';
import {
  buildAutoColumnMappings,
  compareTables,
  type ColumnMappingPair,
} from './engine';
import { F117_SAMPLE_TABLE_A, F117_SAMPLE_TABLE_B } from './samples';

const { t } = useI18n();

const textA = ref('');
const textB = ref('');
const parsedA = ref<ToolResult<TabularDataset> | null>(null);
const parsedB = ref<ToolResult<TabularDataset> | null>(null);
const mappings = ref<ColumnMappingPair[]>([]);

const trimWhitespace = ref(true);
const caseSensitive = ref(true);
const numericEquivalence = ref(true);
const safeSpreadsheetExport = ref(true);
const exportFormat = ref<'csv' | 'json'>('csv');

function refreshMappings(): void {
  if (parsedA.value?.ok && parsedB.value?.ok) {
    mappings.value = buildAutoColumnMappings(parsedA.value.data, parsedB.value.data);
  } else {
    mappings.value = [];
  }
}

function onParsedA(res: ToolResult<TabularDataset> | null): void {
  parsedA.value = res;
  refreshMappings();
}

function onParsedB(res: ToolResult<TabularDataset> | null): void {
  parsedB.value = res;
  refreshMappings();
}

const compareRes = computed(() => {
  if (!parsedA.value || !parsedB.value) return null;
  if (!parsedA.value.ok) return parsedA.value;
  if (!parsedB.value.ok) return parsedB.value;
  return compareTables(parsedA.value.data, parsedB.value.data, {
    mappings: mappings.value,
    trimWhitespace: trimWhitespace.value,
    caseSensitive: caseSensitive.value,
    numericEquivalence: numericEquivalence.value,
    treatEmptyEqualsNull: true,
    safeSpreadsheetExport: safeSpreadsheetExport.value,
  });
});

const errorMessage = computed(() =>
  compareRes.value && !compareRes.value.ok ? compareRes.value.message : null
);
const warnings = computed(() =>
  compareRes.value && compareRes.value.ok ? compareRes.value.warnings : []
);
const outputReport = computed(() => {
  if (!compareRes.value || !compareRes.value.ok) return '';
  return exportFormat.value === 'csv'
    ? compareRes.value.data.reportCsv
    : compareRes.value.data.reportJson;
});

function loadSample(): void {
  textA.value = F117_SAMPLE_TABLE_A;
  textB.value = F117_SAMPLE_TABLE_B;
}

function clearAll(): void {
  textA.value = '';
  textB.value = '';
  mappings.value = [];
}
</script>

<template>
  <ToolWorkspace
    :manifest="f117Manifest"
    :output-text="outputReport"
    :download-file-name="exportFormat === 'csv' ? 'comparacion-tablas.csv' : 'comparacion-tablas.json'"
    :warnings="warnings"
    :error-message="errorMessage"
    :current-input-length="textA.length + textB.length"
    @load-sample="loadSample"
    @clear="clearAll"
  >
    <template #options>
      <div class="space-y-3">
        <div class="flex flex-wrap items-center gap-4 text-xs">
          <label class="inline-flex items-center gap-1.5 cursor-pointer">
            <input v-model="trimWhitespace" type="checkbox" class="rounded-brand" />
            <span>{{ t('f117.trim') }}</span>
          </label>
          <label class="inline-flex items-center gap-1.5 cursor-pointer">
            <input v-model="caseSensitive" type="checkbox" class="rounded-brand" />
            <span>{{ t('f117.caseSensitive') }}</span>
          </label>
          <label class="inline-flex items-center gap-1.5 cursor-pointer">
            <input v-model="numericEquivalence" type="checkbox" class="rounded-brand" />
            <span>{{ t('f117.numericEq') }}</span>
          </label>
          <label class="inline-flex items-center gap-1.5 cursor-pointer">
            <input v-model="safeSpreadsheetExport" type="checkbox" class="rounded-brand" />
            <span>{{ t('f117.safeCsv') }}</span>
          </label>
          <div class="inline-flex items-center gap-1.5">
            <span class="text-muted">{{ t('f117.exportFormat') }}:</span>
            <select v-model="exportFormat" class="bg-surface border border-border rounded-brand px-2 py-1">
              <option value="csv">CSV</option>
              <option value="json">JSON</option>
            </select>
          </div>
        </div>

        <div v-if="mappings.length > 0" class="space-y-1.5">
          <span class="text-xs font-semibold text-muted">{{ t('f117.keySelect') }}:</span>
          <div class="flex flex-wrap gap-2">
            <label
              v-for="(m, idx) in mappings"
              :key="idx"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-brand border text-xs cursor-pointer font-mono"
              :class="m.isKey ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-background text-text'"
            >
              <input v-model="m.isKey" type="checkbox" class="rounded-brand" />
              <span>{{ m.colA }}</span>
            </label>
          </div>
        </div>
      </div>
    </template>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div class="panel-card p-4">
        <TabularSourcePanel
          v-model="textA"
          :label="t('f117.tableA')"
          test-id-prefix="f117-a"
          @parsed="onParsedA"
        />
      </div>

      <div class="panel-card p-4">
        <TabularSourcePanel
          v-model="textB"
          :label="t('f117.tableB')"
          test-id-prefix="f117-b"
          @parsed="onParsedB"
        />
      </div>
    </div>

    <section v-if="compareRes && compareRes.ok" class="space-y-4" data-testid="f117-summary">
      <div class="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
        <div class="panel-card p-3">
          <span class="block text-xs text-muted">{{ t('f117.added') }}</span>
          <span class="text-lg font-bold font-mono text-success">{{ compareRes.data.added.length }}</span>
        </div>
        <div class="panel-card p-3">
          <span class="block text-xs text-muted">{{ t('f117.removed') }}</span>
          <span class="text-lg font-bold font-mono text-danger">{{ compareRes.data.removed.length }}</span>
        </div>
        <div class="panel-card p-3">
          <span class="block text-xs text-muted">{{ t('f117.modified') }}</span>
          <span class="text-lg font-bold font-mono text-primary">{{ compareRes.data.modified.length }}</span>
        </div>
        <div class="panel-card p-3">
          <span class="block text-xs text-muted">{{ t('f117.unchanged') }}</span>
          <span class="text-lg font-bold font-mono text-text">{{ compareRes.data.unchangedCount }}</span>
        </div>
        <div class="panel-card p-3">
          <span class="block text-xs text-muted">{{ t('f117.conflicts') }}</span>
          <span class="text-lg font-bold font-mono text-warning">{{ compareRes.data.keyConflicts.length }}</span>
        </div>
      </div>

      <div v-if="compareRes.data.modified.length > 0" class="panel-card p-4 space-y-2">
        <h3 class="text-xs font-semibold uppercase text-muted">{{ t('f117.modified') }}</h3>
        <ul class="space-y-2 font-mono text-xs">
          <li
            v-for="mod in compareRes.data.modified.slice(0, 100)"
            :key="mod.keyDisplay"
            class="p-2.5 rounded-brand border border-border bg-background"
          >
            <div class="font-semibold text-primary">{{ mod.keyDisplay }}</div>
            <div v-for="c in mod.changes" :key="c.column" class="text-text mt-1">
              {{ c.column }}:
              <span class="text-danger line-through">{{ c.valueA }}</span>
              →
              <span class="text-success">{{ c.valueB }}</span>
            </div>
          </li>
        </ul>
      </div>
    </section>
  </ToolWorkspace>
</template>
