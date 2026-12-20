<script setup lang="ts">
import { computed, ref } from 'vue';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import CodeEditorPanel from '@/components/tool/CodeEditorPanel.vue';
import { formatBytes, LIMITS } from '@/core/limits';
import { useI18n } from '@/i18n/useI18n';
import { CheckCircle2, MapPin, Play, Upload } from '@lucide/vue';
import { f107Manifest } from './manifest';
import {
  DEFAULT_JSON_FORMATTER_OPTIONS,
  formatJson,
  type DuplicateKeyPolicy,
  type JsonErrorDetails,
  type JsonFormatMode,
  type JsonFormatterOutput,
  type JsonIndentOption,
  type JsonPosition,
  type LargeNumberPolicy,
} from './engine';
import { DEFAULT_F107_SAMPLE, F107_SAMPLES } from './samples';

const { t } = useI18n();

const inputText = ref('');
const selectedSampleId = ref(F107_SAMPLES[0]?.id ?? 'telemetry-64bit');
const fileInputRef = ref<HTMLInputElement | null>(null);

const mode = ref<JsonFormatMode>(DEFAULT_JSON_FORMATTER_OPTIONS.mode);
const indentChoice = ref<'2' | '4' | 'tab'>('2');
const sortKeys = ref<boolean>(DEFAULT_JSON_FORMATTER_OPTIONS.sortKeys);
const duplicateKeyPolicy = ref<DuplicateKeyPolicy>(
  DEFAULT_JSON_FORMATTER_OPTIONS.duplicateKeyPolicy
);
const largeNumberPolicy = ref<LargeNumberPolicy>(
  DEFAULT_JSON_FORMATTER_OPTIONS.largeNumberPolicy
);

const lastOutput = ref<JsonFormatterOutput | null>(null);
const warnings = ref<string[]>([]);
const errorMessage = ref<string | null>(null);
const errorPosition = ref<JsonPosition | null>(null);

const resolvedIndent = computed<JsonIndentOption>(() => {
  if (indentChoice.value === 'tab') return 'tab';
  if (indentChoice.value === '4') return 4;
  return 2;
});

const outputText = computed(() => lastOutput.value?.formatted ?? '');

const downloadFileName = computed(() =>
  mode.value === 'minify' ? 'formatted.min.json' : 'formatted.json'
);

function buildLocalizedWarnings(data: JsonFormatterOutput, rawWarnings: string[]): string[] {
  const localized: string[] = [];

  for (const w of rawWarnings) {
    if (w.startsWith('UTF-8 BOM')) {
      localized.push(w);
    }
  }

  if (data.duplicateKeys.length > 0) {
    const items = data.duplicateKeys
      .slice(0, 5)
      .map((d) => `${d.path} (L${d.line}:C${d.column})`)
      .join(', ');
    localized.push(
      t('f107.warn.duplicateSummary', {
        count: data.duplicateKeys.length,
        items,
      })
    );
  }

  if (data.largeNumbers.length > 0) {
    const items = data.largeNumbers
      .slice(0, 5)
      .map((n) => `${n.path} = ${n.raw}`)
      .join(', ');
    localized.push(
      t('f107.warn.largeNumberSummary', {
        count: data.largeNumbers.length,
        items,
      })
    );
  }

  return localized;
}

