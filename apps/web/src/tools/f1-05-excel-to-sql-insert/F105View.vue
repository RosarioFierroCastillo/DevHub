<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { SqlDialect, ToolResult } from '@/core/contracts';
import {
  isExplicitNullToken,
  type EmptyCellPolicy,
  type InferredColumnType,
  type TabularDataset,
} from '@/core/tabular/tabularImporter';
import { useI18n } from '@/i18n/useI18n';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import TabularSourcePanel from '@/components/tool/TabularSourcePanel.vue';
import { ShieldCheck, Table2, Code2 } from '@lucide/vue';
import { f105Manifest } from './manifest';
import {
  buildDefaultInsertColumns,
  DEFAULT_INSERT_BATCH_SIZE,
  DEFAULT_SQL_INSERT_OPTIONS,
  MAX_INSERT_BATCH_SIZE,
  MIN_INSERT_BATCH_SIZE,
  type SqlInsertColumnConfig,
} from './schema';
import { generateSqlInsert } from './engine';
import { F105_SAMPLES } from './samples';

const { t, locale } = useI18n();

const rawText = ref<string>(F105_SAMPLES[0]?.rawText ?? '');
const sourcePanelRef = ref<InstanceType<typeof TabularSourcePanel> | null>(null);
const parsedResult = ref<ToolResult<TabularDataset> | null>(null);

const tableName = ref<string>(DEFAULT_SQL_INSERT_OPTIONS.tableName);
const dialect = ref<SqlDialect>(DEFAULT_SQL_INSERT_OPTIONS.dialect);
const emptyCellPolicy = ref<EmptyCellPolicy>(DEFAULT_SQL_INSERT_OPTIONS.emptyCellPolicy);
const batchSize = ref<number>(DEFAULT_INSERT_BATCH_SIZE);
const wrapInTransaction = ref<boolean>(DEFAULT_SQL_INSERT_OPTIONS.wrapInTransaction);
const columnConfigs = ref<SqlInsertColumnConfig[]>([]);
const sampleIdx = ref<number>(0);

const COLUMN_TYPES: InferredColumnType[] = [
  'text',
  'integer',
  'decimal',
  'boolean',
  'date',
  'timestamp',
  'uuid',
];

const lastHeaderSignature = ref<string>('');

function onParsed(result: ToolResult<TabularDataset> | null): void {
  parsedResult.value = result;
  if (result && result.ok) {
    const incoming = result.data;
    const nextSig = incoming.columns.map((c) => `${c.index}:${c.name}:${c.inferredType}`).join('|');
    if (columnConfigs.value.length !== incoming.columns.length || lastHeaderSignature.value !== nextSig) {
      columnConfigs.value = buildDefaultInsertColumns(incoming);
      lastHeaderSignature.value = nextSig;
    }
  } else if (result === null) {
    columnConfigs.value = [];
    lastHeaderSignature.value = '';
  }
}

watch(
  () => parsedResult.value,
  (res) => {
    if (res && res.ok && columnConfigs.value.length !== res.data.columns.length) {
      columnConfigs.value = buildDefaultInsertColumns(res.data);
    }
  }
);

function setAllColumnsIncluded(included: boolean): void {
  columnConfigs.value = columnConfigs.value.map((col) => ({
    ...col,
    included,
  }));
}

const sqlResult = computed(() => {
  if (!parsedResult.value) return null;
  if (!parsedResult.value.ok) return null;

  return generateSqlInsert(parsedResult.value.data, {
    tableName: tableName.value,
    dialect: dialect.value,
    columns: columnConfigs.value,
    emptyCellPolicy: emptyCellPolicy.value,
    batchSize: Number(batchSize.value),
    wrapInTransaction: wrapInTransaction.value,
    locale: locale.value,
  });
});

const errorMessage = computed<string | null>(() => {
  if (parsedResult.value && !parsedResult.value.ok) {
    return parsedResult.value.message;
  }
  if (sqlResult.value && !sqlResult.value.ok) {
    return sqlResult.value.message;
  }
  return null;
});

const warnings = computed<string[]>(() => {
  const list: string[] = [];
  if (parsedResult.value && parsedResult.value.ok) {
    list.push(...parsedResult.value.warnings);
  }
  if (sqlResult.value && sqlResult.value.ok) {
    list.push(...sqlResult.value.warnings);
  }
  return list;
});

const outputSql = computed<string>(() => {
  if (sqlResult.value && sqlResult.value.ok) {
    return sqlResult.value.data.sql;
  }
  return '';
});

const downloadFileName = computed<string>(() => {
  const base = tableName.value.trim().replace(/[^a-zA-Z0-9_.-]+/g, '_') || 'insert_script';
  return `${base}_insert.sql`;
});

