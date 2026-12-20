<script setup lang="ts">
import { computed, ref } from 'vue';
import type { SqlDialect, ToolResult } from '@/core/contracts';
import type { EmptyCellPolicy, TabularDataset } from '@/core/tabular/tabularImporter';
import { useI18n } from '@/i18n/useI18n';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import TabularSourcePanel from '@/components/tool/TabularSourcePanel.vue';
import CodeEditorPanel from '@/components/tool/CodeEditorPanel.vue';
import { f106Manifest } from './manifest';
import {
  buildDefaultUpdateColumns,
  generateSqlUpdate,
  type SqlUpdateColumnConfig,
} from './engine';
import { F106_SAMPLE_TSV } from './samples';

const { t } = useI18n();

const rawText = ref('');
const tableName = ref('public.productos');
const dialect = ref<SqlDialect>('postgresql');
const emptyCellPolicy = ref<EmptyCellPolicy>('null');
const wrapInTransaction = ref(true);
const parsedResult = ref<ToolResult<TabularDataset> | null>(null);
const columns = ref<SqlUpdateColumnConfig[]>([]);
const sourcePanelRef = ref<InstanceType<typeof TabularSourcePanel> | null>(null);

const lastHeaderSignature = ref('');

function onParsed(res: ToolResult<TabularDataset> | null): void {
  parsedResult.value = res;
  if (res && res.ok) {
    const nextSig = res.data.columns.map((c) => `${c.index}:${c.name}:${c.inferredType}`).join('|');
    if (columns.value.length !== res.data.columns.length || lastHeaderSignature.value !== nextSig) {
      columns.value = buildDefaultUpdateColumns(res.data);
      lastHeaderSignature.value = nextSig;
    }
  } else if (res === null) {
    columns.value = [];
    lastHeaderSignature.value = '';
  }
}

const updateResult = computed(() => {
  if (!parsedResult.value) return null;
  if (!parsedResult.value.ok) return parsedResult.value;
  return generateSqlUpdate(parsedResult.value.data, {
    tableName: tableName.value,
    dialect: dialect.value,
    columns: columns.value,
    emptyCellPolicy: emptyCellPolicy.value,
    wrapInTransaction: wrapInTransaction.value,
  });
});

const sqlOutput = computed(() =>
  updateResult.value && updateResult.value.ok ? updateResult.value.data.sql : ''
);
const errorMessage = computed(() =>
  updateResult.value && !updateResult.value.ok ? updateResult.value.message : null
);
const warnings = computed(() => {
  const list: string[] = [];
  if (parsedResult.value && parsedResult.value.ok) list.push(...parsedResult.value.warnings);
  if (updateResult.value && updateResult.value.ok) list.push(...updateResult.value.warnings);
  return list;
});

function loadSample(): void {
  sourcePanelRef.value?.clearXlsxFile();
  columns.value = [];
  rawText.value = F106_SAMPLE_TSV;
}

function clearAll(): void {
  sourcePanelRef.value?.clearXlsxFile();
  rawText.value = '';
  columns.value = [];
  parsedResult.value = null;
}
</script>

<template>
  <ToolWorkspace
    :manifest="f106Manifest"
    :output-text="sqlOutput"
    download-file-name="update-script.sql"
    :warnings="warnings"
    :error-message="errorMessage"
    :current-input-length="rawText.length"
    @load-sample="loadSample"
    @clear="clearAll"
  >
    <template #options>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="space-y-1">
          <label for="f106-table" class="block text-xs font-medium text-muted">
            {{ t('f106.tableName') }}
          </label>
          <input
            id="f106-table"
            v-model="tableName"
            type="text"
            data-testid="f106-table"
            class="input-control font-mono text-xs"
          />
        </div>

        <div class="space-y-1">
          <label for="f106-dialect" class="block text-xs font-medium text-muted">
            {{ t('f106.dialect') }}
          </label>
          <select id="f106-dialect" v-model="dialect" class="input-control text-xs">
            <option value="postgresql">PostgreSQL</option>
            <option value="sqlserver">SQL Server</option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f106-empty" class="block text-xs font-medium text-muted">
            {{ t('f106.emptyPolicy') }}
          </label>
          <select id="f106-empty" v-model="emptyCellPolicy" class="input-control text-xs">
            <option value="null">{{ t('f106.emptyAsNull') }}</option>
            <option value="empty-string">{{ t('f106.emptyAsString') }}</option>
          </select>
        </div>

        <label class="inline-flex items-center gap-2 cursor-pointer pt-4">
          <input v-model="wrapInTransaction" type="checkbox" class="rounded-brand" />
          <span class="text-xs text-text">{{ t('f106.wrapTx') }}</span>
        </label>
      </div>
    </template>

    <div class="panel-card p-4">
      <TabularSourcePanel
        ref="sourcePanelRef"
        v-model="rawText"
        :label="t('f106.inputLabel')"
        test-id-prefix="f106-src"
        @parsed="onParsed"
      />
    </div>

    <section v-if="columns.length > 0" class="panel-card p-4 space-y-3">
      <h3 class="text-xs font-semibold uppercase tracking-wider text-muted">
        {{ t('f106.colMapping') }}
      </h3>
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        <div
          v-for="col in columns"
          :key="col.sourceIndex"
          class="p-3 rounded-brand border border-border bg-background space-y-2 text-xs"
        >
          <input
            v-model="col.targetName"
            type="text"
            class="input-control font-mono text-xs py-1"
            :aria-label="`Columna ${col.sourceIndex + 1}`"
          />
          <div class="grid grid-cols-2 gap-2">
            <select
              v-model="col.role"
              :data-testid="`f106-role-${col.sourceIndex}`"
              class="input-control text-xs py-1"
            >
              <option value="key">{{ t('f106.roleKey') }}</option>
              <option value="set">{{ t('f106.roleSet') }}</option>
              <option value="ignore">{{ t('f106.roleIgnore') }}</option>
            </select>
            <select v-model="col.dataType" class="input-control text-xs py-1">
              <option value="text">text</option>
              <option value="integer">integer</option>
              <option value="decimal">decimal</option>
              <option value="boolean">boolean</option>
              <option value="date">date</option>
              <option value="timestamp">timestamp</option>
              <option value="uuid">uuid</option>
            </select>
          </div>
        </div>
      </div>
    </section>

    <div v-if="sqlOutput" class="panel-card p-4 space-y-2">
      <span class="block text-xs font-semibold text-text">{{ t('f106.outputLabel') }}</span>
      <CodeEditorPanel
        :model-value="sqlOutput"
        language="sql"
        :readonly="true"
        :rows="12"
        :aria-label="t('f106.outputLabel')"
        test-id="f106-output"
      />
    </div>
  </ToolWorkspace>
</template>
