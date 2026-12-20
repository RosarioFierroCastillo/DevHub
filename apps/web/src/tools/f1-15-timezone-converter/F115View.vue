<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import CodeEditorPanel from '@/components/tool/CodeEditorPanel.vue';
import { copyTextToClipboard } from '@/core/security';
import { useI18n } from '@/i18n/useI18n';
import { Check, Clock, Copy, Globe, Plus, X } from '@lucide/vue';
import { f115Manifest } from './manifest';
import {
  COMMON_IANA_ZONES,
  DEFAULT_TIMEZONE_OPTIONS,
  type DstAmbiguousDetails,
  type DstGapDetails,
  type TimezoneConversionOutput,
  type TimezoneConvertOptions,
} from './schema';
import { convertTimezone, formatUtcIso, isValidIanaTimeZone } from './engine';
import { TIMEZONE_SAMPLES } from './samples';

const { t } = useI18n();

const inputText = ref('2026-07-15 16:30:00');
const options = reactive<TimezoneConvertOptions>({
  inputMode: DEFAULT_TIMEZONE_OPTIONS.inputMode,
  sourceZone: DEFAULT_TIMEZONE_OPTIONS.sourceZone,
  targetZones: [...DEFAULT_TIMEZONE_OPTIONS.targetZones],
  disambiguation: DEFAULT_TIMEZONE_OPTIONS.disambiguation,
});

const newTargetZone = ref('');
const browserZoneAppliedExplicitly = ref(false);
const capturedUtcReference = ref<string | null>(null);
const sampleIdx = ref(0);
const copiedKey = ref<string | null>(null);

const detectedBrowserZone = computed<string>(() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
});

const conversionResult = computed(() => {
  if (inputText.value.trim().length === 0) {
    return null;
  }
  return convertTimezone(inputText.value, options);
});

const successOutput = computed<TimezoneConversionOutput | null>(() => {
  if (!conversionResult.value || !conversionResult.value.ok) return null;
  return conversionResult.value.data;
});

const ambiguousDetails = computed<DstAmbiguousDetails | null>(() => {
  if (!conversionResult.value || conversionResult.value.ok) return null;
  if (conversionResult.value.code !== 'DST_AMBIGUOUS_TIME') return null;
  return (conversionResult.value.details as DstAmbiguousDetails | undefined) ?? null;
});

const localizedError = computed<string | null>(() => {
  const res = conversionResult.value;
  if (!res || res.ok) return null;

  switch (res.code) {
    case 'EMPTY_INPUT':
      return t('f115.err.emptyInput');
    case 'INVALID_DATETIME':
      return t('f115.err.invalidDateTime');
    case 'INVALID_EPOCH':
      return t('f115.err.invalidEpoch');
    case 'INVALID_SOURCE_ZONE': {
      const det = res.details as { zone?: string } | undefined;
      return t('f115.err.invalidSourceZone', { zone: det?.zone ?? options.sourceZone });
    }
    case 'INVALID_TARGET_ZONE': {
      const det = res.details as { zone?: string } | undefined;
      return t('f115.err.invalidTargetZone', { zone: det?.zone ?? '' });
    }
    case 'NO_TARGET_ZONES':
      return t('f115.err.noTargetZones');
    case 'DST_NONEXISTENT_TIME': {
      const gap = res.details as DstGapDetails;
      return t('f115.err.dstGap', {
        wall: gap.inputWallClock,
        zone: gap.sourceZone,
        before: gap.beforeOffsetFormatted,
        after: gap.afterOffsetFormatted,
      });
    }
    case 'DST_AMBIGUOUS_TIME': {
      const amb = res.details as DstAmbiguousDetails;
      return t('f115.err.dstAmbiguous', {
        wall: amb.inputWallClock,
        zone: amb.sourceZone,
      });
    }
    default:
      return res.message;
  }
});

const localizedWarnings = computed<string[]>(() => {
  const res = conversionResult.value;
  if (!res || !res.ok) return [];
  return res.warnings.map((w) => {
    if (w === 'INPUT_EXPLICIT_OFFSET_USED') {
      return t('f115.warn.explicitOffsetUsed');
    }
    if (w.startsWith('DST_RESOLVED_EARLIER:')) {
      return t('f115.warn.resolvedEarlier', { offset: w.split(':').slice(1).join(':') });
    }
    if (w.startsWith('DST_RESOLVED_LATER:')) {
      return t('f115.warn.resolvedLater', { offset: w.split(':').slice(1).join(':') });
    }
    return w;
  });
});

