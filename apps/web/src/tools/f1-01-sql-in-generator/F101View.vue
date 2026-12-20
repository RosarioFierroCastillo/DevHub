<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import { formatBytes } from '@/core/limits';
import { useI18n } from '@/i18n/useI18n';
import { Play } from '@lucide/vue';
import { f101Manifest } from './manifest';
import { DEFAULT_SQL_IN_OPTIONS, generateSqlIn, type SqlInOptions } from './engine';
import { F101_SAMPLES } from './samples';

const { t } = useI18n();

const rawInput = ref('');
const hasExecuted = ref(false);
const sampleIndex = ref(0);

const options = reactive<SqlInOptions>({
  ...DEFAULT_SQL_IN_OPTIONS,
});

const result = computed(() => {
  if (!hasExecuted.value && rawInput.value.trim().length === 0) {
    return null;
  }
  return generateSqlIn(rawInput.value, options);
});

function runNow(): void {
  hasExecuted.value = true;
}

function loadSample(): void {
  const sample = F101_SAMPLES[sampleIndex.value % F101_SAMPLES.length] ?? F101_SAMPLES[0];
  if (!sample) return;
  rawInput.value = sample.input;
  Object.assign(options, DEFAULT_SQL_IN_OPTIONS, sample.options);
  hasExecuted.value = true;
  sampleIndex.value = (sampleIndex.value + 1) % F101_SAMPLES.length;
}

function clearAll(): void {
  rawInput.value = '';
  hasExecuted.value = false;
}

const errorMessage = computed<string | null>(() => {
  if (!result.value || result.value.ok) return null;
  const { code, details, message } = result.value;
  const rec = (typeof details === 'object' && details !== null ? details : {}) as Record<
    string,
    unknown
  >;

  if (code === 'INPUT_TOO_LARGE') {
    return t('f101.err.INPUT_TOO_LARGE', {
      bytes: formatBytes(Number(rec.bytes ?? 0)),
      maxBytes: formatBytes(Number(rec.maxBytes ?? 0)),
    });
  }
  if (code === 'TOO_MANY_ITEMS') {
    return t('f101.err.TOO_MANY_ITEMS', {
      count: Number(rec.count ?? 0),
      maxItems: Number(rec.maxItems ?? 0),
    });
  }
  if (code === 'INVALID_NUMERIC_VALUES') {
    return t('f101.err.INVALID_NUMERIC_VALUES', {
      count: Number(rec.count ?? 0),
      preview: String(rec.preview ?? ''),
    });
  }
  const key = `f101.err.${code}`;
  const translated = t(key);
  return translated !== key ? translated : message;
});

const localizedWarnings = computed<string[]>(() => {
  if (!result.value || !result.value.ok) return [];
  return result.value.data.warningItems.map((item) =>
    t(`f101.warn.${item.code}`, item.params)
  );
});

const outputSql = computed(() => (result.value && result.value.ok ? result.value.data.sql : ''));
</script>

