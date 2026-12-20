<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useI18n } from '@/i18n/useI18n';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import CodeEditorPanel from '@/components/tool/CodeEditorPanel.vue';
import { f109Manifest } from './manifest';
import { DEFAULT_SQL_FORMATTER_OPTIONS, type SqlFormatterOptions } from './schema';
import { formatSql } from './engine';
import { F109_SAMPLE_SQL } from './samples';

const { t } = useI18n();

const sqlInput = ref('');
const options = reactive<SqlFormatterOptions>({ ...DEFAULT_SQL_FORMATTER_OPTIONS });

const result = computed(() => (sqlInput.value.trim() ? formatSql(sqlInput.value, options) : null));
const outputSql = computed(() => (result.value && result.value.ok ? result.value.data.formattedSql : ''));
const errorMessage = computed(() => (result.value && !result.value.ok ? result.value.message : null));
const warnings = computed(() => (result.value && result.value.ok ? result.value.warnings : []));

function onIndentChange(ev: Event): void {
  const val = (ev.target as HTMLSelectElement).value;
  options.indent = val === 'tab' ? 'tab' : val === '4' ? 4 : 2;
}

function loadSample(): void {
  sqlInput.value = F109_SAMPLE_SQL;
}

function clearAll(): void {
  sqlInput.value = '';
}
</script>

<template>
  <ToolWorkspace
    :manifest="f109Manifest"
    :output-text="outputSql"
    download-file-name="formatted.sql"
    :warnings="warnings"
    :error-message="errorMessage"
    :current-input-length="sqlInput.length"
    @load-sample="loadSample"
    @clear="clearAll"
  >
    <template #options>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="space-y-1">
          <label for="f109-dialect" class="block text-xs font-medium text-muted">
            {{ t('f109.dialect') }}
          </label>
          <select
            id="f109-dialect"
            v-model="options.dialect"
            data-testid="f109-dialect"
            class="input-control text-xs"
          >
            <option value="postgresql">PostgreSQL</option>
            <option value="sqlserver">SQL Server (T-SQL)</option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f109-indent" class="block text-xs font-medium text-muted">
            {{ t('f109.indent') }}
          </label>
          <select
            id="f109-indent"
            :value="String(options.indent)"
            class="input-control text-xs"
            @change="onIndentChange"
          >
            <option value="2">{{ t('f109.indent2') }}</option>
            <option value="4">{{ t('f109.indent4') }}</option>
            <option value="tab">{{ t('f109.indentTab') }}</option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f109-case" class="block text-xs font-medium text-muted">
            {{ t('f109.keywordCase') }}
          </label>
          <select id="f109-case" v-model="options.keywordCase" class="input-control text-xs">
            <option value="upper">{{ t('f109.caseUpper') }}</option>
            <option value="lower">{{ t('f109.caseLower') }}</option>
            <option value="preserve">{{ t('f109.casePreserve') }}</option>
          </select>
        </div>

        <label class="inline-flex items-center gap-2 cursor-pointer pt-4">
          <input v-model="options.compactMode" type="checkbox" class="rounded-brand" />
          <span class="text-xs text-text">{{ t('f109.compact') }}</span>
        </label>
      </div>
    </template>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div class="panel-card p-4 space-y-2">
        <span class="block text-xs font-semibold text-text">{{ t('f109.inputLabel') }}</span>
        <CodeEditorPanel
          v-model="sqlInput"
          language="sql"
          :rows="12"
          :aria-label="t('f109.inputLabel')"
          test-id="f109-input"
        />
      </div>

      <div class="panel-card p-4 space-y-2">
        <span class="block text-xs font-semibold text-text">{{ t('f109.outputLabel') }}</span>
        <CodeEditorPanel
          :model-value="outputSql"
          language="sql"
          :readonly="true"
          :rows="12"
          :aria-label="t('f109.outputLabel')"
          test-id="f109-output"
        />
      </div>
    </div>
  </ToolWorkspace>
</template>
