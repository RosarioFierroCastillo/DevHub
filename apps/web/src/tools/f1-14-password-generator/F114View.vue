<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import CodeEditorPanel from '@/components/tool/CodeEditorPanel.vue';
import { copyTextToClipboard } from '@/core/security';
import { useI18n } from '@/i18n/useI18n';
import { Check, Copy, Eye, EyeOff, RefreshCw, ShieldCheck } from '@lucide/vue';
import { f114Manifest } from './manifest';
import {
  DEFAULT_PASSWORD_OPTIONS,
  PASSWORD_LIMITS,
  type PasswordGenerationOutput,
  type PasswordOptions,
} from './schema';
import { generatePasswords } from './engine';
import { PASSWORD_PRESET_SAMPLES } from './samples';

const { t } = useI18n();

const options = reactive<PasswordOptions>({ ...DEFAULT_PASSWORD_OPTIONS });
const lastResult = ref<PasswordGenerationOutput | null>(null);
const errorCode = ref<string | null>(null);
const errorDetails = ref<Record<string, unknown> | null>(null);
const rawWarnings = ref<string[]>([]);
const masked = ref(false);
const sampleIdx = ref(0);
const copiedIdx = ref<number | null>(null);

function runGenerate(): void {
  const res = generatePasswords(options);
  if (res.ok) {
    lastResult.value = res.data;
    errorCode.value = null;
    errorDetails.value = null;
    rawWarnings.value = res.warnings;
  } else {
    lastResult.value = null;
    errorCode.value = res.code;
    errorDetails.value = (res.details as Record<string, unknown> | undefined) ?? null;
    rawWarnings.value = [];
  }
}

function handleLoadSample(): void {
  const preset = PASSWORD_PRESET_SAMPLES[sampleIdx.value % PASSWORD_PRESET_SAMPLES.length];
  sampleIdx.value += 1;
  if (preset) {
    Object.assign(options, preset.options);
  }
  runGenerate();
}

function handleClear(): void {
  Object.assign(options, DEFAULT_PASSWORD_OPTIONS);
  lastResult.value = null;
  errorCode.value = null;
  errorDetails.value = null;
  rawWarnings.value = [];
}

async function copyItem(secret: string, idx: number): Promise<void> {
  const okCopy = await copyTextToClipboard(secret);
  if (okCopy) {
    copiedIdx.value = idx;
    setTimeout(() => {
      if (copiedIdx.value === idx) {
        copiedIdx.value = null;
      }
    }, 1500);
  }
}

function maskPassword(pw: string): string {
  return '•'.repeat(Math.min(pw.length, 48));
}

const localizedError = computed<string | null>(() => {
  if (!errorCode.value) return null;
  switch (errorCode.value) {
    case 'INVALID_LENGTH':
      return t('f114.err.invalidLength', {
        min: PASSWORD_LIMITS.MIN_LENGTH,
        max: PASSWORD_LIMITS.MAX_LENGTH,
      });
    case 'INVALID_COUNT':
      return t('f114.err.invalidCount', {
        min: PASSWORD_LIMITS.MIN_COUNT,
        max: PASSWORD_LIMITS.MAX_COUNT,
      });
    case 'NO_CHARSET_SELECTED':
      return t('f114.err.noCharset');
    case 'EMPTY_EFFECTIVE_CHARSET':
      return t('f114.err.emptyEffectiveCharset');
    case 'LENGTH_TOO_SHORT_FOR_REQUIRED_SETS':
      return t('f114.err.lengthTooShortForSets', {
        length: Number(errorDetails.value?.length ?? options.length),
        requiredSets: Number(errorDetails.value?.requiredSets ?? 0),
      });
    case 'INCOMPATIBLE_POLICY':
      return t('f114.err.incompatiblePolicy');
    case 'CSPRNG_UNAVAILABLE':
      return t('f114.err.csprngUnavailable');
    case 'SEED_FORBIDDEN':
      return t('f114.err.seedForbidden');
    default:
      return errorCode.value;
  }
});

const localizedWarnings = computed<string[]>(() =>
  rawWarnings.value.map((code) => {
    if (code === 'SHORT_PASSWORD_LENGTH') {
      return t('f114.warn.shortLength', {
        recommended: PASSWORD_LIMITS.RECOMMENDED_MIN_LENGTH,
      });
    }
    if (code === 'LOW_ENTROPY') {
      return t('f114.warn.lowEntropy', {
        bits: lastResult.value?.entropyBits ?? 0,
      });
    }
    return code;
  })
);

