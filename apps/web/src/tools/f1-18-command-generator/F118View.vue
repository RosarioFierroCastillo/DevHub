<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import { useI18n } from '@/i18n/useI18n';
import { ShieldCheck, Terminal, Info } from '@lucide/vue';
import { f118Manifest } from './manifest';
import {
  createDefaultCommandInput,
  generateCommand,
  type CommandGeneratorInput,
  type CommandTemplateId,
} from './engine';
import { COMMAND_SAMPLES } from './samples';

const { t, locale } = useI18n();

const TEMPLATE_OPTIONS: ReadonlyArray<CommandTemplateId> = [
  'network-info',
  'connectivity-test',
  'active-ports',
  'find-files',
  'search-text',
  'file-hash',
  'robocopy-sync',
];

const state = reactive<CommandGeneratorInput>(createDefaultCommandInput());
const sampleIdx = ref(0);

const connPortText = ref('443');
const activePortText = ref('8080');
const findMinSizeText = ref('10');
const findDaysText = ref('7');

function parseOptionalInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : Number.NaN;
}

const result = computed(() => {
  const payload: CommandGeneratorInput = {
    ...state,
    locale: locale.value,
    connectivityTest: {
      ...state.connectivityTest,
      port: parseOptionalInt(connPortText.value),
    },
    activePorts: {
      ...state.activePorts,
      filterPort: parseOptionalInt(activePortText.value),
    },
    findFiles: {
      ...state.findFiles,
      minSizeMb: parseOptionalInt(findMinSizeText.value),
      modifiedWithinDays: parseOptionalInt(findDaysText.value),
    },
  };
  return generateCommand(payload);
});

const outputText = computed(() => (result.value.ok ? result.value.data.command : ''));
const resultWarnings = computed(() => (result.value.ok ? result.value.warnings : []));
const errorMessage = computed(() => (!result.value.ok ? result.value.message : null));
const downloadFileName = computed(() =>
  state.shell === 'powershell'
    ? `comando-${state.templateId}.ps1.txt`
    : `comando-${state.templateId}.cmd.txt`
);

function applyPreset(preset: CommandGeneratorInput): void {
  Object.assign(state, preset);
  connPortText.value =
    preset.connectivityTest.port !== null ? String(preset.connectivityTest.port) : '';
  activePortText.value =
    preset.activePorts.filterPort !== null ? String(preset.activePorts.filterPort) : '';
  findMinSizeText.value =
    preset.findFiles.minSizeMb !== null ? String(preset.findFiles.minSizeMb) : '';
  findDaysText.value =
    preset.findFiles.modifiedWithinDays !== null
      ? String(preset.findFiles.modifiedWithinDays)
      : '';
}

function handleLoadSample(): void {
  const sample = COMMAND_SAMPLES[sampleIdx.value % COMMAND_SAMPLES.length];
  sampleIdx.value += 1;
  if (sample) {
    applyPreset(sample.build());
  }
}

function handleClear(): void {
  const fresh = createDefaultCommandInput();
  fresh.connectivityTest.targetHost = '';
  fresh.searchText.searchText = '';
  applyPreset(fresh);
}
</script>