function applyBrowserZoneExplicitly(): void {
  options.sourceZone = detectedBrowserZone.value;
  browserZoneAppliedExplicitly.value = true;
}

function captureNowUtcExplicitly(): void {
  const nowMs = Date.now();
  const iso = formatUtcIso(nowMs);
  const formattedWall = iso.replace('T', ' ').replace('Z', '').slice(0, 19);
  options.inputMode = 'wall-clock';
  options.sourceZone = 'UTC';
  options.disambiguation = 'ask';
  browserZoneAppliedExplicitly.value = false;
  inputText.value = formattedWall;
  capturedUtcReference.value = iso;
}

function addTargetZone(): void {
  const candidate = newTargetZone.value.trim();
  if (!candidate) return;
  if (!options.targetZones.includes(candidate)) {
    options.targetZones.push(candidate);
  }
  if (isValidIanaTimeZone(candidate)) {
    newTargetZone.value = '';
  }
}

function removeTargetZone(zone: string): void {
  options.targetZones = options.targetZones.filter((z) => z !== zone);
}

function chooseAmbiguousOccurrence(choice: 'earlier' | 'later'): void {
  options.disambiguation = choice;
}

function handleLoadSample(): void {
  const sample = TIMEZONE_SAMPLES[sampleIdx.value % TIMEZONE_SAMPLES.length];
  sampleIdx.value += 1;
  if (sample) {
    inputText.value = sample.input;
    options.inputMode = sample.options.inputMode;
    options.sourceZone = sample.options.sourceZone;
    options.targetZones = [...sample.options.targetZones];
    options.disambiguation = sample.options.disambiguation;
    browserZoneAppliedExplicitly.value = false;
    capturedUtcReference.value = null;
  }
}

function handleClear(): void {
  inputText.value = '';
  options.inputMode = DEFAULT_TIMEZONE_OPTIONS.inputMode;
  options.sourceZone = DEFAULT_TIMEZONE_OPTIONS.sourceZone;
  options.targetZones = [...DEFAULT_TIMEZONE_OPTIONS.targetZones];
  options.disambiguation = DEFAULT_TIMEZONE_OPTIONS.disambiguation;
  browserZoneAppliedExplicitly.value = false;
  capturedUtcReference.value = null;
}

async function copySnippet(val: string, key: string): Promise<void> {
  const okCopy = await copyTextToClipboard(val);
  if (okCopy) {
    copiedKey.value = key;
    setTimeout(() => {
      if (copiedKey.value === key) {
        copiedKey.value = null;
      }
    }, 1500);
  }
}

watch(
  () => options.sourceZone,
  (next) => {
    if (next !== detectedBrowserZone.value) {
      browserZoneAppliedExplicitly.value = false;
    }
  }
);

const outputText = computed<string>(() => successOutput.value?.formattedReport ?? '');
</script>

