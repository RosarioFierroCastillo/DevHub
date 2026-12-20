<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import { formatBytes } from '@/core/limits';
import { useI18n } from '@/i18n/useI18n';
import { Play } from '@lucide/vue';
import { f103Manifest } from './manifest';
import {
  DEFAULT_DUPLICATE_REMOVER_OPTIONS,
  removeDuplicates,
  type DuplicateRemoverOptions,
} from './engine';
import { F103_SAMPLES } from './samples';

const { t } = useI18n();

const rawInput = ref('');
const keyColumnsText = ref('1');
const outputView = ref<'kept' | 'removed'>('kept');
const sampleIdx = ref(0);
const forceRun = ref(false);

const options = reactive<DuplicateRemoverOptions>({
  ...DEFAULT_DUPLICATE_REMOVER_OPTIONS,
});

function parseKeyColumnsInput(raw: string): number[] {
  const tokens = raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (tokens.length === 0) return [];
  const nums: number[] = [];
  for (const tok of tokens) {
    if (!/^\d+$/.test(tok)) return [-1];
    const val = Number(tok);
    if (!nums.includes(val)) {
      nums.push(val);
    }
  }
  return nums;
}

function toggleKeyColumn(colIndex1Based: number): void {
  const current = parseKeyColumnsInput(keyColumnsText.value).filter((n) => n >= 1);
  if (current.includes(colIndex1Based)) {
    if (current.length > 1) {
      keyColumnsText.value = current.filter((c) => c !== colIndex1Based).join(', ');
    }
  } else {
    keyColumnsText.value = [...current, colIndex1Based].sort((a, b) => a - b).join(', ');
  }
}

const effectiveOptions = computed<DuplicateRemoverOptions>(() => ({
  ...options,
  keyColumns:
    options.mode === 'tabular' ? parseKeyColumnsInput(keyColumnsText.value) : [1],
}));

const result = computed(() => {
  if (rawInput.value.length === 0 && !forceRun.value) {
    return null;
  }
  return removeDuplicates(rawInput.value, effectiveOptions.value);
});

function runNow(): void {
  forceRun.value = true;
}

function loadSample(): void {
  const sample = F103_SAMPLES[sampleIdx.value % F103_SAMPLES.length] ?? F103_SAMPLES[0];
  if (!sample) return;
  rawInput.value = sample.input;
  Object.assign(options, DEFAULT_DUPLICATE_REMOVER_OPTIONS, sample.options);
  keyColumnsText.value = (sample.options.keyColumns ?? [1]).join(', ');
  outputView.value = 'kept';
  forceRun.value = true;
  sampleIdx.value = (sampleIdx.value + 1) % F103_SAMPLES.length;
}

function clearAll(): void {
  rawInput.value = '';
  forceRun.value = false;
  outputView.value = 'kept';
}

const errorMessage = computed<string | null>(() => {
  if (!result.value || result.value.ok) return null;
  const { code, details, message } = result.value;
  const rec = (typeof details === 'object' && details !== null ? details : {}) as Record<
    string,
    unknown
  >;

  if (code === 'INPUT_TOO_LARGE') {
    return t('f103.err.INPUT_TOO_LARGE', {
      bytes: formatBytes(Number(rec.bytes ?? 0)),
      maxBytes: formatBytes(Number(rec.maxBytes ?? 0)),
    });
  }
  if (code === 'TOO_MANY_ROWS') {
    return t('f103.err.TOO_MANY_ROWS', {
      count: Number(rec.count ?? 0),
      maxRows: Number(rec.maxRows ?? 0),
    });
  }
  const key = `f103.err.${code}`;
  const translated = t(key);
  return translated !== key ? translated : message;
});

const localizedWarnings = computed<string[]>(() => {
  if (!result.value || !result.value.ok) return [];
  return result.value.data.warningItems.map((w) => t(`f103.warn.${w.code}`, w.params));
});

const deduplicatedOutputText = computed(() =>
  result.value && result.value.ok ? result.value.data.outputText : ''
);

const removedListText = computed(() => {
  if (!result.value || !result.value.ok) return '';
  return result.value.data.removedItems
    .map((item) =>
      t('f103.removedLineFormat', { lineNumber: item.lineNumber, line: item.line })
    )
    .join('\n');
});

const workspaceOutput = computed(() =>
  outputView.value === 'kept' ? deduplicatedOutputText.value : removedListText.value
);
</script>

