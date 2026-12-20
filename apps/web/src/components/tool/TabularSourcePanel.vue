<script setup lang="ts">
import { ref, watch } from 'vue';
import type { ToolResult } from '@/core/contracts';
import { LIMITS } from '@/core/limits';
import {
  parseTabularText,
  parseTabularXlsxBytes,
  type TabularDataset,
} from '@/core/tabular/tabularImporter';
import { useI18n } from '@/i18n/useI18n';
import { Upload, FileSpreadsheet, X } from '@lucide/vue';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    label?: string;
    placeholder?: string;
    testIdPrefix?: string;
  }>(),
  {
    label: '',
    placeholder: '',
    testIdPrefix: 'tabular-src',
  }
);

const emit = defineEmits<{
  'update:modelValue': [value: string];
  parsed: [result: ToolResult<TabularDataset> | null];
}>();

const { locale } = useI18n();

const hasHeader = ref(true);
const delimiter = ref<'auto' | ',' | ';' | '\t' | '|'>('auto');
const xlsxBytes = ref<Uint8Array | null>(null);
const xlsxFileName = ref<string | null>(null);
const selectedSheet = ref<string>('');
const availableSheets = ref<string[]>([]);
const fileError = ref<string | null>(null);

function labels() {
  return locale.value === 'en'
    ? {
        uploadBtn: 'Upload CSV / TSV / XLSX / JSON',
        hasHeader: 'First row has headers',
        delimiter: 'Delimiter',
        auto: 'Auto-detect',
        comma: 'Comma (,)',
        semicolon: 'Semicolon (;)',
        tab: 'Tab (TSV / Excel)',
        pipe: 'Pipe (|)',
        sheet: 'Worksheet',
        clearFile: 'Remove file',
        fileTooBig: 'File exceeds 25 MiB limit.',
      }
    : {
        uploadBtn: 'Cargar CSV / TSV / XLSX / JSON',
        hasHeader: 'Primera fila con encabezados',
        delimiter: 'Delimitador',
        auto: 'Automático',
        comma: 'Coma (,)',
        semicolon: 'Punto y coma (;)',
        tab: 'Tabulador (TSV / Excel)',
        pipe: 'Barra vertical (|)',
        sheet: 'Hoja de libro',
        clearFile: 'Quitar archivo',
        fileTooBig: 'El archivo excede el límite de 25 MiB.',
      };
}

function recompute(): void {
  fileError.value = null;
  if (xlsxBytes.value) {
    const res = parseTabularXlsxBytes(xlsxBytes.value, {
      hasHeader: hasHeader.value,
      sheetName: selectedSheet.value || undefined,
    });
    if (res.ok) {
      availableSheets.value = res.data.sheetNames;
      if (!selectedSheet.value && res.data.activeSheet) {
        selectedSheet.value = res.data.activeSheet;
      }
    }
    emit('parsed', res);
    return;
  }

  if (!props.modelValue.trim()) {
    emit('parsed', null);
    return;
  }

  const res = parseTabularText(props.modelValue, {
    hasHeader: hasHeader.value,
    delimiter: delimiter.value,
  });
  emit('parsed', res);
}

watch(
  () => [props.modelValue, hasHeader.value, delimiter.value, selectedSheet.value],
  () => {
    recompute();
  },
  { immediate: true }
);

async function onFileSelected(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;

  if (file.size > LIMITS.MAX_FILE_BYTES) {
    fileError.value = labels().fileTooBig;
    return;
  }

  const lower = file.name.toLowerCase();
  if (lower.endsWith('.xlsx')) {
    const buf = await file.arrayBuffer();
    xlsxBytes.value = new Uint8Array(buf);
    xlsxFileName.value = file.name;
    selectedSheet.value = '';
    recompute();
  } else {
    xlsxBytes.value = null;
    xlsxFileName.value = null;
    availableSheets.value = [];
    const text = await file.text();
    emit('update:modelValue', text);
  }
}

function clearXlsxFile(): void {
  xlsxBytes.value = null;
  xlsxFileName.value = null;
  availableSheets.value = [];
  selectedSheet.value = '';
  recompute();
}

defineExpose({
  clearXlsxFile,
});
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <label v-if="label" class="text-sm font-semibold text-text">
        {{ label }}
      </label>

      <div class="flex flex-wrap items-center gap-3 text-xs">
        <label class="inline-flex items-center gap-1.5 cursor-pointer text-text">
          <input
            v-model="hasHeader"
            type="checkbox"
            class="rounded-brand border-border"
            :data-testid="`${testIdPrefix}-has-header`"
          />
          <span>{{ labels().hasHeader }}</span>
        </label>

        <div v-if="!xlsxBytes" class="inline-flex items-center gap-1.5">
          <span class="text-muted">{{ labels().delimiter }}:</span>
          <select
            v-model="delimiter"
            :aria-label="labels().delimiter"
            :data-testid="`${testIdPrefix}-delimiter`"
            class="bg-surface border border-border rounded-brand px-2 py-1 text-xs text-text"
          >
            <option value="auto">{{ labels().auto }}</option>
            <option value="&#9;">{{ labels().tab }}</option>
            <option value=",">{{ labels().comma }}</option>
            <option value=";">{{ labels().semicolon }}</option>
            <option value="|">{{ labels().pipe }}</option>
          </select>
        </div>

        <label class="btn-secondary text-xs cursor-pointer py-1 px-2.5">
          <Upload class="w-3.5 h-3.5" aria-hidden="true" />
          <span>{{ labels().uploadBtn }}</span>
          <input
            type="file"
            accept=".csv,.tsv,.txt,.json,.xlsx"
            class="sr-only"
            :data-testid="`${testIdPrefix}-file-input`"
            @change="onFileSelected"
          />
        </label>
      </div>
    </div>

    <p v-if="fileError" class="text-xs text-danger" role="alert">{{ fileError }}</p>

    <!-- Loaded XLSX card -->
    <div
      v-if="xlsxBytes"
      class="p-3 rounded-brand border border-primary/40 bg-primary/5 flex flex-wrap items-center justify-between gap-3 text-xs"
    >
      <div class="flex items-center gap-2">
        <FileSpreadsheet class="w-4 h-4 text-primary" aria-hidden="true" />
        <span class="font-semibold text-text">{{ xlsxFileName }}</span>
      </div>

      <div class="flex items-center gap-3">
        <div v-if="availableSheets.length > 0" class="flex items-center gap-1.5">
          <span class="text-muted">{{ labels().sheet }}:</span>
          <select
            v-model="selectedSheet"
            :aria-label="labels().sheet"
            :data-testid="`${testIdPrefix}-sheet-select`"
            class="bg-surface border border-border rounded-brand px-2 py-1 text-xs text-text"
          >
            <option v-for="s in availableSheets" :key="s" :value="s">{{ s }}</option>
          </select>
        </div>

        <button
          type="button"
          class="inline-flex items-center gap-1 text-muted hover:text-danger"
          @click="clearXlsxFile"
        >
          <X class="w-3.5 h-3.5" aria-hidden="true" />
          <span>{{ labels().clearFile }}</span>
        </button>
      </div>
    </div>

    <!-- Pasted text area -->
    <textarea
      v-else
      :value="modelValue"
      rows="7"
      spellcheck="false"
      :placeholder="placeholder"
      :aria-label="label || 'Tabular input'"
      :data-testid="`${testIdPrefix}-textarea`"
      class="input-control font-mono text-xs leading-relaxed resize-y"
      @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
    />
  </div>
</template>
