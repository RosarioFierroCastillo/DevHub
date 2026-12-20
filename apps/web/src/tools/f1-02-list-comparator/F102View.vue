<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import { formatBytes } from '@/core/limits';
import { copyTextToClipboard, downloadBlob } from '@/core/security';
import { useI18n } from '@/i18n/useI18n';
import { Check, Copy, Download, Play } from '@lucide/vue';
import { f102Manifest } from './manifest';
import {
  compareLists,
  DEFAULT_LIST_COMPARATOR_OPTIONS,
  type ListComparatorOptions,
} from './engine';
import { F102_SAMPLE } from './samples';

type ResultTab = 'common' | 'onlyA' | 'onlyB' | 'union' | 'duplicatesA' | 'duplicatesB';

const { t } = useI18n();

const listA = ref('');
const listB = ref('');
const activeTab = ref<ResultTab>('common');
const tabCopied = ref(false);

const options = reactive<ListComparatorOptions>({
  ...DEFAULT_LIST_COMPARATOR_OPTIONS,
});

const hasAnyInput = computed(
  () => listA.value.length > 0 || listB.value.length > 0
);
const forceRun = ref(false);

const result = computed(() => {
  if (!hasAnyInput.value && !forceRun.value) {
    return null;
  }
  return compareLists({ listA: listA.value, listB: listB.value }, options);
});

function runNow(): void {
  forceRun.value = true;
}

function loadSample(): void {
  listA.value = F102_SAMPLE.input.listA;
  listB.value = F102_SAMPLE.input.listB;
  Object.assign(options, DEFAULT_LIST_COMPARATOR_OPTIONS, F102_SAMPLE.options);
  forceRun.value = true;
}

function clearAll(): void {
  listA.value = '';
  listB.value = '';
  forceRun.value = false;
}

const errorMessage = computed<string | null>(() => {
  if (!result.value || result.value.ok) return null;
  const { code, details, message } = result.value;
  const rec = (typeof details === 'object' && details !== null ? details : {}) as Record<
    string,
    unknown
  >;

  if (code === 'LIST_A_TOO_LARGE' || code === 'LIST_B_TOO_LARGE') {
    return t(`f102.err.${code}`, {
      bytes: formatBytes(Number(rec.bytes ?? 0)),
      maxBytes: formatBytes(Number(rec.maxBytes ?? 0)),
    });
  }
  if (code === 'TOO_MANY_ITEMS_A' || code === 'TOO_MANY_ITEMS_B') {
    return t(`f102.err.${code}`, {
      maxItems: Number(rec.maxItems ?? 0),
    });
  }
  return message;
});

const tabs = computed<Array<{ id: ResultTab; label: string; count: number; fileName: string }>>(
  () => {
    const counts = result.value && result.value.ok ? result.value.data.counts : null;
    return [
      {
        id: 'common',
        label: t('f102.tab.common'),
        count: counts?.commonCount ?? 0,
        fileName: 'comunes-a-y-b.txt',
      },
      {
        id: 'onlyA',
        label: t('f102.tab.onlyA'),
        count: counts?.onlyACount ?? 0,
        fileName: 'solo-en-a.txt',
      },
      {
        id: 'onlyB',
        label: t('f102.tab.onlyB'),
        count: counts?.onlyBCount ?? 0,
        fileName: 'solo-en-b.txt',
      },
      {
        id: 'union',
        label: t('f102.tab.union'),
        count: counts?.unionCount ?? 0,
        fileName: 'union-a-b.txt',
      },
      {
        id: 'duplicatesA',
        label: t('f102.tab.duplicatesA'),
        count: counts?.duplicateDistinctA ?? 0,
        fileName: 'duplicados-en-a.txt',
      },
      {
        id: 'duplicatesB',
        label: t('f102.tab.duplicatesB'),
        count: counts?.duplicateDistinctB ?? 0,
        fileName: 'duplicados-en-b.txt',
      },
    ];
  }
);

