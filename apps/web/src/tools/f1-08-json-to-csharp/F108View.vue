<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import CodeEditorPanel from '@/components/tool/CodeEditorPanel.vue';
import { useI18n } from '@/i18n/useI18n';
import { FileCode2 } from '@lucide/vue';
import { f108Manifest } from './manifest';
import {
  DEFAULT_JSON_TO_CSHARP_OPTIONS,
  type JsonToCSharpOptions,
  type JsonToCSharpOutput,
} from './schema';
import { convertJsonToCSharp, toPascalCaseIdentifier } from './engine';
import { JSON_TO_CSHARP_SAMPLES } from './samples';

const { t } = useI18n();

const inputJson = ref<string>('');
const options = reactive<JsonToCSharpOptions>({ ...DEFAULT_JSON_TO_CSHARP_OPTIONS });
const lastOutput = ref<JsonToCSharpOutput | null>(null);
const errorMessage = ref<string | null>(null);
const warnings = ref<string[]>([]);
const sampleIndex = ref<number>(0);

function executeConversion(): void {
  if (inputJson.value.trim().length === 0) {
    lastOutput.value = null;
    errorMessage.value = null;
    warnings.value = [];
    return;
  }
  const res = convertJsonToCSharp(inputJson.value, options);
  if (res.ok) {
    lastOutput.value = res.data;
    warnings.value = res.warnings;
    errorMessage.value = null;
  } else {
    lastOutput.value = null;
    warnings.value = [];
    errorMessage.value = res.message;
  }
}

function handleLoadSample(): void {
  const sample = JSON_TO_CSHARP_SAMPLES[sampleIndex.value % JSON_TO_CSHARP_SAMPLES.length];
  sampleIndex.value += 1;
  if (!sample) return;
  Object.assign(options, DEFAULT_JSON_TO_CSHARP_OPTIONS, sample.options);
  inputJson.value = sample.json;
  executeConversion();
}

function handleClear(): void {
  inputJson.value = '';
  lastOutput.value = null;
  errorMessage.value = null;
  warnings.value = [];
}

watch(
  [inputJson, () => ({ ...options })],
  () => {
    executeConversion();
  },
  { deep: true }
);

const outputCode = computed<string>(() => lastOutput.value?.code ?? '');

const downloadFileName = computed<string>(() => {
  const baseName = toPascalCaseIdentifier(options.rootClassName || 'RootModel', 'Model');
  return `${baseName}.cs`;
});
</script>

<template>
  <ToolWorkspace
    :manifest="f108Manifest"
    :output-text="outputCode"
    :download-file-name="downloadFileName"
    download-mime-type="text/x-csharp;charset=utf-8"
    :warnings="warnings"
    :error-message="errorMessage"
    :current-input-length="inputJson.length"
    @load-sample="handleLoadSample"
    @clear="handleClear"
  >
    <template #options>
      <div class="space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div class="space-y-1">
            <label for="f108-root-class" class="block text-xs font-medium text-text">
              {{ t('f108.opt.rootClassName') }}
            </label>
            <input
              id="f108-root-class"
              v-model="options.rootClassName"
              type="text"
              data-testid="f108-input-root-class"
              class="input-control font-mono"
            />
          </div>

          <div class="space-y-1">
            <label for="f108-namespace" class="block text-xs font-medium text-text">
              {{ t('f108.opt.namespaceName') }}
            </label>
            <input
              id="f108-namespace"
              v-model="options.namespaceName"
              type="text"
              data-testid="f108-input-namespace"
              class="input-control font-mono"
            />
          </div>

          <div class="space-y-1">
            <label for="f108-serializer" class="block text-xs font-medium text-text">
              {{ t('f108.opt.serializer') }}
            </label>
            <select
              id="f108-serializer"
              v-model="options.serializer"
              data-testid="f108-select-serializer"
              class="input-control"
            >
              <option value="System.Text.Json">{{ t('f108.opt.serializer.stj') }}</option>
              <option value="Newtonsoft.Json">{{ t('f108.opt.serializer.newtonsoft') }}</option>
              <option value="none">{{ t('f108.opt.serializer.none') }}</option>
            </select>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <label class="inline-flex items-center gap-2 text-xs text-text cursor-pointer">
            <input
              v-model="options.useRecords"
              type="checkbox"
              data-testid="f108-chk-records"
              class="rounded border-border text-primary focus:ring-primary"
            />
            <span>{{ t('f108.opt.useRecords') }}</span>
          </label>

          <label class="inline-flex items-center gap-2 text-xs text-text cursor-pointer">
            <input
              v-model="options.useNullableReferenceTypes"
              type="checkbox"
              data-testid="f108-chk-nrt"
              class="rounded border-border text-primary focus:ring-primary"
            />
            <span>{{ t('f108.opt.useNrt') }}</span>
          </label>

          <label class="inline-flex items-center gap-2 text-xs text-text cursor-pointer">
            <input
              v-model="options.sealClasses"
              type="checkbox"
              data-testid="f108-chk-sealed"
              class="rounded border-border text-primary focus:ring-primary"
            />
            <span>{{ t('f108.opt.sealClasses') }}</span>
          </label>

          <label class="inline-flex items-center gap-2 text-xs text-text cursor-pointer">
            <input
              v-model="options.numberDecimalAsDecimal"
              type="checkbox"
              data-testid="f108-chk-decimal"
              class="rounded border-border text-primary focus:ring-primary"
            />
            <span>{{ t('f108.opt.decimalNumbers') }}</span>
          </label>
        </div>
      </div>
    </template>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <section class="panel-card p-5 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-sm font-semibold uppercase tracking-wider text-muted">
            {{ t('tool.stepInput') }}
          </h2>
          <button
            type="button"
            class="btn-primary text-xs !py-1.5 !px-3"
            data-testid="f108-btn-convert"
            @click="executeConversion"
          >
            <FileCode2 class="w-3.5 h-3.5" aria-hidden="true" />
            <span>{{ t('f108.btn.convert') }}</span>
          </button>
        </div>

        <CodeEditorPanel
          v-model="inputJson"
          language="json"
          :rows="16"
          :placeholder="t('f108.input.placeholder')"
          :aria-label="t('f108.input.label')"
          test-id="f108-input-textarea"
        />
      </section>

      <section class="panel-card p-5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-semibold uppercase tracking-wider text-muted">
            {{ t('tool.stepOutput') }}
          </h2>
          <span
            v-if="lastOutput"
            data-testid="f108-output-stats"
            class="text-xs font-mono text-muted"
          >
            {{
              t('f108.stats.summary', {
                classes: lastOutput.classCount,
                props: lastOutput.propertyCount,
                root: lastOutput.rootTypeName,
              })
            }}
          </span>
        </div>

        <CodeEditorPanel
          :model-value="outputCode"
          language="csharp"
          :readonly="true"
          :rows="16"
          :placeholder="t('tool.noOutputYet')"
          :aria-label="t('f108.output.label')"
          test-id="f108-output-textarea"
        />
      </section>
    </div>
  </ToolWorkspace>
</template>