function handleLoadSample(): void {
  sampleIdx.value = (sampleIdx.value + 1) % F105_SAMPLES.length;
  const sample = F105_SAMPLES[sampleIdx.value] ?? F105_SAMPLES[0];
  if (!sample) return;
  sourcePanelRef.value?.clearXlsxFile();
  tableName.value = sample.tableName;
  dialect.value = sample.dialect;
  columnConfigs.value = [];
  rawText.value = sample.rawText;
}

function handleClear(): void {
  sourcePanelRef.value?.clearXlsxFile();
  rawText.value = '';
  columnConfigs.value = [];
  parsedResult.value = null;
}
</script>

<template>
  <ToolWorkspace
    :manifest="f105Manifest"
    :output-text="outputSql"
    :download-file-name="downloadFileName"
    download-mime-type="application/sql;charset=utf-8"
    :warnings="warnings"
    :error-message="errorMessage"
    :current-input-length="rawText.length"
    @load-sample="handleLoadSample"
    @clear="handleClear"
  >
    <template #options>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div class="space-y-1">
          <label for="f105-table-name" class="block text-xs font-medium text-text">
            {{ t('f105.opt.tableName') }}
          </label>
          <input
            id="f105-table-name"
            v-model="tableName"
            type="text"
            data-testid="f105-table-name"
            class="input-control font-mono text-xs"
            placeholder="public.clientes"
          />
        </div>

        <div class="space-y-1">
          <label for="f105-dialect" class="block text-xs font-medium text-text">
            {{ t('f105.opt.dialect') }}
          </label>
          <select
            id="f105-dialect"
            v-model="dialect"
            data-testid="f105-dialect"
            class="input-control text-xs"
          >
            <option value="postgresql">{{ t('f105.opt.dialect.postgresql') }}</option>
            <option value="sqlserver">{{ t('f105.opt.dialect.sqlserver') }}</option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f105-empty-policy" class="block text-xs font-medium text-text">
            {{ t('f105.opt.emptyPolicy') }}
          </label>
          <select
            id="f105-empty-policy"
            v-model="emptyCellPolicy"
            data-testid="f105-empty-policy"
            class="input-control text-xs"
          >
            <option value="null">{{ t('f105.opt.emptyPolicy.null') }}</option>
            <option value="empty-string">{{ t('f105.opt.emptyPolicy.emptyString') }}</option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f105-batch-size" class="block text-xs font-medium text-text">
            {{ t('f105.opt.batchSize') }}
          </label>
          <input
            id="f105-batch-size"
            v-model.number="batchSize"
            type="number"
            :min="MIN_INSERT_BATCH_SIZE"
            :max="MAX_INSERT_BATCH_SIZE"
            data-testid="f105-batch-size"
            class="input-control font-mono text-xs"
          />
        </div>

        <div class="flex items-end pb-1.5">
          <label class="inline-flex items-center gap-2 cursor-pointer text-xs text-text">
            <input
              v-model="wrapInTransaction"
              type="checkbox"
              data-testid="f105-wrap-tx"
              class="rounded-brand border-border"
            />
            <span>{{ t('f105.opt.wrapTx') }}</span>
          </label>
        </div>
      </div>
    </template>

    <div class="space-y-6">
      <!-- Non-execution privacy notice -->
      <div
        class="p-3 rounded-brand border border-border bg-surface flex items-center gap-2.5 text-xs text-muted"
      >
        <ShieldCheck class="w-4 h-4 text-success shrink-0" aria-hidden="true" />
        <span>{{ t('f105.banner.noExec') }}</span>
      </div>

      <!-- 1. Tabular input panel -->
      <section class="panel-card p-5">
        <TabularSourcePanel
          ref="sourcePanelRef"
          v-model="rawText"
          :label="t('f105.input.label')"
          :placeholder="t('f105.input.placeholder')"
          test-id-prefix="f105-src"
          @parsed="onParsed"
        />
      </section>

      <!-- 2. Column configuration table -->
      <section
        v-if="parsedResult && parsedResult.ok && columnConfigs.length > 0"
        class="panel-card p-5 space-y-3"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-text">
            {{ t('f105.columns.title') }}
          </h2>
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="btn-secondary text-xs py-1 px-2.5"
              data-testid="f105-cols-all"
              @click="setAllColumnsIncluded(true)"
            >
              {{ t('f105.columns.selectAll') }}
            </button>
            <button
              type="button"
              class="btn-secondary text-xs py-1 px-2.5"
              data-testid="f105-cols-none"
              @click="setAllColumnsIncluded(false)"
            >
              {{ t('f105.columns.selectNone') }}
            </button>
          </div>
        </div>

        <div class="overflow-x-auto border border-border rounded-brand">
          <table class="w-full text-left text-xs">
            <thead class="bg-background border-b border-border text-muted">
              <tr>
                <th class="py-2 px-3 w-20">{{ t('f105.columns.colInclude') }}</th>
                <th class="py-2 px-3">{{ t('f105.columns.colSource') }}</th>
                <th class="py-2 px-3">{{ t('f105.columns.colTarget') }}</th>
                <th class="py-2 px-3">{{ t('f105.columns.colType') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border bg-surface">
              <tr v-for="(col, idx) in columnConfigs" :key="col.sourceIndex">
                <td class="py-2 px-3">
                  <input
                    v-model="col.included"
                    type="checkbox"
                    :aria-label="`${t('f105.columns.colInclude')} ${parsedResult.data.columns[idx]?.name ?? col.targetName}`"
                    :data-testid="`f105-col-inc-${col.sourceIndex}`"
                    class="rounded-brand border-border"
                  />
                </td>
                <td class="py-2 px-3 font-mono text-muted">
                  {{ parsedResult.data.columns[idx]?.name }}
                </td>
                <td class="py-2 px-3">
                  <input
                    v-model="col.targetName"
                    type="text"
                    :disabled="!col.included"
                    :aria-label="`${t('f105.columns.colTarget')} ${col.sourceIndex + 1}`"
                    :data-testid="`f105-col-name-${col.sourceIndex}`"
                    class="input-control font-mono text-xs py-1"
                  />
                </td>
                <td class="py-2 px-3">
                  <select
                    v-model="col.dataType"
                    :disabled="!col.included"
                    :aria-label="`${t('f105.columns.colType')} ${col.sourceIndex + 1}`"
                    :data-testid="`f105-col-type-${col.sourceIndex}`"
                    class="input-control text-xs py-1"
                  >
                    <option v-for="dt in COLUMN_TYPES" :key="dt" :value="dt">
                      {{ t(`f105.type.${dt}`) }}
                    </option>
                  </select>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- 3. Data preview + 4. SQL Script output -->
      <div
        v-if="sqlResult && sqlResult.ok"
        class="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start"
      >
        <section class="panel-card p-5 space-y-3">
          <div class="flex items-center gap-2">
            <Table2 class="w-4 h-4 text-primary" aria-hidden="true" />
            <h2 class="text-sm font-semibold text-text">
              {{
                t('f105.preview.title', {
                  shown: sqlResult.data.previewRows.length,
                  total: sqlResult.data.rowCount,
                })
              }}
            </h2>
          </div>

          <div class="overflow-x-auto border border-border rounded-brand max-h-96">
            <table class="w-full text-left text-xs" data-testid="f105-preview-table">
              <thead class="bg-background border-b border-border text-muted sticky top-0">
                <tr>
                  <th class="py-2 px-2.5 w-12 font-mono">Fila</th>
                  <th
                    v-for="header in sqlResult.data.previewHeaders"
                    :key="header"
                    class="py-2 px-2.5 font-mono"
                  >
                    {{ header }}
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border bg-surface">
                <tr v-for="pRow in sqlResult.data.previewRows" :key="pRow.rowNumber">
                  <td class="py-1.5 px-2.5 font-mono text-muted">{{ pRow.rowNumber }}</td>
                  <td
                    v-for="(cell, cIdx) in pRow.cells"
                    :key="cIdx"
                    class="py-1.5 px-2.5 font-mono whitespace-nowrap"
                  >
                    <span
                      v-if="cell === ''"
                      class="px-1.5 py-0.5 rounded-brand bg-background border border-border text-muted italic text-[11px]"
                    >
                      {{ t('f105.preview.emptyBadge') }}
                    </span>
                    <span
                      v-else-if="isExplicitNullToken(cell)"
                      class="px-1.5 py-0.5 rounded-brand bg-warning/15 border border-warning/40 text-text font-semibold text-[11px]"
                    >
                      {{ t('f105.preview.nullBadge') }}
                    </span>
                    <span v-else>{{ cell }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section class="panel-card p-5 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <Code2 class="w-4 h-4 text-primary" aria-hidden="true" />
              <h2 class="text-sm font-semibold text-text">
                {{ t('f105.output.title') }}
              </h2>
            </div>
            <span class="text-xs font-mono text-muted">
              {{
                t('f105.output.stats', {
                  rows: sqlResult.data.rowCount,
                  statements: sqlResult.data.statementCount,
                  cols: sqlResult.data.includedColumnNames.length,
                })
              }}
            </span>
          </div>

          <textarea
            :value="outputSql"
            readonly
            rows="15"
            spellcheck="false"
            :aria-label="t('f105.output.title')"
            data-testid="f105-sql-output"
            class="input-control font-mono text-xs leading-relaxed resize-y"
          />
        </section>
      </div>

      <section v-else-if="!errorMessage" class="panel-card p-6 text-center text-sm text-muted">
        {{ t('f105.output.empty') }}
      </section>
    </div>
  </ToolWorkspace>
</template>