function runFormatter(): void {
  const res = formatJson(inputText.value, {
    mode: mode.value,
    indent: resolvedIndent.value,
    sortKeys: sortKeys.value,
    duplicateKeyPolicy: duplicateKeyPolicy.value,
    largeNumberPolicy: largeNumberPolicy.value,
  });

  if (res.ok) {
    lastOutput.value = res.data;
    warnings.value = buildLocalizedWarnings(res.data, res.warnings);
    errorMessage.value = null;
    errorPosition.value = null;
    return;
  }

  lastOutput.value = null;
  warnings.value = [];
  const details = (res.details ?? {}) as JsonErrorDetails;
  errorPosition.value = details.position ?? null;

  if (res.code === 'EMPTY_INPUT') {
    errorMessage.value = t('f107.err.empty');
  } else if (res.code === 'INPUT_TOO_LARGE') {
    errorMessage.value = t('f107.err.tooLarge', {
      bytes: formatBytes(details.bytes ?? 0),
      maxBytes: formatBytes(details.maxBytes ?? LIMITS.MAX_TEXT_BYTES),
    });
  } else if (res.code === 'DUPLICATE_KEY') {
    errorMessage.value = t('f107.err.duplicateKey', {
      key: details.key ?? '',
      path: details.path ?? '$',
      line: details.position?.line ?? 1,
      col: details.position?.column ?? 1,
      firstLine: details.firstPosition?.line ?? 1,
      firstCol: details.firstPosition?.column ?? 1,
    });
  } else if (res.code === 'UNSAFE_NUMBER') {
    errorMessage.value = t('f107.err.unsafeNumber', {
      raw: details.raw ?? '',
      path: details.path ?? '$',
      line: details.position?.line ?? 1,
      col: details.position?.column ?? 1,
    });
  } else {
    errorMessage.value = res.message;
  }
}

function handleLoadSample(): void {
  const found = F107_SAMPLES.find((s) => s.id === selectedSampleId.value);
  inputText.value = found ? found.payload : DEFAULT_F107_SAMPLE;
  runFormatter();
}

function handleClear(): void {
  inputText.value = '';
  lastOutput.value = null;
  warnings.value = [];
  errorMessage.value = null;
  errorPosition.value = null;
}

async function handleFileUpload(event: Event): Promise<void> {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  target.value = '';
  if (!file) return;

  if (file.size > LIMITS.MAX_TEXT_BYTES) {
    lastOutput.value = null;
    warnings.value = [];
    errorPosition.value = null;
    errorMessage.value = t('f107.err.tooLarge', {
      bytes: formatBytes(file.size),
      maxBytes: formatBytes(LIMITS.MAX_TEXT_BYTES),
    });
    return;
  }

  const text = await file.text();
  inputText.value = text;
  runFormatter();
}
</script>

