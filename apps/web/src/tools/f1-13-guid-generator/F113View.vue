<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import CodeEditorPanel from '@/components/tool/CodeEditorPanel.vue';
import { copyTextToClipboard } from '@/core/security';
import { useI18n } from '@/i18n/useI18n';
import { Check, Copy, RefreshCw, ShieldCheck } from '@lucide/vue';
import { f113Manifest } from './manifest';
import {
  DEFAULT_GUID_OPTIONS,
  GUID_LIMITS,
  type GuidGenerationOutput,
  type GuidOptions,
} from './schema';
import { formatUuid, generateGuids } from './engine';
import { GUID_PRESET_SAMPLES } from './samples';

const { t } = useI18n();

const options = reactive<GuidOptions>({ ...DEFAULT_GUID_OPTIONS });
const lastResult = ref<GuidGenerationOutput | null>(null);
const errorCode = ref<string | null>(null);
const rawWarnings = ref<string[]>([]);
const sampleIdx = ref(0);
const copiedItemIdx = ref<number | null>(null);

function runGenerate(): void {
  const res = generateGuids(options);
  if (res.ok) {
    lastResult.value = res.data;
    errorCode.value = null;
    rawWarnings.value = res.warnings;
  } else {
    errorCode.value = res.code;
    rawWarnings.value = [];
  }
}

function reformatExistingOrGenerate(): void {
  if (!lastResult.value || lastResult.value.rawUuids.length !== options.count) {
    runGenerate();
    return;
  }
  const items = lastResult.value.rawUuids.map((raw) =>
    formatUuid(raw, options.casing, options.format)
  );
  const joiner =
    options.separator === 'newline' ? '\n' : options.separator === 'comma' ? ', ' : '; ';
  lastResult.value = {
    items,
    rawUuids: lastResult.value.rawUuids,
    formattedText: items.join(joiner),
    count: lastResult.value.count,
    casing: options.casing,
    format: options.format,
    separator: options.separator,
  };
}

function handleLoadSample(): void {
  const preset = GUID_PRESET_SAMPLES[sampleIdx.value % GUID_PRESET_SAMPLES.length];
  sampleIdx.value += 1;
  if (preset) {
    options.count = preset.options.count;
    options.casing = preset.options.casing;
    options.format = preset.options.format;
    options.separator = preset.options.separator;
  }
  runGenerate();
}

function handleClear(): void {
  Object.assign(options, DEFAULT_GUID_OPTIONS);
  lastResult.value = null;
  errorCode.value = null;
  rawWarnings.value = [];
}

async function copySingleItem(val: string, idx: number): Promise<void> {
  const okCopy = await copyTextToClipboard(val);
  if (okCopy) {
    copiedItemIdx.value = idx;
    setTimeout(() => {
      if (copiedItemIdx.value === idx) {
        copiedItemIdx.value = null;
      }
    }, 1500);
  }
}

const localizedError = computed<string | null>(() => {
  if (!errorCode.value) return null;
  if (errorCode.value === 'INVALID_COUNT') {
    return t('f113.err.invalidCount', {
      min: GUID_LIMITS.MIN_COUNT,
      max: GUID_LIMITS.MAX_COUNT,
    });
  }
  if (errorCode.value === 'CSPRNG_UNAVAILABLE') {
    return t('f113.err.csprngUnavailable');
  }
  if (errorCode.value === 'SEED_FORBIDDEN') {
    return t('f113.err.seedForbidden');
  }
  return errorCode.value;
});

const localizedWarnings = computed<string[]>(() =>
  rawWarnings.value.map((code) => {
    if (code === 'LARGE_BATCH') {
      return t('f113.warn.largeBatch', { count: lastResult.value?.count ?? options.count });
    }
    return code;
  })
);

const previewItems = computed<string[]>(() => {
  if (!lastResult.value) return [];
  return lastResult.value.items.slice(0, 10);
});

const outputText = computed<string>(() => lastResult.value?.formattedText ?? '');

onMounted(() => {
  runGenerate();
});
</script>

