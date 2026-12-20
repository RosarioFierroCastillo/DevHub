<script setup lang="ts">
import { computed, ref } from 'vue';
import type { ToolResult } from '@/core/contracts';
import { LIMITS } from '@/core/limits';
import { useI18n } from '@/i18n/useI18n';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import { f116Manifest } from './manifest';
import type { RegexTesterOutput } from './engine';
import { evaluateRegexInWorker } from './workerClient';
import {
  F116_SAMPLE_FLAGS,
  F116_SAMPLE_PATTERN,
  F116_SAMPLE_REPLACEMENT,
  F116_SAMPLE_TEXT,
} from './samples';

const { t } = useI18n();

const pattern = ref('');
const flags = ref('gm');
const testText = ref('');
const enableReplacement = ref(false);
const replacementTemplate = ref('');
const running = ref(false);
const result = ref<ToolResult<RegexTesterOutput> | null>(null);
let activeAbort: AbortController | null = null;

async function runEvaluation(): Promise<void> {
  if (!pattern.value && !testText.value) {
    result.value = null;
    return;
  }
  activeAbort?.abort();
  const controller = new AbortController();
  activeAbort = controller;
  running.value = true;
  try {
    result.value = await evaluateRegexInWorker(
      {
        pattern: pattern.value,
        flags: flags.value,
        text: testText.value,
        enableReplacement: enableReplacement.value,
        replacementTemplate: replacementTemplate.value,
      },
      LIMITS.DEFAULT_REGEX_TIMEOUT_MS,
      controller.signal
    );
  } finally {
    if (activeAbort === controller) {
      running.value = false;
      activeAbort = null;
    }
  }
}

function cancelEvaluation(): void {
  activeAbort?.abort();
  running.value = false;
}

const errorMessage = computed(() => (result.value && !result.value.ok ? result.value.message : null));
const warnings = computed(() => (result.value && result.value.ok ? result.value.warnings : []));

const exportOutput = computed(() => {
  if (!result.value || !result.value.ok) return '';
  if (enableReplacement.value && result.value.data.replacedText !== null) {
    return result.value.data.replacedText;
  }
  return JSON.stringify(result.value.data.matches, null, 2);
});

async function loadSample(): Promise<void> {
  pattern.value = F116_SAMPLE_PATTERN;
  flags.value = F116_SAMPLE_FLAGS;
  testText.value = F116_SAMPLE_TEXT;
  enableReplacement.value = true;
  replacementTemplate.value = F116_SAMPLE_REPLACEMENT;
  await runEvaluation();
}

function clearAll(): void {
  cancelEvaluation();
  pattern.value = '';
  testText.value = '';
  replacementTemplate.value = '';
  result.value = null;
}
</script>