<template>
  <ToolWorkspace
    :manifest="f107Manifest"
    :output-text="outputText"
    :download-file-name="downloadFileName"
    download-mime-type="application/json;charset=utf-8"
    :warnings="warnings"
    :error-message="errorMessage"
    :current-input-length="inputText.length"
    @load-sample="handleLoadSample"
    @clear="handleClear"
  >
    <template #options>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div class="space-y-1">
          <label for="f107-mode" class="block text-xs font-medium text-text">
            {{ t('f107.modeLabel') }}
          </label>
          <select
            id="f107-mode"
            v-model="mode"
            data-testid="f107-select-mode"
            class="input-control text-xs"
          >
            <option value="pretty">{{ t('f107.mode.pretty') }}</option>
            <option value="minify">{{ t('f107.mode.minify') }}</option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f107-indent" class="block text-xs font-medium text-text">
            {{ t('f107.indentLabel') }}
          </label>
          <select
            id="f107-indent"
            v-model="indentChoice"
            :disabled="mode === 'minify'"
            data-testid="f107-select-indent"
            class="input-control text-xs disabled:opacity-50"
          >
            <option value="2">{{ t('f107.indent.2') }}</option>
            <option value="4">{{ t('f107.indent.4') }}</option>
            <option value="tab">{{ t('f107.indent.tab') }}</option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f107-sample-select" class="block text-xs font-medium text-text">
            {{ t('f107.sampleLabel') }}
          </label>
          <select
            id="f107-sample-select"
            v-model="selectedSampleId"
            data-testid="f107-select-sample"
            class="input-control text-xs"
          >
            <option v-for="s in F107_SAMPLES" :key="s.id" :value="s.id">
              {{ t(s.labelKey) }}
            </option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f107-dup-policy" class="block text-xs font-medium text-text">
            {{ t('f107.duplicatePolicyLabel') }}
          </label>
          <select
            id="f107-dup-policy"
            v-model="duplicateKeyPolicy"
            data-testid="f107-select-dup-policy"
            class="input-control text-xs"
          >
            <option value="reject">{{ t('f107.duplicatePolicy.reject') }}</option>
            <option value="preserve-warn">{{ t('f107.duplicatePolicy.preserveWarn') }}</option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f107-num-policy" class="block text-xs font-medium text-text">
            {{ t('f107.largeNumberPolicyLabel') }}
          </label>
          <select
            id="f107-num-policy"
            v-model="largeNumberPolicy"
            data-testid="f107-select-num-policy"
            class="input-control text-xs"
          >
            <option value="preserve-warn">{{ t('f107.largeNumberPolicy.preserveWarn') }}</option>
            <option value="reject">{{ t('f107.largeNumberPolicy.reject') }}</option>
          </select>
        </div>

        <div class="flex items-end pb-1">
          <label class="inline-flex items-center gap-2 text-xs font-medium text-text cursor-pointer">
            <input
              v-model="sortKeys"
              type="checkbox"
              data-testid="f107-checkbox-sort-keys"
              class="rounded-brand border-border text-primary focus:ring-primary"
            />
            <span>{{ t('f107.sortKeysLabel') }}</span>
          </label>
        </div>
      </div>

      <div class="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-border">
        <div class="flex flex-wrap items-center gap-2">
          <input
            ref="fileInputRef"
            type="file"
            accept=".json,application/json,text/plain"
            class="hidden"
            @change="handleFileUpload"
          />
          <button
            type="button"
            class="btn-secondary text-xs"
            data-testid="f107-btn-upload"
            @click="fileInputRef?.click()"
          >
            <Upload class="w-4 h-4" aria-hidden="true" />
            <span>{{ t('f107.uploadJson') }}</span>
          </button>

          <span
            v-if="errorPosition"
            data-testid="f107-error-position"
            class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-brand border border-danger/50 bg-danger/10 text-danger text-xs font-mono"
          >
            <MapPin class="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {{
                t('f107.errorPositionBadge', {
                  line: errorPosition.line,
                  col: errorPosition.column,
                  offset: errorPosition.offset,
                })
              }}
            </span>
          </span>
        </div>

        <button
          type="button"
          class="btn-primary text-xs"
          data-testid="f107-btn-execute"
          @click="runFormatter"
        >
          <Play class="w-4 h-4" aria-hidden="true" />
          <span>{{ t('tool.execute') }}</span>
        </button>
      </div>
    </template>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <section class="panel-card p-5 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-text">{{ t('f107.inputLabel') }}</h2>
        </div>
        <CodeEditorPanel
          v-model="inputText"
          language="json"
          :rows="16"
          :placeholder="t('f107.inputPlaceholder')"
          :aria-label="t('f107.inputLabel')"
          test-id="f107-input-textarea"
        />
      </section>

      <section class="panel-card p-5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-text">{{ t('f107.outputLabel') }}</h2>
          <span
            v-if="lastOutput"
            data-testid="f107-valid-badge"
            class="inline-flex items-center gap-1 px-2 py-0.5 rounded-brand bg-success/10 border border-success/40 text-success text-xs font-medium"
          >
            <CheckCircle2 class="w-3.5 h-3.5" aria-hidden="true" />
            <span>{{ t('f107.validBadge') }}</span>
          </span>
        </div>

        <CodeEditorPanel
          :model-value="outputText"
          language="json"
          readonly
          :rows="16"
          :placeholder="t('f107.outputPlaceholder')"
          :aria-label="t('f107.outputLabel')"
          test-id="f107-output-textarea"
        />

        <p v-if="lastOutput" data-testid="f107-stats" class="text-xs text-muted font-mono">
          {{
            t('f107.statsSummary', {
              inBytes: formatBytes(lastOutput.stats.inputBytes),
              outBytes: formatBytes(lastOutput.stats.outputBytes),
              nodes: lastOutput.stats.nodeCount,
              depth: lastOutput.stats.maxDepth,
            })
          }}
        </p>
      </section>
    </div>
  </ToolWorkspace>
</template>