<template>
  <ToolWorkspace
    :manifest="f103Manifest"
    :output-text="workspaceOutput"
    :download-file-name="
      outputView === 'kept' ? 'sin-duplicados.txt' : 'duplicados-eliminados.txt'
    "
    :warnings="localizedWarnings"
    :error-message="errorMessage"
    :current-input-length="rawInput.length"
    @load-sample="loadSample"
    @clear="clearAll"
  >
    <template #options>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div class="space-y-1">
          <label for="f103-mode" class="block text-xs font-medium text-text">
            {{ t('f103.opt.mode') }}
          </label>
          <select
            id="f103-mode"
            v-model="options.mode"
            data-testid="f103-mode"
            class="input-control"
          >
            <option value="lines">{{ t('f103.opt.mode.lines') }}</option>
            <option value="tabular">{{ t('f103.opt.mode.tabular') }}</option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f103-keep" class="block text-xs font-medium text-text">
            {{ t('f103.opt.keep') }}
          </label>
          <select
            id="f103-keep"
            v-model="options.keep"
            data-testid="f103-keep"
            class="input-control"
          >
            <option value="first">{{ t('f103.opt.keep.first') }}</option>
            <option value="last">{{ t('f103.opt.keep.last') }}</option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f103-sort" class="block text-xs font-medium text-text">
            {{ t('f103.opt.sortOrder') }}
          </label>
          <select
            id="f103-sort"
            v-model="options.sortOrder"
            data-testid="f103-sort"
            class="input-control"
          >
            <option value="none">{{ t('f103.opt.sortOrder.none') }}</option>
            <option value="asc">{{ t('f103.opt.sortOrder.asc') }}</option>
            <option value="desc">{{ t('f103.opt.sortOrder.desc') }}</option>
          </select>
        </div>

        <template v-if="options.mode === 'tabular'">
          <div class="space-y-1">
            <label for="f103-col-delim" class="block text-xs font-medium text-text">
              {{ t('f103.opt.columnDelimiter') }}
            </label>
            <select
              id="f103-col-delim"
              v-model="options.columnDelimiter"
              data-testid="f103-col-delim"
              class="input-control"
            >
              <option value="tab">{{ t('f103.opt.columnDelimiter.tab') }}</option>
              <option value="comma">{{ t('f103.opt.columnDelimiter.comma') }}</option>
              <option value="semicolon">{{ t('f103.opt.columnDelimiter.semicolon') }}</option>
              <option value="pipe">{{ t('f103.opt.columnDelimiter.pipe') }}</option>
            </select>
          </div>

          <div class="space-y-1">
            <label for="f103-key-cols" class="block text-xs font-medium text-text">
              {{ t('f103.opt.keyColumns') }}
            </label>
            <input
              id="f103-key-cols"
              v-model="keyColumnsText"
              type="text"
              data-testid="f103-key-cols"
              class="input-control font-mono"
              placeholder="1"
            />
          </div>

          <div class="flex items-end pb-2">
            <label class="inline-flex items-center gap-2 cursor-pointer text-sm text-text">
              <input
                v-model="options.hasHeader"
                type="checkbox"
                data-testid="f103-has-header"
                class="rounded-brand border-border text-primary"
              />
              <span>{{ t('f103.opt.hasHeader') }}</span>
            </label>
          </div>
        </template>
      </div>

      <!-- Detected tabular columns quick selector -->
      <div
        v-if="
          options.mode === 'tabular' &&
            result &&
            result.ok &&
            result.data.detectedColumns.length > 0
        "
        class="flex flex-wrap items-center gap-2 pt-2 text-xs"
      >
        <span class="text-muted">{{ t('f103.detectedColsHint') }}</span>
        <button
          v-for="(colName, idx) in result.data.detectedColumns"
          :key="idx"
          type="button"
          class="px-2.5 py-1 rounded-brand border font-mono transition-colors"
          :class="
            effectiveOptions.keyColumns.includes(idx + 1)
              ? 'bg-primary text-background border-primary'
              : 'bg-background text-text border-border hover:border-primary'
          "
          @click="toggleKeyColumn(idx + 1)"
        >
          {{ idx + 1 }}: {{ colName }}
        </button>
      </div>

      <div class="flex flex-wrap items-center gap-5 pt-2 border-t border-border text-sm text-text">
        <label class="inline-flex items-center gap-2 cursor-pointer">
          <input
            v-model="options.caseSensitive"
            type="checkbox"
            data-testid="f103-case-sensitive"
            class="rounded-brand border-border text-primary"
          />
          <span>{{ t('f103.opt.caseSensitive') }}</span>
        </label>

        <label class="inline-flex items-center gap-2 cursor-pointer">
          <input
            v-model="options.trimForComparison"
            type="checkbox"
            data-testid="f103-trim-compare"
            class="rounded-brand border-border text-primary"
          />
          <span>{{ t('f103.opt.trimForComparison') }}</span>
        </label>

        <label class="inline-flex items-center gap-2 cursor-pointer">
          <input
            v-model="options.modifyOutputWhitespace"
            type="checkbox"
            data-testid="f103-modify-whitespace"
            class="rounded-brand border-border text-primary"
          />
          <span>{{ t('f103.opt.modifyOutputWhitespace') }}</span>
        </label>

        <label class="inline-flex items-center gap-2 cursor-pointer">
          <input
            v-model="options.ignoreEmptyLines"
            type="checkbox"
            data-testid="f103-ignore-empty"
            class="rounded-brand border-border text-primary"
          />
          <span>{{ t('f103.opt.ignoreEmptyLines') }}</span>
        </label>
      </div>
    </template>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <section class="panel-card p-5 space-y-3 flex flex-col">
        <div class="flex items-center justify-between gap-2">
          <label for="f103-input" class="text-sm font-semibold text-text">
            {{ t('f103.inputLabel') }}
          </label>
          <button
            type="button"
            class="btn-primary text-xs"
            data-testid="f103-btn-execute"
            @click="runNow"
          >
            <Play class="w-3.5 h-3.5" aria-hidden="true" />
            <span>{{ t('tool.execute') }}</span>
          </button>
        </div>

        <textarea
          id="f103-input"
          v-model="rawInput"
          rows="13"
          data-testid="f103-input"
          class="input-control font-mono text-xs leading-relaxed flex-1 min-h-[260px]"
          :placeholder="t('f103.inputPlaceholder')"
        />
      </section>

      <section class="panel-card p-5 space-y-3 flex flex-col">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div role="tablist" class="flex items-center gap-2">
            <button
              type="button"
              role="tab"
              :aria-selected="outputView === 'kept'"
              data-testid="f103-tab-kept"
              class="px-3 py-1 text-xs font-semibold rounded-brand border transition-colors"
              :class="
                outputView === 'kept'
                  ? 'bg-primary text-background border-primary'
                  : 'bg-background text-text border-border'
              "
              @click="outputView = 'kept'"
            >
              {{
                t('f103.keptTabLabel', {
                  count: result && result.ok ? result.data.stats.uniqueLineCount : 0,
                })
              }}
            </button>
            <button
              type="button"
              role="tab"
              :aria-selected="outputView === 'removed'"
              data-testid="f103-tab-removed"
              class="px-3 py-1 text-xs font-semibold rounded-brand border transition-colors"
              :class="
                outputView === 'removed'
                  ? 'bg-primary text-background border-primary'
                  : 'bg-background text-text border-border'
              "
              @click="outputView = 'removed'"
            >
              {{
                t('f103.removedTabLabel', {
                  count: result && result.ok ? result.data.stats.removedDuplicateCount : 0,
                })
              }}
            </button>
          </div>

          <div
            v-if="result && result.ok"
            data-testid="f103-stats"
            class="flex flex-wrap items-center gap-2 text-xs text-muted"
          >
            <span class="px-2 py-0.5 rounded-brand border border-border bg-background">
              {{ t('f103.stats.original', { count: result.data.stats.originalLineCount }) }}
            </span>
            <span class="px-2 py-0.5 rounded-brand border border-border bg-background font-medium text-text">
              {{ t('f103.stats.unique', { count: result.data.stats.uniqueLineCount }) }}
            </span>
            <span class="px-2 py-0.5 rounded-brand border border-border bg-background">
              {{ t('f103.stats.removed', { count: result.data.stats.removedDuplicateCount }) }}
            </span>
            <span
              v-if="result.data.stats.ignoredEmptyCount > 0"
              class="px-2 py-0.5 rounded-brand border border-border bg-background"
            >
              {{ t('f103.stats.ignoredEmpty', { count: result.data.stats.ignoredEmptyCount }) }}
            </span>
          </div>
        </div>

        <template v-if="result && result.ok && rawInput.length > 0">
          <textarea
            v-if="outputView === 'kept'"
            :value="deduplicatedOutputText"
            readonly
            rows="13"
            data-testid="f103-output-kept"
            class="input-control font-mono text-xs leading-relaxed flex-1 min-h-[260px] bg-background"
          />
          <textarea
            v-else-if="result.data.removedItems.length > 0"
            :value="removedListText"
            readonly
            rows="13"
            data-testid="f103-output-removed"
            class="input-control font-mono text-xs leading-relaxed flex-1 min-h-[260px] bg-background"
          />
          <div
            v-else
            class="flex-1 min-h-[260px] rounded-brand border border-dashed border-border bg-background p-6 flex items-center justify-center text-center text-sm text-muted"
          >
            {{ t('f103.noRemovedItems') }}
          </div>
        </template>
        <div
          v-else
          class="flex-1 min-h-[260px] rounded-brand border border-dashed border-border bg-background p-6 flex items-center justify-center text-center text-sm text-muted"
        >
          {{ t('tool.noOutputYet') }}
        </div>
      </section>
    </div>
  </ToolWorkspace>
</template>