<template>
  <ToolWorkspace
    :manifest="f116Manifest"
    :output-text="exportOutput"
    :download-file-name="enableReplacement ? 'regex-reemplazo.txt' : 'regex-coincidencias.json'"
    :warnings="warnings"
    :error-message="errorMessage"
    :current-input-length="testText.length"
    @load-sample="loadSample"
    @clear="clearAll"
  >
    <template #options>
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span
            data-testid="f116-dialect-badge"
            class="text-xs font-mono px-2.5 py-1 rounded-brand border border-primary/40 bg-primary/10 text-primary"
          >
            {{ t('f116.dialectBadge') }}
          </span>

          <div class="flex items-center gap-2">
            <button
              v-if="running"
              type="button"
              data-testid="f116-cancel-btn"
              class="btn-secondary text-xs text-danger border-danger"
              @click="cancelEvaluation"
            >
              {{ t('f116.cancelBtn') }}
            </button>
            <button
              type="button"
              data-testid="f116-run-btn"
              class="btn-primary text-xs"
              :disabled="running"
              @click="runEvaluation"
            >
              {{ t('f116.runBtn') }}
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div class="md:col-span-3 space-y-1">
            <label for="f116-pattern" class="block text-xs font-medium text-muted">
              {{ t('f116.pattern') }}
            </label>
            <input
              id="f116-pattern"
              v-model="pattern"
              type="text"
              spellcheck="false"
              data-testid="f116-pattern"
              class="input-control font-mono text-xs"
              @keydown.enter.prevent="runEvaluation"
            />
          </div>

          <div class="space-y-1">
            <label for="f116-flags" class="block text-xs font-medium text-muted">
              {{ t('f116.flags') }}
            </label>
            <input
              id="f116-flags"
              v-model="flags"
              type="text"
              maxlength="7"
              spellcheck="false"
              data-testid="f116-flags"
              class="input-control font-mono text-xs"
              @keydown.enter.prevent="runEvaluation"
            />
          </div>
        </div>

        <div class="space-y-2">
          <label class="inline-flex items-center gap-2 cursor-pointer text-xs text-text">
            <input v-model="enableReplacement" type="checkbox" class="rounded-brand" />
            <span>{{ t('f116.enableReplace') }}</span>
          </label>
          <input
            v-if="enableReplacement"
            v-model="replacementTemplate"
            type="text"
            spellcheck="false"
            data-testid="f116-replacement"
            :aria-label="t('f116.replaceTemplate')"
            :placeholder="t('f116.replaceTemplate')"
            class="input-control font-mono text-xs"
          />
        </div>
      </div>
    </template>

    <div class="panel-card p-4 space-y-2">
      <label for="f116-text" class="block text-xs font-semibold text-text">
        {{ t('f116.testText') }}
      </label>
      <textarea
        id="f116-text"
        v-model="testText"
        rows="7"
        spellcheck="false"
        data-testid="f116-text"
        class="input-control font-mono text-xs resize-y"
      />
    </div>

    <section v-if="result && result.ok" class="space-y-4">
      <div class="panel-card p-5 space-y-3">
        <h2 class="text-sm font-semibold text-text">
          {{ t('f116.matchesTitle', { count: result.data.matchCount }) }}
        </h2>

        <p v-if="result.data.matches.length === 0" class="text-xs text-muted">
          {{ t('f116.noMatches') }}
        </p>

        <div v-else class="overflow-x-auto">
          <table class="w-full text-left text-xs border-collapse" data-testid="f116-matches-table">
            <thead>
              <tr class="border-b border-border text-muted">
                <th class="py-2 pr-3">#</th>
                <th class="py-2 pr-3">{{ t('f116.colIndex') }}</th>
                <th class="py-2 pr-3">{{ t('f116.colMatch') }}</th>
                <th class="py-2">{{ t('f116.colGroups') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-border font-mono">
              <tr v-for="m in result.data.matches.slice(0, 200)" :key="m.matchNumber">
                <td class="py-2 pr-3 text-muted">{{ m.matchNumber }}</td>
                <td class="py-2 pr-3 text-muted">[{{ m.index }}..{{ m.endIndex }}]</td>
                <td class="py-2 pr-3 text-primary font-semibold">{{ m.fullMatch }}</td>
                <td class="py-2 text-text">
                  <span
                    v-for="(val, key) in m.namedGroups"
                    :key="key"
                    class="inline-block mr-2 px-1.5 py-0.5 rounded-brand bg-background border border-border"
                  >
                    {{ key }}="{{ val }}"
                  </span>
                  <template v-if="Object.keys(m.namedGroups).length === 0">
                    <span
                      v-for="g in m.groups"
                      :key="g.index"
                      class="inline-block mr-2 px-1.5 py-0.5 rounded-brand bg-background border border-border"
                    >
                      ${{ g.index }}="{{ g.value ?? '' }}"
                    </span>
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div
        v-if="result.data.replacedText !== null"
        class="panel-card p-5 space-y-2"
        data-testid="f116-replaced-box"
      >
        <h3 class="text-sm font-semibold text-text">{{ t('f116.replaceResult') }}</h3>
        <pre
          class="p-3 rounded-brand border border-border bg-background font-mono text-xs whitespace-pre-wrap"
        >{{ result.data.replacedText }}</pre>
      </div>
    </section>
  </ToolWorkspace>
</template>