const activeTabLines = computed<string[]>(() => {
  if (!result.value || !result.value.ok) return [];
  const data = result.value.data;
  switch (activeTab.value) {
    case 'common':
      return data.common;
    case 'onlyA':
      return data.onlyA;
    case 'onlyB':
      return data.onlyB;
    case 'union':
      return data.union;
    case 'duplicatesA':
      return data.duplicatesA.map((d) =>
        t('f102.duplicateOccurrence', { value: d.value, count: d.count })
      );
    case 'duplicatesB':
      return data.duplicatesB.map((d) =>
        t('f102.duplicateOccurrence', { value: d.value, count: d.count })
      );
    default:
      return [];
  }
});

const activeTabText = computed(() => activeTabLines.value.join('\n'));
const activeFileName = computed(
  () => tabs.value.find((tab) => tab.id === activeTab.value)?.fileName ?? 'comparacion.txt'
);

async function copyActiveTab(): Promise<void> {
  if (!activeTabText.value) return;
  const copied = await copyTextToClipboard(activeTabText.value);
  if (copied) {
    tabCopied.value = true;
    setTimeout(() => {
      tabCopied.value = false;
    }, 1800);
  }
}

function downloadActiveTab(): void {
  if (!activeTabText.value) return;
  downloadBlob(activeTabText.value, activeFileName.value, 'text/plain;charset=utf-8');
}
</script>

