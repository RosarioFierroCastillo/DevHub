<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useI18n } from '@/i18n/useI18n';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import { f120Manifest } from './manifest';
import {
  decodeCsvBytes,
  DEFAULT_CSV_REPAIR_OPTIONS,
  repairCsvText,
  type CsvRepairOptions,
} from './engine';
import { F120_SAMPLE_BROKEN_CSV } from './samples';
import { Upload } from '@lucide/vue';

const { t } = useI18n();

const csvText = ref('');
const detectedEncoding = ref('UTF-8');
const encodingWarnings = ref<string[]>([]);
const options = reactive<CsvRepairOptions>({ ...DEFAULT_CSV_REPAIR_OPTIONS });

const result = computed(() =>
  csvText.value.trim() ? repairCsvText(csvText.value, options, detectedEncoding.value) : null
);

const errorMessage = computed(() => (result.value && !result.value.ok ? result.value.message : null));
const warnings = computed(() => {
  const all = [...encodingWarnings.value];
  if (result.value && result.value.ok) all.push(...result.value.warnings);
  return all;
});
const exportedCsv = computed(() =>
  result.value && result.value.ok ? result.value.data.exportedCsv : ''
);

async function onFileUpload(ev: Event): Promise<void> {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const dec = decodeCsvBytes(bytes, 'auto');
  if (dec.ok) {
    detectedEncoding.value = dec.data.detectedEncoding;
    encodingWarnings.value = dec.warnings;
    csvText.value = dec.data.text;
  }
}

function loadSample(): void {
  detectedEncoding.value = 'UTF-8';
  encodingWarnings.value = [];
  csvText.value = F120_SAMPLE_BROKEN_CSV;
}

function clearAll(): void {
  csvText.value = '';
  encodingWarnings.value = [];
}
</script>

<template>
  <ToolWorkspace
    :manifest="f120Manifest"
    :output-text="exportedCsv"
    download-file-name="reparado.csv"
    download-mime-type="text/csv;charset=utf-8"
    :warnings="warnings"
    :error-message="errorMessage"
    :current-input-length="csvText.length"
    @load-sample="loadSample"
    @clear="clearAll"
  >
    <template #options>
      <div class="space-y-3">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div class="space-y-1">
            <label for="f120-in-delim" class="block text-xs font-medium text-muted">
              {{ t('f120.inDelim') }}
            </label>
            <select id="f120-in-delim" v-model="options.inputDelimiter" class="input-control text-xs">
              <option value="auto">Auto</option>
              <option value=",">Coma (,)</option>
              <option value=";">Punto y coma (;)</option>
              <option value="&#9;">Tabulador (\t)</option>
              <option value="|">Barra (|)</option>
            </select>
          </div>

          <div class="space-y-1">
            <label for="f120-out-delim" class="block text-xs font-medium text-muted">
              {{ t('f120.outDelim') }}
            </label>
            <select
              id="f120-out-delim"
              v-model="options.outputDelimiter"
              data-testid="f120-out-delim"
              class="input-control text-xs"
            >
              <option value=",">Coma (,)</option>
              <option value=";">Punto y coma (;)</option>
              <option value="&#9;">Tabulador (\t)</option>
              <option value="|">Barra (|)</option>
            </select>
          </div>

          <div class="space-y-1">
            <label for="f120-extra" class="block text-xs font-medium text-muted">
              {{ t('f120.extraPolicy') }}
            </label>
            <select id="f120-extra" v-model="options.extraColumnsPolicy" class="input-control text-xs">
              <option value="pad-header">{{ t('f120.extraPadHeader') }}</option>
              <option value="merge-into-last">{{ t('f120.extraMergeLast') }}</option>
              <option value="reject">{{ t('f120.extraReject') }}</option>
            </select>
          </div>
        </div>

        <div class="flex flex-wrap gap-4 text-xs">
          <label class="inline-flex items-center gap-1.5 cursor-pointer">
            <input v-model="options.padShortRows" type="checkbox" class="rounded-brand" />
            <span>{{ t('f120.padShort') }}</span>
          </label>
          <label class="inline-flex items-center gap-1.5 cursor-pointer">
            <input v-model="options.includeUtf8Bom" type="checkbox" class="rounded-brand" />
            <span>{{ t('f120.bom') }}</span>
          </label>
          <label class="inline-flex items-center gap-1.5 cursor-pointer">
            <input v-model="options.safeFormulaMode" type="checkbox" class="rounded-brand" />
            <span>{{ t('f120.safeFormula') }}</span>
          </label>
        </div>
      </div>
    </template>

    <div class="panel-card p-4 space-y-2">
      <div class="flex items-center justify-between gap-2">
        <label for="f120-input" class="text-xs font-semibold text-text">
          {{ t('f120.inputLabel') }}
        </label>
        <label class="btn-secondary text-xs py-1 px-2.5 cursor-pointer">
          <Upload class="w-3.5 h-3.5" aria-hidden="true" />
          <span>{{ t('f120.uploadCsv') }}</span>
          <input type="file" accept=".csv,.tsv,.txt" class="sr-only" @change="onFileUpload" />
        </label>
      </div>
      <textarea
        id="f120-input"
        v-model="csvText"
        rows="7"
        spellcheck="false"
        data-testid="f120-input"
        class="input-control font-mono text-xs resize-y"
      />
    </div>

    <section v-if="result && result.ok" class="space-y-4">
      <div v-if="result.data.ambiguousRows.length > 0" class="panel-card p-4 space-y-2">
        <h3 class="text-xs font-semibold uppercase text-warning">
          {{ t('f120.ambiguousTitle', { count: result.data.ambiguousRows.length }) }}
        </h3>
        <ul class="text-xs font-mono space-y-1 text-text">
          <li v-for="amb in result.data.ambiguousRows.slice(0, 25)" :key="amb.rowNumber">
            #{{ amb.rowNumber }} ({{ amb.actualColumns }}/{{ amb.expectedColumns }}): {{ amb.note }}
          </li>
        </ul>
      </div>

      <div class="panel-card p-4 space-y-2">
        <h3 class="text-xs font-semibold uppercase text-muted">
          {{
            t('f120.previewTitle', {
              rows: result.data.totalParsedRows,
              cols: result.data.expectedColumns,
              enc: result.data.detectedEncoding,
            })
          }}
        </h3>
        <div class="overflow-x-auto max-h-72">
          <table class="w-full text-left text-xs font-mono border-collapse" data-testid="f120-preview">
            <tbody class="divide-y divide-border">
              <tr
                v-for="(row, rIdx) in result.data.previewRows"
                :key="rIdx"
                :class="rIdx === 0 && options.hasHeader ? 'bg-background font-bold' : ''"
              >
                <td
                  v-for="(cell, cIdx) in row"
                  :key="cIdx"
                  class="py-1.5 px-2 border-r border-border last:border-r-0 whitespace-pre-wrap"
                >
                  {{ cell }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  </ToolWorkspace>
</template>
