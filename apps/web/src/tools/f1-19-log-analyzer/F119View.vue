<script setup lang="ts">
import { computed, ref } from 'vue';
import { LIMITS } from '@/core/limits';
import { useI18n } from '@/i18n/useI18n';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import { f119Manifest } from './manifest';
import { ALL_LOG_LEVELS, analyzeLogs, type LogLevel } from './engine';
import { F119_SAMPLE_LOGS } from './samples';
import { Upload } from '@lucide/vue';

const { t } = useI18n();

const logText = ref('');
const selectedLevels = ref<LogLevel[]>([...ALL_LOG_LEVELS]);
const sourceQuery = ref('');
const messageQuery = ref('');
const exportFormat = ref<'csv' | 'json'>('csv');

const result = computed(() =>
  logText.value.trim()
    ? analyzeLogs(logText.value, {
        levels: selectedLevels.value,
        sourceQuery: sourceQuery.value,
        messageQuery: messageQuery.value,
      })
    : null
);

const errorMessage = computed(() => (result.value && !result.value.ok ? result.value.message : null));
const warnings = computed(() => (result.value && result.value.ok ? result.value.warnings : []));
const exportOutput = computed(() => {
  if (!result.value || !result.value.ok) return '';
  return exportFormat.value === 'csv' ? result.value.data.exportCsv : result.value.data.exportJson;
});

function toggleLevel(lvl: LogLevel): void {
  const idx = selectedLevels.value.indexOf(lvl);
  if (idx >= 0) selectedLevels.value.splice(idx, 1);
  else selectedLevels.value.push(lvl);
}

async function onFileUpload(ev: Event): Promise<void> {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file || file.size > LIMITS.MAX_TEXT_BYTES) return;
  logText.value = await file.text();
}

function loadSample(): void {
  logText.value = F119_SAMPLE_LOGS;
  selectedLevels.value = [...ALL_LOG_LEVELS];
  sourceQuery.value = '';
  messageQuery.value = '';
}

function clearAll(): void {
  logText.value = '';
  sourceQuery.value = '';
  messageQuery.value = '';
}
</script>

<template>
  <ToolWorkspace
    :manifest="f119Manifest"
    :output-text="exportOutput"
    :download-file-name="exportFormat === 'csv' ? 'analisis-logs.csv' : 'analisis-logs.json'"
    :warnings="warnings"
    :error-message="errorMessage"
    :current-input-length="logText.length"
    @load-sample="loadSample"
    @clear="clearAll"
  >
    <template #options>
      <div class="space-y-3">
        <div class="flex flex-wrap gap-2">
          <button
            v-for="lvl in ALL_LOG_LEVELS"
            :key="lvl"
            type="button"
            class="px-2.5 py-1 text-xs font-mono rounded-brand border transition-colors"
            :class="
              selectedLevels.includes(lvl)
                ? 'bg-primary text-background border-primary font-semibold'
                : 'bg-background text-muted border-border'
            "
            @click="toggleLevel(lvl)"
          >
            {{ lvl }}
            <span v-if="result && result.ok">({{ result.data.countsByLevel[lvl] }})</span>
          </button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            v-model="sourceQuery"
            type="search"
            :placeholder="t('f119.filterSource')"
            :aria-label="t('f119.filterSource')"
            class="input-control text-xs"
          />
          <input
            v-model="messageQuery"
            type="search"
            data-testid="f119-msg-filter"
            :placeholder="t('f119.filterMessage')"
            :aria-label="t('f119.filterMessage')"
            class="input-control text-xs"
          />
          <select
            v-model="exportFormat"
            :aria-label="t('f119.exportFormat')"
            class="input-control text-xs"
          >
            <option value="csv">CSV</option>
            <option value="json">JSON</option>
          </select>
        </div>
      </div>
    </template>

    <div class="panel-card p-4 space-y-2">
      <div class="flex items-center justify-between gap-2">
        <label for="f119-textarea" class="text-xs font-semibold text-text">
          {{ t('f119.inputLabel') }}
        </label>
        <label class="btn-secondary text-xs py-1 px-2.5 cursor-pointer">
          <Upload class="w-3.5 h-3.5" aria-hidden="true" />
          <span>{{ t('f119.uploadLog') }}</span>
          <input type="file" accept=".log,.txt,.jsonl" class="sr-only" @change="onFileUpload" />
        </label>
      </div>
      <textarea
        id="f119-textarea"
        v-model="logText"
        rows="7"
        spellcheck="false"
        data-testid="f119-textarea"
        class="input-control font-mono text-xs resize-y"
      />
    </div>

    <section v-if="result && result.ok" class="space-y-4">
      <div class="panel-card p-4 space-y-2">
        <h3 class="text-xs font-semibold uppercase text-muted">{{ t('f119.groupedTitle') }}</h3>
        <div class="space-y-1.5 font-mono text-xs">
          <div
            v-for="(grp, idx) in result.data.groupedMessages.slice(0, 20)"
            :key="idx"
            class="flex items-center justify-between gap-3 p-2 rounded-brand bg-background border border-border"
          >
            <div class="truncate">
              <span class="font-bold text-primary mr-2">[{{ grp.level }}]</span>
              <span class="text-text">{{ grp.signature }}</span>
            </div>
            <span class="shrink-0 px-2 py-0.5 rounded-brand bg-surface border border-border font-semibold">
              ×{{ grp.count }}
            </span>
          </div>
        </div>
      </div>

      <div class="panel-card p-4 space-y-2">
        <h3 class="text-xs font-semibold uppercase text-muted">
          {{
            t('f119.linesTitle', {
              shown: result.data.filteredEntries.length,
              total: result.data.totalLines,
            })
          }}
        </h3>
        <div class="overflow-x-auto max-h-80">
          <table class="w-full text-left text-xs font-mono border-collapse" data-testid="f119-table">
            <tbody class="divide-y divide-border">
              <tr v-for="entry in result.data.filteredEntries.slice(0, 250)" :key="entry.lineNumber">
                <td class="py-1.5 pr-3 text-muted">{{ entry.lineNumber }}</td>
                <td class="py-1.5 pr-3 font-semibold" :class="entry.level === 'ERROR' || entry.level === 'FATAL' ? 'text-danger' : entry.level === 'WARN' ? 'text-warning' : 'text-primary'">
                  {{ entry.level }}
                </td>
                <td class="py-1.5 pr-3 text-muted whitespace-nowrap">{{ entry.timestamp ?? '—' }}</td>
                <td class="py-1.5 pr-3 text-accent whitespace-nowrap">{{ entry.source ?? '—' }}</td>
                <td class="py-1.5 text-text">{{ entry.message }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  </ToolWorkspace>
</template>