<template>
  <ToolWorkspace
    :manifest="f101Manifest"
    :output-text="outputSql"
    download-file-name="clausula-in.sql"
    download-mime-type="application/sql;charset=utf-8"
    :warnings="localizedWarnings"
    :error-message="errorMessage"
    :current-input-length="rawInput.length"
    show-sensitive-notice
    @load-sample="loadSample"
    @clear="clearAll"
  >
    <template #options>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div class="space-y-1">
          <label for="f101-value-mode" class="block text-xs font-medium text-text">
            {{ t('f101.opt.valueMode') }}
          </label>
          <select
            id="f101-value-mode"
            v-model="options.valueMode"
            data-testid="f101-value-mode"
            class="input-control"
          >
            <option value="text">{{ t('f101.opt.valueMode.text') }}</option>
            <option value="numeric">{{ t('f101.opt.valueMode.numeric') }}</option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f101-operator" class="block text-xs font-medium text-text">
            {{ t('f101.opt.operator') }}
          </label>
          <select
            id="f101-operator"
            v-model="options.operator"
            data-testid="f101-operator"
            class="input-control"
          >
            <option value="IN">IN</option>
            <option value="NOT IN">NOT IN</option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f101-delimiter" class="block text-xs font-medium text-text">
            {{ t('f101.opt.delimiter') }}
          </label>
          <select
            id="f101-delimiter"
            v-model="options.delimiter"
            data-testid="f101-delimiter"
            class="input-control"
          >
            <option value="auto">{{ t('f101.opt.delimiter.auto') }}</option>
            <option value="newline">{{ t('f101.opt.delimiter.newline') }}</option>
            <option value="comma">{{ t('f101.opt.delimiter.comma') }}</option>
            <option value="semicolon">{{ t('f101.opt.delimiter.semicolon') }}</option>
            <option value="tab">{{ t('f101.opt.delimiter.tab') }}</option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f101-column-name" class="block text-xs font-medium text-text">
            {{ t('f101.opt.columnName') }}
          </label>
          <input
            id="f101-column-name"
            v-model="options.columnName"
            type="text"
            data-testid="f101-column-name"
            class="input-control font-mono"
            :placeholder="t('f101.opt.columnPlaceholder')"
          />
        </div>

        <div class="space-y-1">
          <label for="f101-dialect" class="block text-xs font-medium text-text">
            {{ t('f101.opt.dialect') }}
          </label>
          <select
            id="f101-dialect"
            v-model="options.dialect"
            data-testid="f101-dialect"
            class="input-control"
          >
            <option value="postgresql">{{ t('f101.opt.dialect.postgresql') }}</option>
            <option value="sqlserver">{{ t('f101.opt.dialect.sqlserver') }}</option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f101-quote-id" class="block text-xs font-medium text-text">
            {{ t('f101.opt.quoteIdentifiers') }}
          </label>
          <select
            id="f101-quote-id"
            v-model="options.quoteIdentifiers"
            data-testid="f101-quote-id"
            class="input-control"
          >
            <option value="auto">{{ t('f101.opt.quoteIdentifiers.auto') }}</option>
            <option value="always">{{ t('f101.opt.quoteIdentifiers.always') }}</option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f101-sort-order" class="block text-xs font-medium text-text">
            {{ t('f101.opt.sortOrder') }}
          </label>
          <select
            id="f101-sort-order"
            v-model="options.sortOrder"
            data-testid="f101-sort-order"
            class="input-control"
          >
            <option value="preserve">{{ t('f101.opt.sortOrder.preserve') }}</option>
            <option value="asc">{{ t('f101.opt.sortOrder.asc') }}</option>
            <option value="desc">{{ t('f101.opt.sortOrder.desc') }}</option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f101-null-handling" class="block text-xs font-medium text-text">
            {{ t('f101.opt.nullHandling') }}
          </label>
          <select
            id="f101-null-handling"
            v-model="options.nullHandling"
            data-testid="f101-null-handling"
            class="input-control"
          >
            <option value="detect_warn">{{ t('f101.opt.nullHandling.detect_warn') }}</option>
            <option value="emit_is_null">{{ t('f101.opt.nullHandling.emit_is_null') }}</option>
            <option value="treat_as_literal">{{ t('f101.opt.nullHandling.treat_as_literal') }}</option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f101-items-per-line" class="block text-xs font-medium text-text">
            {{ t('f101.opt.itemsPerLine') }}
          </label>
          <select
            id="f101-items-per-line"
            v-model.number="options.itemsPerLine"
            data-testid="f101-items-per-line"
            class="input-control"
          >
            <option :value="0">{{ t('f101.opt.itemsPerLine.single') }}</option>
            <option :value="1">{{ t('f101.opt.itemsPerLine.one') }}</option>
            <option :value="5">{{ t('f101.opt.itemsPerLine.five') }}</option>
            <option :value="10">{{ t('f101.opt.itemsPerLine.ten') }}</option>
          </select>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-5 pt-2 border-t border-border text-sm text-text">
        <label class="inline-flex items-center gap-2 cursor-pointer">
          <input
            v-model="options.deduplicate"
            type="checkbox"
            data-testid="f101-deduplicate"
            class="rounded-brand border-border text-primary"
          />
          <span>{{ t('f101.opt.deduplicate') }}</span>
        </label>

        <label class="inline-flex items-center gap-2 cursor-pointer">
          <input
            v-model="options.trimItems"
            type="checkbox"
            data-testid="f101-trim"
            class="rounded-brand border-border text-primary"
          />
          <span>{{ t('f101.opt.trimItems') }}</span>
        </label>

        <label class="inline-flex items-center gap-2 cursor-pointer">
          <input
            v-model="options.ignoreEmpty"
            type="checkbox"
            data-testid="f101-ignore-empty"
            class="rounded-brand border-border text-primary"
          />
          <span>{{ t('f101.opt.ignoreEmpty') }}</span>
        </label>
      </div>
    </template>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <section class="panel-card p-5 space-y-3 flex flex-col">
        <div class="flex items-center justify-between gap-2">
          <label for="f101-input" class="text-sm font-semibold text-text">
            {{ t('f101.inputLabel') }}
          </label>
          <button
            type="button"
            class="btn-primary text-xs"
            data-testid="f101-btn-execute"
            @click="runNow"
          >
            <Play class="w-3.5 h-3.5" aria-hidden="true" />
            <span>{{ t('tool.execute') }}</span>
          </button>
        </div>

        <textarea
          id="f101-input"
          v-model="rawInput"
          rows="13"
          data-testid="f101-input"
          class="input-control font-mono text-xs leading-relaxed flex-1 min-h-[260px]"
          :placeholder="t('f101.inputPlaceholder')"
        />
      </section>

      <section class="panel-card p-5 space-y-3 flex flex-col">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <label for="f101-output" class="text-sm font-semibold text-text">
            {{ t('f101.outputLabel') }}
          </label>
          <div
            v-if="result && result.ok"
            data-testid="f101-stats"
            class="flex flex-wrap items-center gap-2 text-xs text-muted"
          >
            <span class="px-2 py-0.5 rounded-brand border border-border bg-background">
              {{ t('f101.stats.parsed', { count: result.data.totalParsedCount }) }}
            </span>
            <span class="px-2 py-0.5 rounded-brand border border-border bg-background">
              {{ t('f101.stats.unique', { count: result.data.uniqueValueCount }) }}
            </span>
            <span class="px-2 py-0.5 rounded-brand border border-border bg-background">
              {{ t('f101.stats.duplicates', { count: result.data.duplicatesRemovedCount }) }}
            </span>
            <span class="px-2 py-0.5 rounded-brand border border-border bg-background font-medium text-text">
              {{ t('f101.stats.emitted', { count: result.data.finalItemCount }) }}
            </span>
          </div>
        </div>

        <textarea
          v-if="outputSql"
          id="f101-output"
          :value="outputSql"
          readonly
          rows="13"
          data-testid="f101-output"
          class="input-control font-mono text-xs leading-relaxed flex-1 min-h-[260px] bg-background"
        />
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