<template>
  <ToolWorkspace
    :manifest="f118Manifest"
    :output-text="outputText"
    :download-file-name="downloadFileName"
    :warnings="resultWarnings"
    :error-message="errorMessage"
    :show-sensitive-notice="true"
    @load-sample="handleLoadSample"
    @clear="handleClear"
  >
    <template #options>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="space-y-1.5">
          <label for="f118-shell" class="block text-xs font-medium text-text">
            {{ t('f118.shellLabel') }}
          </label>
          <select
            id="f118-shell"
            v-model="state.shell"
            class="input-control"
            data-testid="select-shell"
          >
            <option value="powershell">{{ t('f118.shell.powershell') }}</option>
            <option value="cmd">{{ t('f118.shell.cmd') }}</option>
          </select>
        </div>

        <div class="space-y-1.5">
          <label for="f118-template" class="block text-xs font-medium text-text">
            {{ t('f118.templateLabel') }}
          </label>
          <select
            id="f118-template"
            v-model="state.templateId"
            class="input-control"
            data-testid="select-template"
          >
            <option v-for="tpl in TEMPLATE_OPTIONS" :key="tpl" :value="tpl">
              {{ t(`f118.tpl.${tpl}`) }}
            </option>
          </select>
        </div>
      </div>
    </template>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <!-- Structured Form Panel -->
      <section class="panel-card p-5 space-y-4">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-sm font-semibold uppercase tracking-wider text-muted flex items-center gap-2">
            <Terminal class="w-4 h-4 text-primary" aria-hidden="true" />
            <span>{{ t('f118.paramsTitle') }}</span>
          </h2>
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="preset in COMMAND_SAMPLES"
              :key="preset.id"
              type="button"
              class="btn-secondary text-xs py-1 px-2"
              @click="applyPreset(preset.build())"
            >
              {{ t(preset.labelKey) }}
            </button>
          </div>
        </div>

        <!-- 1. network-info -->
        <div v-if="state.templateId === 'network-info'" class="space-y-3">
          <label class="flex items-center gap-2 text-sm text-text cursor-pointer">
            <input
              v-model="state.networkInfo.detailed"
              type="checkbox"
              :disabled="state.networkInfo.dnsServersOnly"
              class="rounded border-border"
            />
            <span>{{ t('f118.net.detailed') }}</span>
          </label>
          <label class="flex items-center gap-2 text-sm text-text cursor-pointer">
            <input
              v-model="state.networkInfo.dnsServersOnly"
              type="checkbox"
              class="rounded border-border"
            />
            <span>{{ t('f118.net.dnsOnly') }}</span>
          </label>
        </div>

        <!-- 2. connectivity-test -->
        <div v-else-if="state.templateId === 'connectivity-test'" class="space-y-3">
          <div class="space-y-1">
            <label for="f118-conn-host" class="block text-xs font-medium text-text">
              {{ t('f118.conn.host') }}
            </label>
            <input
              id="f118-conn-host"
              v-model="state.connectivityTest.targetHost"
              type="text"
              class="input-control font-mono"
              data-testid="input-conn-host"
              placeholder="192.0.2.45"
            />
          </div>

          <label class="flex items-center gap-2 text-sm text-text cursor-pointer">
            <input
              v-model="state.connectivityTest.dnsOnly"
              type="checkbox"
              class="rounded border-border"
            />
            <span>{{ t('f118.conn.dnsOnly') }}</span>
          </label>

          <div
            v-if="!state.connectivityTest.dnsOnly"
            class="grid grid-cols-1 sm:grid-cols-2 gap-3"
          >
            <div class="space-y-1">
              <label for="f118-conn-port" class="block text-xs font-medium text-text">
                {{ t('f118.conn.port') }}
              </label>
              <input
                id="f118-conn-port"
                v-model="connPortText"
                type="text"
                inputmode="numeric"
                class="input-control font-mono"
                placeholder="443"
              />
            </div>
            <div class="space-y-1">
              <label for="f118-conn-count" class="block text-xs font-medium text-text">
                {{ t('f118.conn.pingCount') }}
              </label>
              <input
                id="f118-conn-count"
                v-model.number="state.connectivityTest.pingCount"
                type="number"
                min="1"
                max="20"
                class="input-control font-mono"
              />
            </div>
          </div>
        </div>

        <!-- 3. active-ports -->
        <div v-else-if="state.templateId === 'active-ports'" class="space-y-3">
          <div class="space-y-1">
            <label for="f118-ports-filter" class="block text-xs font-medium text-text">
              {{ t('f118.ports.filterPort') }}
            </label>
            <input
              id="f118-ports-filter"
              v-model="activePortText"
              type="text"
              inputmode="numeric"
              class="input-control font-mono"
              placeholder="8080"
            />
          </div>
          <label class="flex items-center gap-2 text-sm text-text cursor-pointer">
            <input
              v-model="state.activePorts.includeProcessId"
              type="checkbox"
              class="rounded border-border"
            />
            <span>{{ t('f118.ports.includePid') }}</span>
          </label>
        </div>

        <!-- 4. find-files -->
        <div v-else-if="state.templateId === 'find-files'" class="space-y-3">
          <div class="space-y-1">
            <label for="f118-find-path" class="block text-xs font-medium text-text">
              {{ t('f118.find.basePath') }}
            </label>
            <input
              id="f118-find-path"
              v-model="state.findFiles.basePath"
              type="text"
              class="input-control font-mono"
            />
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div class="space-y-1">
              <label for="f118-find-mask" class="block text-xs font-medium text-text">
                {{ t('f118.find.filePattern') }}
              </label>
              <input
                id="f118-find-mask"
                v-model="state.findFiles.filePattern"
                type="text"
                class="input-control font-mono"
              />
            </div>
            <div class="space-y-1">
              <label for="f118-find-size" class="block text-xs font-medium text-text">
                {{ t('f118.find.minSizeMb') }}
              </label>
              <input
                id="f118-find-size"
                v-model="findMinSizeText"
                type="text"
                inputmode="numeric"
                class="input-control font-mono"
              />
            </div>
            <div class="space-y-1">
              <label for="f118-find-days" class="block text-xs font-medium text-text">
                {{ t('f118.find.modifiedDays') }}
              </label>
              <input
                id="f118-find-days"
                v-model="findDaysText"
                type="text"
                inputmode="numeric"
                class="input-control font-mono"
              />
            </div>
          </div>
          <label class="flex items-center gap-2 text-sm text-text cursor-pointer">
            <input
              v-model="state.findFiles.recursive"
              type="checkbox"
              class="rounded border-border"
            />
            <span>{{ t('f118.find.recursive') }}</span>
          </label>
        </div>

        <!-- 5. search-text -->
        <div v-else-if="state.templateId === 'search-text'" class="space-y-3">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="space-y-1">
              <label for="f118-search-path" class="block text-xs font-medium text-text">
                {{ t('f118.search.targetPath') }}
              </label>
              <input
                id="f118-search-path"
                v-model="state.searchText.targetPath"
                type="text"
                class="input-control font-mono"
              />
            </div>
            <div class="space-y-1">
              <label for="f118-search-mask" class="block text-xs font-medium text-text">
                {{ t('f118.search.filePattern') }}
              </label>
              <input
                id="f118-search-mask"
                v-model="state.searchText.filePattern"
                type="text"
                class="input-control font-mono"
              />
            </div>
          </div>
          <div class="space-y-1">
            <label for="f118-search-needle" class="block text-xs font-medium text-text">
              {{ t('f118.search.searchText') }}
            </label>
            <input
              id="f118-search-needle"
              v-model="state.searchText.searchText"
              type="text"
              class="input-control font-mono"
              data-testid="input-search-needle"
            />
          </div>
          <div class="flex flex-wrap gap-4">
            <label class="flex items-center gap-2 text-sm text-text cursor-pointer">
              <input
                v-model="state.searchText.caseSensitive"
                type="checkbox"
                class="rounded border-border"
              />
              <span>{{ t('f118.search.caseSensitive') }}</span>
            </label>
            <label class="flex items-center gap-2 text-sm text-text cursor-pointer">
              <input
                v-model="state.searchText.recursive"
                type="checkbox"
                class="rounded border-border"
              />
              <span>{{ t('f118.search.recursive') }}</span>
            </label>
          </div>
        </div>

        <!-- 6. file-hash -->
        <div v-else-if="state.templateId === 'file-hash'" class="space-y-3">
          <div class="space-y-1">
            <label for="f118-hash-path" class="block text-xs font-medium text-text">
              {{ t('f118.hash.filePath') }}
            </label>
            <input
              id="f118-hash-path"
              v-model="state.fileHash.filePath"
              type="text"
              class="input-control font-mono"
            />
          </div>
          <div class="space-y-1">
            <label for="f118-hash-alg" class="block text-xs font-medium text-text">
              {{ t('f118.hash.algorithm') }}
            </label>
            <select
              id="f118-hash-alg"
              v-model="state.fileHash.algorithm"
              class="input-control font-mono"
            >
              <option value="SHA256">SHA256</option>
              <option value="SHA384">SHA384</option>
              <option value="SHA512">SHA512</option>
            </select>
          </div>
        </div>

        <!-- 7. robocopy-sync -->
        <div v-else-if="state.templateId === 'robocopy-sync'" class="space-y-3">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="space-y-1">
              <label for="f118-robo-src" class="block text-xs font-medium text-text">
                {{ t('f118.robo.source') }}
              </label>
              <input
                id="f118-robo-src"
                v-model="state.robocopySync.source"
                type="text"
                class="input-control font-mono"
              />
            </div>
            <div class="space-y-1">
              <label for="f118-robo-dst" class="block text-xs font-medium text-text">
                {{ t('f118.robo.destination') }}
              </label>
              <input
                id="f118-robo-dst"
                v-model="state.robocopySync.destination"
                type="text"
                class="input-control font-mono"
              />
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div class="space-y-1">
              <label for="f118-robo-mask" class="block text-xs font-medium text-text">
                {{ t('f118.robo.fileMask') }}
              </label>
              <input
                id="f118-robo-mask"
                v-model="state.robocopySync.fileMask"
                type="text"
                class="input-control font-mono"
              />
            </div>
            <div class="space-y-1">
              <label for="f118-robo-retries" class="block text-xs font-medium text-text">
                {{ t('f118.robo.retries') }}
              </label>
              <input
                id="f118-robo-retries"
                v-model.number="state.robocopySync.retries"
                type="number"
                min="0"
                max="100"
                class="input-control font-mono"
              />
            </div>
            <div class="space-y-1">
              <label for="f118-robo-wait" class="block text-xs font-medium text-text">
                {{ t('f118.robo.waitSeconds') }}
              </label>
              <input
                id="f118-robo-wait"
                v-model.number="state.robocopySync.waitSeconds"
                type="number"
                min="0"
                max="300"
                class="input-control font-mono"
              />
            </div>
          </div>

          <div class="space-y-1">
            <label for="f118-robo-log" class="block text-xs font-medium text-text">
              {{ t('f118.robo.logPath') }}
            </label>
            <input
              id="f118-robo-log"
              v-model="state.robocopySync.logPath"
              type="text"
              class="input-control font-mono"
            />
          </div>

          <div class="space-y-2 pt-1">
            <label class="flex items-center gap-2 text-sm font-medium text-text cursor-pointer">
              <input
                v-model="state.robocopySync.listOnlyDryRun"
                type="checkbox"
                class="rounded border-border"
                data-testid="checkbox-robocopy-dryrun"
              />
              <span>{{ t('f118.robo.dryRun') }}</span>
            </label>
            <label class="flex items-center gap-2 text-sm text-text cursor-pointer">
              <input
                v-model="state.robocopySync.includeSubdirs"
                type="checkbox"
                class="rounded border-border"
              />
              <span>{{ t('f118.robo.includeSubdirs') }}</span>
            </label>
            <label class="flex items-center gap-2 text-sm text-text cursor-pointer">
              <input
                v-model="state.robocopySync.restartable"
                type="checkbox"
                class="rounded border-border"
              />
              <span>{{ t('f118.robo.restartable') }}</span>
            </label>
          </div>
        </div>
      </section>

      <!-- Output & Flag-by-flag explanation panel -->
      <section class="panel-card p-5 space-y-4">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-sm font-semibold uppercase tracking-wider text-muted">
            {{ t('f118.outputCommandTitle') }}
          </h2>
          <span
            v-if="result.ok"
            class="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-brand border"
            :class="
              result.data.isReadOnlyDiagnostic
                ? 'border-success/40 bg-success/10 text-success'
                : 'border-warning/40 bg-warning/10 text-warning'
            "
          >
            <ShieldCheck class="w-3.5 h-3.5" aria-hidden="true" />
            <span>{{
              result.data.isReadOnlyDiagnostic ? t('f118.badgeReadOnly') : t('f118.badgeWrite')
            }}</span>
          </span>
        </div>

        <pre
          v-if="result.ok"
          data-testid="command-output-box"
          class="p-4 rounded-brand border border-border bg-background font-mono text-xs sm:text-sm text-text overflow-x-auto whitespace-pre-wrap break-all"
        >{{ result.data.command }}</pre>
        <p v-else class="text-sm text-muted">
          {{ t('tool.noOutputYet') }}
        </p>

        <div v-if="result.ok" class="space-y-3">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
            <Info class="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            <span>{{ t('f118.explanationsTitle') }}</span>
          </h3>
          <dl class="divide-y divide-border rounded-brand border border-border bg-background">
            <div
              v-for="(item, idx) in result.data.explanations"
              :key="idx"
              class="p-3 space-y-1 text-xs"
            >
              <dt class="font-mono font-semibold text-primary break-all">{{ item.token }}</dt>
              <dd class="text-text">{{ item.description }}</dd>
            </div>
          </dl>

          <div class="space-y-1.5 pt-1">
            <h3 class="text-xs font-semibold uppercase tracking-wider text-muted">
              {{ t('f118.safetyTitle') }}
            </h3>
            <ul class="list-disc pl-5 space-y-1 text-xs text-muted">
              <li v-for="(note, idx) in result.data.safetyNotes" :key="idx">{{ note }}</li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  </ToolWorkspace>
</template>