<template>
  <ToolWorkspace
    :manifest="f102Manifest"
    :output-text="activeTabText"
    :download-file-name="activeFileName"
    :error-message="errorMessage"
    :current-input-length="listA.length + listB.length"
    @load-sample="loadSample"
    @clear="clearAll"
  >
    <template #options>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="space-y-1">
          <label for="f102-delimiter" class="block text-xs font-medium text-text">
            {{ t('f102.opt.delimiter') }}
          </label>
          <select
            id="f102-delimiter"
            v-model="options.delimiter"
            data-testid="f102-delimiter"
            class="input-control"
          >
            <option value="newline">{{ t('f102.opt.delimiter.newline') }}</option>
            <option value="comma">{{ t('f102.opt.delimiter.comma') }}</option>
            <option value="semicolon">{{ t('f102.opt.delimiter.semicolon') }}</option>
            <option value="tab">{{ t('f102.opt.delimiter.tab') }}</option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f102-sort-order" class="block text-xs font-medium text-text">
            {{ t('f102.opt.sortOrder') }}
          </label>
          <select
            id="f102-sort-order"
            v-model="options.sortOrder"
            data-testid="f102-sort-order"
            class="input-control"
          >
            <option value="preserve">{{ t('f102.opt.sortOrder.preserve') }}</option>
            <option value="asc">{{ t('f102.opt.sortOrder.asc') }}</option>
            <option value="desc">{{ t('f102.opt.sortOrder.desc') }}</option>
          </select>
        </div>

        <div class="sm:col-span-2 flex flex-wrap items-center gap-5 pt-4 text-sm text-text">
          <label class="inline-flex items-center gap-2 cursor-pointer">
            <input
              v-model="options.trimWhitespace"
              type="checkbox"
              data-testid="f102-trim"
              class="rounded-brand border-border text-primary"
            />
            <span>{{ t('f102.opt.trimWhitespace') }}</span>
          </label>

          <label class="inline-flex items-center gap-2 cursor-pointer">
            <input
              v-model="options.caseSensitive"
              type="checkbox"
              data-testid="f102-case-sensitive"
              class="rounded-brand border-border text-primary"
            />
            <span>{{ t('f102.opt.caseSensitive') }}</span>
          </label>

          <label class="inline-flex items-center gap-2 cursor-pointer">
            <input
              v-model="options.ignoreEmptyLines"
              type="checkbox"
              data-testid="f102-ignore-empty"
              class="rounded-brand border-border text-primary"
            />
            <span>{{ t('f102.opt.ignoreEmptyLines') }}</span>
          </label>
        </div>
      </div>
    </template>

    <!-- Inputs A and B -->
    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
      <section class="panel-card p-5 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <label for="f102-list-a" class="text-sm font-semibold text-text">
            {{ t('f102.listALabel') }}
          </label>
          <span
            v-if="result && result.ok"
            data-testid="f102-summary-a"
            class="text-xs text-muted"
          >
            {{
              t('f102.kpi.listASummary', {
                total: result.data.counts.totalA,
                unique: result.data.counts.uniqueA,
                dups: result.data.counts.duplicateDistinctA,
              })
            }}
          </span>
        </div>
        <textarea
          id="f102-list-a"
          v-model="listA"
          rows="9"
          data-testid="f102-list-a"
          class="input-control font-mono text-xs leading-relaxed"
          :placeholder="t('f102.listAPlaceholder')"
        />
      </section>

      <section class="panel-card p-5 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <label for="f102-list-b" class="text-sm font-semibold text-text">
            {{ t('f102.listBLabel') }}
          </label>
          <span
            v-if="result && result.ok"
            data-testid="f102-summary-b"
            class="text-xs text-muted"
          >
            {{
              t('f102.kpi.listBSummary', {
                total: result.data.counts.totalB,
                unique: result.data.counts.uniqueB,
                dups: result.data.counts.duplicateDistinctB,
              })
            }}
          </span>
        </div>
        <textarea
          id="f102-list-b"
          v-model="listB"
          rows="9"
          data-testid="f102-list-b"
          class="input-control font-mono text-xs leading-relaxed"
          :placeholder="t('f102.listBPlaceholder')"
        />
      </section>
    </div>

    <div class="flex justify-end">
      <button
        type="button"
        class="btn-primary text-xs"
        data-testid="f102-btn-execute"
        @click="runNow"
      >
        <Play class="w-3.5 h-3.5" aria-hidden="true" />
        <span>{{ t('tool.execute') }}</span>
      </button>
    </div>

    <!-- Results tabs -->
    <section v-if="result && result.ok" class="panel-card p-5 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div role="tablist" class="flex flex-wrap gap-2">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            role="tab"
            :aria-selected="activeTab === tab.id"
            :data-testid="`f102-tab-${tab.id}`"
            class="px-3 py-1.5 text-xs font-medium rounded-brand border transition-colors inline-flex items-center gap-1.5"
            :class="
              activeTab === tab.id
                ? 'bg-primary text-background border-primary'
                : 'bg-background text-text border-border hover:border-primary'
            "
            @click="activeTab = tab.id"
          >
            <span>{{ tab.label }}</span>
            <span
              class="px-1.5 py-0.5 rounded-brand text-[11px] font-mono"
              :class="
                activeTab === tab.id
                  ? 'bg-background/20 text-background'
                  : 'bg-surface text-muted border border-border'
              "
            >
              {{ tab.count }}
            </span>
          </button>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            class="btn-secondary text-xs"
            :disabled="!activeTabText"
            data-testid="f102-copy-tab"
            @click="copyActiveTab"
          >
            <Check v-if="tabCopied" class="w-3.5 h-3.5 text-success" aria-hidden="true" />
            <Copy v-else class="w-3.5 h-3.5" aria-hidden="true" />
            <span>{{ tabCopied ? t('tool.copied') : t('f102.copyActiveTab') }}</span>
          </button>

          <button
            type="button"
            class="btn-secondary text-xs"
            :disabled="!activeTabText"
            data-testid="f102-download-tab"
            @click="downloadActiveTab"
          >
            <Download class="w-3.5 h-3.5" aria-hidden="true" />
            <span>{{ t('f102.downloadActiveTab') }}</span>
          </button>
        </div>
      </div>

      <textarea
        v-if="activeTabLines.length > 0"
        :value="activeTabText"
        readonly
        rows="10"
        data-testid="f102-active-output"
        class="input-control font-mono text-xs leading-relaxed bg-background"
      />
      <div
        v-else
        data-testid="f102-empty-tab"
        class="rounded-brand border border-dashed border-border bg-background p-6 text-center text-sm text-muted"
      >
        {{ t('f102.tabEmpty') }}
      </div>
    </section>
  </ToolWorkspace>
</template>