<template>
  <ToolWorkspace
    :manifest="f115Manifest"
    :output-text="outputText"
    download-file-name="timezone-conversion.txt"
    :warnings="localizedWarnings"
    :error-message="localizedError"
    :current-input-length="inputText.length"
    @load-sample="handleLoadSample"
    @clear="handleClear"
  >
    <template #options>
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <span
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-brand border border-border bg-background text-muted font-medium"
              data-testid="f115-zone-origin-notice"
            >
              <Globe class="w-3.5 h-3.5 text-primary" aria-hidden="true" />
              <span>
                {{
                  browserZoneAppliedExplicitly
                    ? t('f115.notice.browserApplied', { zone: options.sourceZone })
                    : t('f115.notice.noImplicitZone', { zone: options.sourceZone })
                }}
              </span>
            </span>

            <span
              v-if="capturedUtcReference"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-brand border border-border bg-background text-muted font-mono"
              data-testid="f115-captured-utc-badge"
            >
              {{ t('f115.notice.capturedNow', { utc: capturedUtcReference }) }}
            </span>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              class="btn-secondary text-xs"
              data-testid="f115-btn-use-browser-zone"
              @click="applyBrowserZoneExplicitly"
            >
              <Globe class="w-4 h-4 text-primary" aria-hidden="true" />
              <span>{{ t('f115.btn.useBrowserZone', { zone: detectedBrowserZone }) }}</span>
            </button>

            <button
              type="button"
              class="btn-secondary text-xs"
              data-testid="f115-btn-capture-now"
              @click="captureNowUtcExplicitly"
            >
              <Clock class="w-4 h-4 text-primary" aria-hidden="true" />
              <span>{{ t('f115.btn.captureNowUtc') }}</span>
            </button>
          </div>
        </div>

        <datalist id="f115-iana-zones-list">
          <option v-for="z in COMMON_IANA_ZONES" :key="z" :value="z" />
        </datalist>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div class="space-y-1">
            <label for="f115-input-mode" class="block text-xs font-medium text-text">
              {{ t('f115.opt.inputMode') }}
            </label>
            <select
              id="f115-input-mode"
              v-model="options.inputMode"
              data-testid="f115-select-mode"
              class="input-control"
            >
              <option value="wall-clock">{{ t('f115.opt.inputMode.wall') }}</option>
              <option value="unix-seconds">{{ t('f115.opt.inputMode.unixSec') }}</option>
              <option value="unix-ms">{{ t('f115.opt.inputMode.unixMs') }}</option>
            </select>
          </div>

          <div class="space-y-1">
            <label for="f115-source-zone" class="block text-xs font-medium text-text">
              {{ t('f115.opt.sourceZone') }}
            </label>
            <input
              id="f115-source-zone"
              v-model="options.sourceZone"
              type="text"
              list="f115-iana-zones-list"
              spellcheck="false"
              data-testid="f115-input-source-zone"
              class="input-control font-mono"
            />
          </div>

          <div class="space-y-1">
            <label for="f115-disambiguation" class="block text-xs font-medium text-text">
              {{ t('f115.opt.disambiguation') }}
            </label>
            <select
              id="f115-disambiguation"
              v-model="options.disambiguation"
              data-testid="f115-select-disambiguation"
              class="input-control"
            >
              <option value="ask">{{ t('f115.opt.disambiguation.ask') }}</option>
              <option value="earlier">{{ t('f115.opt.disambiguation.earlier') }}</option>
              <option value="later">{{ t('f115.opt.disambiguation.later') }}</option>
            </select>
          </div>
        </div>

        <div class="space-y-2 pt-2 border-t border-border">
          <label for="f115-add-target" class="block text-xs font-medium text-text">
            {{ t('f115.opt.targetZones') }}
          </label>
          <div class="flex flex-wrap items-center gap-2">
            <input
              id="f115-add-target"
              v-model="newTargetZone"
              type="text"
              list="f115-iana-zones-list"
              spellcheck="false"
              :placeholder="t('f115.opt.addZonePlaceholder')"
              data-testid="f115-input-add-target"
              class="input-control font-mono max-w-xs"
              @keydown.enter.prevent="addTargetZone"
            />
            <button
              type="button"
              class="btn-secondary text-xs"
              data-testid="f115-btn-add-target"
              @click="addTargetZone"
            >
              <Plus class="w-4 h-4" aria-hidden="true" />
              <span>{{ t('f115.opt.addZoneBtn') }}</span>
            </button>
          </div>

          <div class="flex flex-wrap gap-2 pt-1">
            <span
              v-for="zone in options.targetZones"
              :key="zone"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-brand border border-border bg-background text-xs font-mono"
            >
              <span>{{ zone }}</span>
              <button
                type="button"
                class="text-muted hover:text-danger transition-colors"
                :aria-label="t('f115.opt.removeZoneAria', { zone })"
                @click="removeTargetZone(zone)"
              >
                <X class="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </span>
          </div>
        </div>
      </div>
    </template>

    <div class="space-y-6">
      <!-- Input box -->
      <section class="panel-card p-5 space-y-2">
        <label for="f115-datetime-input" class="block text-sm font-semibold text-text">
          {{ t('f115.input.label') }}
        </label>
        <input
          id="f115-datetime-input"
          v-model="inputText"
          type="text"
          spellcheck="false"
          :placeholder="
            options.inputMode === 'wall-clock'
              ? t('f115.input.placeholderWall')
              : t('f115.input.placeholderUnix')
          "
          data-testid="f115-input-datetime"
          class="input-control font-mono text-base"
        />
      </section>

      <!-- Ambiguous DST explicit user choice card -->
      <section
        v-if="ambiguousDetails"
        class="panel-card p-5 border-warning/60 bg-warning/5 space-y-3"
        data-testid="f115-ambiguous-chooser"
      >
        <h2 class="text-sm font-bold text-text">
          {{ t('f115.ambiguous.title') }}
        </h2>
        <p class="text-sm text-muted">
          {{
            t('f115.ambiguous.prompt', {
              wall: ambiguousDetails.inputWallClock,
              zone: ambiguousDetails.sourceZone,
            })
          }}
        </p>
        <div class="flex flex-wrap gap-3">
          <button
            type="button"
            class="btn-primary text-xs font-mono"
            data-testid="f115-btn-choose-earlier"
            @click="chooseAmbiguousOccurrence('earlier')"
          >
            {{
              t('f115.ambiguous.chooseEarlier', {
                offset: ambiguousDetails.candidates[0].offsetFormatted,
                utc: ambiguousDetails.candidates[0].utcIso,
              })
            }}
          </button>

          <button
            type="button"
            class="btn-secondary text-xs font-mono"
            data-testid="f115-btn-choose-later"
            @click="chooseAmbiguousOccurrence('later')"
          >
            {{
              t('f115.ambiguous.chooseLater', {
                offset: ambiguousDetails.candidates[1].offsetFormatted,
                utc: ambiguousDetails.candidates[1].utcIso,
              })
            }}
          </button>
        </div>
      </section>

      <!-- Universal instant summary -->
      <section v-if="successOutput" class="panel-card p-5 space-y-4">
        <h2 class="text-sm font-semibold uppercase tracking-wider text-muted">
          {{ t('f115.summary.instantTitle') }}
        </h2>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div
            class="p-3 rounded-brand border border-border bg-background flex items-center justify-between gap-2"
          >
            <div class="min-w-0">
              <p class="text-xs text-muted">{{ t('f115.summary.utcIso') }}</p>
              <p class="font-mono text-sm font-semibold text-text truncate" data-testid="f115-utc-iso">
                {{ successOutput.utcIso }}
              </p>
            </div>
            <button
              type="button"
              class="btn-secondary !py-1 !px-2 text-xs shrink-0"
              :aria-label="`${t('tool.copy')} UTC ISO`"
              @click="copySnippet(successOutput.utcIso, 'utcIso')"
            >
              <Check
                v-if="copiedKey === 'utcIso'"
                class="w-3.5 h-3.5 text-success"
                aria-hidden="true"
              />
              <Copy v-else class="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div
            class="p-3 rounded-brand border border-border bg-background flex items-center justify-between gap-2"
          >
            <div class="min-w-0">
              <p class="text-xs text-muted">{{ t('f115.summary.unixSec') }}</p>
              <p class="font-mono text-sm font-semibold text-text truncate" data-testid="f115-unix-sec">
                {{ successOutput.unixSeconds }}
              </p>
            </div>
            <button
              type="button"
              class="btn-secondary !py-1 !px-2 text-xs shrink-0"
              :aria-label="`${t('tool.copy')} Unix seconds`"
              @click="copySnippet(String(successOutput.unixSeconds), 'unixSec')"
            >
              <Check
                v-if="copiedKey === 'unixSec'"
                class="w-3.5 h-3.5 text-success"
                aria-hidden="true"
              />
              <Copy v-else class="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div
            class="p-3 rounded-brand border border-border bg-background flex items-center justify-between gap-2"
          >
            <div class="min-w-0">
              <p class="text-xs text-muted">{{ t('f115.summary.unixMs') }}</p>
              <p class="font-mono text-sm font-semibold text-text truncate" data-testid="f115-unix-ms">
                {{ successOutput.epochMs }}
              </p>
            </div>
            <button
              type="button"
              class="btn-secondary !py-1 !px-2 text-xs shrink-0"
              :aria-label="`${t('tool.copy')} Unix ms`"
              @click="copySnippet(String(successOutput.epochMs), 'unixMs')"
            >
              <Check
                v-if="copiedKey === 'unixMs'"
                class="w-3.5 h-3.5 text-success"
                aria-hidden="true"
              />
              <Copy v-else class="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      <!-- Target comparison table -->
      <section v-if="successOutput" class="panel-card p-5 space-y-3 overflow-x-auto">
        <h2 class="text-sm font-semibold uppercase tracking-wider text-muted">
          {{ t('f115.table.title') }}
        </h2>
        <table class="w-full text-left border-collapse text-xs" data-testid="f115-zones-table">
          <thead>
            <tr class="border-b border-border text-muted">
              <th class="py-2 pr-3 font-semibold">{{ t('f115.table.zone') }}</th>
              <th class="py-2 px-3 font-semibold">{{ t('f115.table.local') }}</th>
              <th class="py-2 px-3 font-semibold">{{ t('f115.table.offset') }}</th>
              <th class="py-2 px-3 font-semibold">{{ t('f115.table.iso') }}</th>
              <th class="py-2 pl-3 font-semibold">{{ t('f115.table.sql') }}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-border font-mono">
            <tr
              v-for="(row, idx) in [successOutput.source, ...successOutput.targets]"
              :key="`${row.timeZone}-${idx}`"
              :class="idx === 0 ? 'bg-background/60' : ''"
            >
              <td class="py-3 pr-3 align-top">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="font-semibold text-text">{{ row.timeZone }}</span>
                  <span
                    v-if="idx === 0"
                    class="px-1.5 py-0.5 rounded-brand border border-primary/40 bg-primary/10 text-primary font-sans text-[11px]"
                  >
                    {{ t('f115.badge.sourceTag') }}
                  </span>
                </div>
              </td>
              <td class="py-3 px-3 align-top whitespace-nowrap text-text">
                {{ row.localDateTime }}
              </td>
              <td class="py-3 px-3 align-top whitespace-nowrap">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span>{{ row.offsetFormatted }}</span>
                  <span
                    class="px-1.5 py-0.5 rounded-brand border font-sans text-[11px]"
                    :class="
                      row.isDst
                        ? 'border-warning/50 bg-warning/10 text-warning'
                        : 'border-border bg-background text-muted'
                    "
                  >
                    {{
                      row.isDst
                        ? t('f115.badge.dstActive')
                        : row.observesDst
                          ? t('f115.badge.standardTime')
                          : t('f115.badge.noDst')
                    }}
                  </span>
                </div>
              </td>
              <td class="py-3 px-3 align-top whitespace-nowrap">
                <div class="flex items-center gap-1.5">
                  <span>{{ row.iso8601 }}</span>
                  <button
                    type="button"
                    class="text-muted hover:text-primary"
                    :aria-label="`${t('tool.copy')} ${row.iso8601}`"
                    @click="copySnippet(row.iso8601, `iso-${idx}`)"
                  >
                    <Check
                      v-if="copiedKey === `iso-${idx}`"
                      class="w-3.5 h-3.5 text-success"
                      aria-hidden="true"
                    />
                    <Copy v-else class="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </td>
              <td class="py-3 pl-3 align-top space-y-1">
                <div class="flex items-center gap-1.5">
                  <span class="truncate max-w-xs" :title="row.sqlPostgres">
                    {{ row.sqlPostgres }}
                  </span>
                  <button
                    type="button"
                    class="text-muted hover:text-primary shrink-0"
                    :aria-label="`${t('tool.copy')} PostgreSQL`"
                    @click="copySnippet(row.sqlPostgres, `pg-${idx}`)"
                  >
                    <Check
                      v-if="copiedKey === `pg-${idx}`"
                      class="w-3.5 h-3.5 text-success"
                      aria-hidden="true"
                    />
                    <Copy v-else class="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
                <div class="flex items-center gap-1.5 text-muted">
                  <span class="truncate max-w-xs" :title="row.sqlServer">
                    {{ row.sqlServer }}
                  </span>
                  <button
                    type="button"
                    class="text-muted hover:text-primary shrink-0"
                    :aria-label="`${t('tool.copy')} SQL Server`"
                    @click="copySnippet(row.sqlServer, `mssql-${idx}`)"
                  >
                    <Check
                      v-if="copiedKey === `mssql-${idx}`"
                      class="w-3.5 h-3.5 text-success"
                      aria-hidden="true"
                    />
                    <Copy v-else class="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- Consolidated export preview -->
      <section v-if="successOutput" class="panel-card p-5 space-y-3">
        <h2 class="text-sm font-semibold uppercase tracking-wider text-muted">
          {{ t('f115.output.reportLabel') }}
        </h2>
        <CodeEditorPanel
          :model-value="outputText"
          :readonly="true"
          :rows="10"
          :enable-monaco-toggle="false"
          :aria-label="t('f115.output.reportLabel')"
          test-id="f115-output-report"
        />
      </section>
    </div>
  </ToolWorkspace>
</template>
