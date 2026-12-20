<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useI18n } from '@/i18n/useI18n';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import { f104Manifest } from './manifest';
import { compareTexts, DEFAULT_TEXT_DIFF_OPTIONS, type TextDiffOptions } from './engine';
import { F104_SAMPLE_TEXT_A, F104_SAMPLE_TEXT_B } from './samples';

const { t } = useI18n();

const textA = ref('');
const textB = ref('');
const options = reactive<TextDiffOptions>({ ...DEFAULT_TEXT_DIFF_OPTIONS });

const hasInput = computed(() => textA.value.length > 0 || textB.value.length > 0);
const result = computed(() => (hasInput.value ? compareTexts(textA.value, textB.value, options) : null));

const errorMessage = computed(() => (result.value && !result.value.ok ? result.value.message : null));
const warnings = computed(() => (result.value && result.value.ok ? result.value.warnings : []));
const exportText = computed(() => {
  if (!result.value || !result.value.ok) return '';
  if (result.value.data.identical) return '# IDENTICAL (0 differences)\n';
  return result.value.data.unifiedPatch;
});

function loadSample(): void {
  textA.value = F104_SAMPLE_TEXT_A;
  textB.value = F104_SAMPLE_TEXT_B;
}

function clearAll(): void {
  textA.value = '';
  textB.value = '';
}
</script>

<template>
  <ToolWorkspace
    :manifest="f104Manifest"
    :output-text="exportText"
    download-file-name="diferencias.patch"
    :warnings="warnings"
    :error-message="errorMessage"
    :current-input-length="textA.length + textB.length"
    @load-sample="loadSample"
    @clear="clearAll"
  >
    <template #options>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
        <div class="space-y-1">
          <label class="block text-xs font-medium text-muted" for="f104-granularity">
            {{ t('f104.granularity') }}
          </label>
          <select
            id="f104-granularity"
            v-model="options.granularity"
            data-testid="f104-granularity"
            class="input-control text-xs"
          >
            <option value="line">{{ t('f104.granularity.line') }}</option>
            <option value="word">{{ t('f104.granularity.word') }}</option>
            <option value="char">{{ t('f104.granularity.char') }}</option>
          </select>
        </div>

        <label class="inline-flex items-center gap-2 cursor-pointer pt-4">
          <input v-model="options.normalizeLineEndings" type="checkbox" class="rounded-brand" />
          <span class="text-xs text-text">{{ t('f104.normalizeEol') }}</span>
        </label>

        <label class="inline-flex items-center gap-2 cursor-pointer pt-4">
          <input v-model="options.ignoreLineEdgeWhitespace" type="checkbox" class="rounded-brand" />
          <span class="text-xs text-text">{{ t('f104.ignoreEdgeWs') }}</span>
        </label>

        <label class="inline-flex items-center gap-2 cursor-pointer pt-4">
          <input v-model="options.ignoreCase" type="checkbox" class="rounded-brand" />
          <span class="text-xs text-text">{{ t('f104.ignoreCase') }}</span>
        </label>
      </div>
    </template>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div class="panel-card p-4 space-y-2">
        <label for="f104-input-a" class="block text-xs font-semibold text-text">
          {{ t('f104.textA') }}
        </label>
        <textarea
          id="f104-input-a"
          v-model="textA"
          rows="10"
          spellcheck="false"
          data-testid="f104-input-a"
          :placeholder="t('f104.placeholderA')"
          class="input-control font-mono text-xs resize-y"
        />
      </div>

      <div class="panel-card p-4 space-y-2">
        <label for="f104-input-b" class="block text-xs font-semibold text-text">
          {{ t('f104.textB') }}
        </label>
        <textarea
          id="f104-input-b"
          v-model="textB"
          rows="10"
          spellcheck="false"
          data-testid="f104-input-b"
          :placeholder="t('f104.placeholderB')"
          class="input-control font-mono text-xs resize-y"
        />
      </div>
    </div>

    <section v-if="result && result.ok" class="panel-card p-5 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-sm font-semibold text-text">{{ t('f104.visualTitle') }}</h2>
        <div class="flex items-center gap-3 text-xs font-mono">
          <span
            v-if="result.data.identical"
            data-testid="f104-identical-badge"
            class="px-2.5 py-1 rounded-brand bg-success/10 text-success border border-success/40 font-sans font-semibold"
          >
            {{ t('f104.identicalBadge') }}
          </span>
          <template v-else>
            <span class="px-2 py-0.5 rounded-brand bg-success/15 text-success">
              +{{ result.data.stats.addedUnits }} {{ t('f104.added') }}
            </span>
            <span class="px-2 py-0.5 rounded-brand bg-danger/15 text-danger">
              -{{ result.data.stats.removedUnits }} {{ t('f104.removed') }}
            </span>
          </template>
        </div>
      </div>

      <!-- Safe text interpolation (never v-html!) -->
      <pre
        data-testid="f104-diff-view"
        class="p-4 rounded-brand border border-border bg-background font-mono text-xs overflow-x-auto whitespace-pre-wrap break-words"
      ><template v-for="(seg, idx) in result.data.segments" :key="idx"><span
        :class="
          seg.kind === 'added'
            ? 'bg-success/20 text-success font-semibold'
            : seg.kind === 'removed'
              ? 'bg-danger/20 text-danger line-through'
              : 'text-text'
        "
      >{{ seg.value }}</span></template></pre>
    </section>
  </ToolWorkspace>
</template>