<template>
  <ToolWorkspace
    :manifest="f113Manifest"
    :output-text="outputText"
    download-file-name="uuids-v4.txt"
    :warnings="localizedWarnings"
    :error-message="localizedError"
    @load-sample="handleLoadSample"
    @clear="handleClear"
  >
    <template #options>
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span
            class="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-brand border border-border bg-background text-muted"
          >
            <ShieldCheck class="w-3.5 h-3.5 text-success" aria-hidden="true" />
            <span>{{ t('f113.badge.csprng') }}</span>
          </span>

          <button
            type="button"
            class="btn-primary text-xs"
            data-testid="f113-btn-generate"
            @click="runGenerate"
          >
            <RefreshCw class="w-4 h-4" aria-hidden="true" />
            <span>{{ t('f113.btn.generate') }}</span>
          </button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="space-y-1">
            <label for="f113-count" class="block text-xs font-medium text-text">
              {{ t('f113.opt.count', { max: GUID_LIMITS.MAX_COUNT }) }}
            </label>
            <input
              id="f113-count"
              v-model.number="options.count"
              type="number"
              :min="GUID_LIMITS.MIN_COUNT"
              :max="GUID_LIMITS.MAX_COUNT"
              step="1"
              data-testid="f113-input-count"
              class="input-control font-mono"
              @change="runGenerate"
            />
          </div>

          <div class="space-y-1">
            <label for="f113-format" class="block text-xs font-medium text-text">
              {{ t('f113.opt.format') }}
            </label>
            <select
              id="f113-format"
              v-model="options.format"
              data-testid="f113-select-format"
              class="input-control"
              @change="reformatExistingOrGenerate"
            >
              <option value="standard">{{ t('f113.opt.format.standard') }}</option>
              <option value="no-hyphens">{{ t('f113.opt.format.noHyphens') }}</option>
              <option value="braces">{{ t('f113.opt.format.braces') }}</option>
              <option value="parentheses">{{ t('f113.opt.format.parentheses') }}</option>
              <option value="urn">{{ t('f113.opt.format.urn') }}</option>
              <option value="sql-single-quotes">{{ t('f113.opt.format.sqlQuotes') }}</option>
            </select>
          </div>

          <div class="space-y-1">
            <label for="f113-casing" class="block text-xs font-medium text-text">
              {{ t('f113.opt.casing') }}
            </label>
            <select
              id="f113-casing"
              v-model="options.casing"
              data-testid="f113-select-casing"
              class="input-control"
              @change="reformatExistingOrGenerate"
            >
              <option value="lower">{{ t('f113.opt.casing.lower') }}</option>
              <option value="upper">{{ t('f113.opt.casing.upper') }}</option>
            </select>
          </div>

          <div class="space-y-1">
            <label for="f113-separator" class="block text-xs font-medium text-text">
              {{ t('f113.opt.separator') }}
            </label>
            <select
              id="f113-separator"
              v-model="options.separator"
              data-testid="f113-select-separator"
              class="input-control"
              @change="reformatExistingOrGenerate"
            >
              <option value="newline">{{ t('f113.opt.separator.newline') }}</option>
              <option value="comma">{{ t('f113.opt.separator.comma') }}</option>
              <option value="semicolon">{{ t('f113.opt.separator.semicolon') }}</option>
            </select>
          </div>
        </div>
      </div>
    </template>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <section class="panel-card p-5 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-sm font-semibold uppercase tracking-wider text-muted">
            {{ t('tool.stepOutput') }}
          </h2>
          <span v-if="lastResult" class="text-xs text-muted font-mono">
            {{ t('f113.stats.generated', { count: lastResult.count }) }}
          </span>
        </div>

        <CodeEditorPanel
          :model-value="outputText"
          :readonly="true"
          :rows="12"
          :enable-monaco-toggle="false"
          :aria-label="t('f113.output.label')"
          test-id="f113-output-textarea"
        />
      </section>

      <section v-if="lastResult && previewItems.length > 0" class="panel-card p-5 space-y-3">
        <h2 class="text-sm font-semibold text-muted">
          {{
            t('f113.quickCopy.title', {
              shown: previewItems.length,
              total: lastResult.count,
            })
          }}
        </h2>
        <ul class="space-y-2" data-testid="f113-preview-list">
          <li
            v-for="(item, idx) in previewItems"
            :key="idx"
            class="flex items-center justify-between gap-2 p-2 rounded-brand border border-border bg-background text-xs font-mono"
          >
            <span class="truncate select-all text-text">{{ item }}</span>
            <button
              type="button"
              class="btn-secondary !py-1 !px-2 text-xs shrink-0"
              :aria-label="`${t('f113.quickCopy.copyOne')} ${idx + 1}`"
              @click="copySingleItem(item, idx)"
            >
              <Check
                v-if="copiedItemIdx === idx"
                class="w-3.5 h-3.5 text-success"
                aria-hidden="true"
              />
              <Copy v-else class="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </li>
        </ul>
      </section>
    </div>
  </ToolWorkspace>
</template>