const strengthBadgeClass = computed<string>(() => {
  const tier = lastResult.value?.strengthTier;
  if (tier === 'very-strong' || tier === 'strong') {
    return 'border-success/50 bg-success/10 text-success';
  }
  if (tier === 'moderate') {
    return 'border-warning/50 bg-warning/10 text-warning';
  }
  return 'border-danger/50 bg-danger/10 text-danger';
});

const outputText = computed<string>(() => lastResult.value?.formattedText ?? '');

const displayedBatchText = computed<string>(() => {
  if (!lastResult.value) return '';
  if (!masked.value) return lastResult.value.formattedText;
  return lastResult.value.passwords.map(maskPassword).join('\n');
});

const previewPasswords = computed<string[]>(() => {
  if (!lastResult.value) return [];
  return lastResult.value.passwords.slice(0, 12);
});

onMounted(() => {
  runGenerate();
});

onBeforeUnmount(() => {
  // Wipe in-memory secrets when leaving the view
  lastResult.value = null;
});
</script>

<template>
  <ToolWorkspace
    :manifest="f114Manifest"
    :output-text="outputText"
    download-file-name="passwords.txt"
    :warnings="localizedWarnings"
    :error-message="localizedError"
    :show-sensitive-notice="true"
    @load-sample="handleLoadSample"
    @clear="handleClear"
  >
    <template #options>
      <div class="space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span
            class="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-brand border border-border bg-background text-muted"
          >
            <ShieldCheck class="w-3.5 h-3.5 text-success" aria-hidden="true" />
            <span>{{ t('f114.badge.privacy') }}</span>
          </span>

          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              class="btn-secondary text-xs"
              data-testid="f114-btn-toggle-mask"
              @click="masked = !masked"
            >
              <Eye v-if="masked" class="w-4 h-4" aria-hidden="true" />
              <EyeOff v-else class="w-4 h-4" aria-hidden="true" />
              <span>{{
                masked ? t('f114.btn.toggleMask.show') : t('f114.btn.toggleMask.hide')
              }}</span>
            </button>

            <button
              type="button"
              class="btn-primary text-xs"
              data-testid="f114-btn-generate"
              @click="runGenerate"
            >
              <RefreshCw class="w-4 h-4" aria-hidden="true" />
              <span>{{ t('f114.btn.generate') }}</span>
            </button>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="space-y-1">
            <label for="f114-length" class="block text-xs font-medium text-text">
              {{
                t('f114.opt.length', {
                  min: PASSWORD_LIMITS.MIN_LENGTH,
                  max: PASSWORD_LIMITS.MAX_LENGTH,
                })
              }}
            </label>
            <input
              id="f114-length"
              v-model.number="options.length"
              type="number"
              :min="PASSWORD_LIMITS.MIN_LENGTH"
              :max="PASSWORD_LIMITS.MAX_LENGTH"
              step="1"
              data-testid="f114-input-length"
              class="input-control font-mono"
              @change="runGenerate"
            />
          </div>

          <div class="space-y-1">
            <label for="f114-count" class="block text-xs font-medium text-text">
              {{
                t('f114.opt.count', {
                  min: PASSWORD_LIMITS.MIN_COUNT,
                  max: PASSWORD_LIMITS.MAX_COUNT,
                })
              }}
            </label>
            <input
              id="f114-count"
              v-model.number="options.count"
              type="number"
              :min="PASSWORD_LIMITS.MIN_COUNT"
              :max="PASSWORD_LIMITS.MAX_COUNT"
              step="1"
              data-testid="f114-input-count"
              class="input-control font-mono"
              @change="runGenerate"
            />
          </div>

          <div class="space-y-1">
            <label for="f114-symbol-mode" class="block text-xs font-medium text-text">
              {{ t('f114.opt.symbolMode') }}
            </label>
            <select
              id="f114-symbol-mode"
              v-model="options.symbolMode"
              :disabled="!options.symbols"
              data-testid="f114-select-symbol-mode"
              class="input-control"
              @change="runGenerate"
            >
              <option value="safe">{{ t('f114.opt.symbolMode.safe') }}</option>
              <option value="full">{{ t('f114.opt.symbolMode.full') }}</option>
              <option value="custom">{{ t('f114.opt.symbolMode.custom') }}</option>
            </select>
          </div>

          <div v-if="options.symbols && options.symbolMode === 'custom'" class="space-y-1">
            <label for="f114-custom-symbols" class="block text-xs font-medium text-text">
              {{ t('f114.opt.customSymbols') }}
            </label>
            <input
              id="f114-custom-symbols"
              v-model="options.customSymbols"
              type="text"
              autocomplete="off"
              spellcheck="false"
              data-testid="f114-input-custom-symbols"
              class="input-control font-mono"
              @change="runGenerate"
            />
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-border">
          <fieldset class="space-y-2">
            <legend class="text-xs font-semibold uppercase tracking-wider text-muted">
              {{ t('f114.opt.charsets') }}
            </legend>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
              <label class="inline-flex items-center gap-2 cursor-pointer">
                <input
                  v-model="options.uppercase"
                  type="checkbox"
                  class="accent-primary"
                  data-testid="f114-chk-uppercase"
                  @change="runGenerate"
                />
                <span>{{ t('f114.opt.uppercase') }}</span>
              </label>

              <label class="inline-flex items-center gap-2 cursor-pointer">
                <input
                  v-model="options.lowercase"
                  type="checkbox"
                  class="accent-primary"
                  data-testid="f114-chk-lowercase"
                  @change="runGenerate"
                />
                <span>{{ t('f114.opt.lowercase') }}</span>
              </label>

              <label class="inline-flex items-center gap-2 cursor-pointer">
                <input
                  v-model="options.digits"
                  type="checkbox"
                  class="accent-primary"
                  data-testid="f114-chk-digits"
                  @change="runGenerate"
                />
                <span>{{ t('f114.opt.digits') }}</span>
              </label>

              <label class="inline-flex items-center gap-2 cursor-pointer">
                <input
                  v-model="options.symbols"
                  type="checkbox"
                  class="accent-primary"
                  data-testid="f114-chk-symbols"
                  @change="runGenerate"
                />
                <span>{{ t('f114.opt.symbols') }}</span>
              </label>
            </div>
          </fieldset>

          <fieldset class="space-y-2">
            <legend class="text-xs font-semibold uppercase tracking-wider text-muted">
              {{ t('f114.opt.policies') }}
            </legend>
            <div class="space-y-2 text-sm">
              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  v-model="options.excludeAmbiguous"
                  type="checkbox"
                  class="accent-primary"
                  data-testid="f114-chk-ambiguous"
                  @change="runGenerate"
                />
                <span>{{ t('f114.opt.excludeAmbiguous') }}</span>
              </label>

              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  v-model="options.requireEachSelectedSet"
                  type="checkbox"
                  class="accent-primary"
                  data-testid="f114-chk-require-each"
                  @change="runGenerate"
                />
                <span>{{ t('f114.opt.requireEachSet') }}</span>
              </label>

              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  v-model="options.noSequentialOrAllSame"
                  type="checkbox"
                  class="accent-primary"
                  data-testid="f114-chk-no-seq"
                  @change="runGenerate"
                />
                <span>{{ t('f114.opt.noSequential') }}</span>
              </label>
            </div>
          </fieldset>
        </div>
      </div>
    </template>

    <div v-if="lastResult" class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <section class="panel-card p-5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-muted">
            {{ t('f114.list.title', { count: lastResult.count }) }}
          </h2>
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <span class="font-mono text-muted">
              {{ t('f114.stats.pool', { pool: lastResult.poolSize }) }}
            </span>
            <span
              class="px-2 py-0.5 rounded-brand border font-semibold"
              :class="strengthBadgeClass"
              data-testid="f114-entropy-badge"
            >
              {{ t('f114.stats.entropy', { bits: lastResult.entropyBits }) }} ·
              {{ t(`f114.tier.${lastResult.strengthTier}`) }}
            </span>
          </div>
        </div>

        <ul class="space-y-2" data-testid="f114-password-list">
          <li
            v-for="(pw, idx) in previewPasswords"
            :key="idx"
            class="flex items-center justify-between gap-2 p-2.5 rounded-brand border border-border bg-background font-mono text-xs"
          >
            <span class="break-all text-text">{{ masked ? maskPassword(pw) : pw }}</span>
            <button
              type="button"
              class="btn-secondary !py-1 !px-2 text-xs shrink-0"
              :aria-label="`${t('f114.list.copyOne')} ${idx + 1}`"
              @click="copyItem(pw, idx)"
            >
              <Check
                v-if="copiedIdx === idx"
                class="w-3.5 h-3.5 text-success"
                aria-hidden="true"
              />
              <Copy v-else class="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </li>
        </ul>
      </section>

      <section class="panel-card p-5 space-y-3">
        <h2 class="text-sm font-semibold uppercase tracking-wider text-muted">
          {{ t('tool.stepOutput') }}
        </h2>
        <CodeEditorPanel
          :model-value="displayedBatchText"
          :readonly="true"
          :rows="12"
          :enable-monaco-toggle="false"
          :aria-label="t('f114.output.label')"
          test-id="f114-output-textarea"
        />
      </section>
    </div>
  </ToolWorkspace>
</template>
