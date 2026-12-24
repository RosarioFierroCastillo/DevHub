<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { ArrowDown, ArrowUp, Download, Play, Plus, Upload, X } from '@lucide/vue';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import { pick } from '@/core/schema/schemaTool';
import { downloadBlob, sanitizeFileName } from '@/core/security';
import { useI18n } from '@/i18n/useI18n';
import { checkContracts, defaultOptions, exportRecipe, importRecipe, MAX_STEPS, runWorkflow, type RecipeStep, type WorkflowRun } from './engine';
import { f311Tool } from './index';
import { findStep, STEPS } from './steps';

const PREVIEW = 20_000;
const { t, locale } = useI18n();
const tr = (es: string, en: string) => (locale.value === 'en' ? en : es);

const input = ref('');
const name = ref('');
const steps = ref<Array<RecipeStep & { key: number }>>([]);
const chosen = ref(STEPS[0]!.id);
const result = shallowRef<WorkflowRun | null>(null);
const error = ref<string | null>(null);
const running = ref(false);
let nextKey = 0;
let controller: AbortController | null = null;

const conflict = computed(() => checkContracts(steps.value, tr));
const failure = computed(() => conflict.value ?? result.value?.failure ?? null);
const errorMessage = computed(() => error.value ?? (failure.value ? t('f311.failed', { n: failure.value.step + 1, message: failure.value.message }) : null));
const finalText = computed(() => (result.value && !result.value.failure ? (result.value.outcomes.at(-1)?.text ?? '') : ''));
const warnings = computed(() => [...new Set(result.value?.outcomes.flatMap((o) => o.warnings) ?? [])]);
const preview = (s: string) => s.slice(0, PREVIEW);
const title = (id: string) => pick(findStep(id)!.title, locale.value);

function cancel(): void {
  controller?.abort();
  controller = null;
  running.value = false;
}
// A result only stays while it matches what is on screen
watch([input, steps, locale], () => {
  cancel();
  result.value = null;
  error.value = null;
}, { deep: true });
onBeforeUnmount(cancel);

function add(id = chosen.value, options = defaultOptions(findStep(id)!)): void {
  if (steps.value.length < MAX_STEPS) steps.value.push({ key: nextKey++, id, options: { ...options } });
}
function move(i: number, delta: number): void {
  const [s] = steps.value.splice(i, 1);
  if (s) steps.value.splice(Math.max(0, i + delta), 0, s);
}

async function run(): Promise<void> {
  cancel();
  const own = new AbortController();
  controller = own;
  running.value = true;
  error.value = null;
  const r = await runWorkflow(input.value, steps.value.map((s) => ({ id: s.id, options: { ...s.options } })), own.signal, tr);
  if (own.signal.aborted) return;
  running.value = false;
  if (r.ok) result.value = r.data;
  else error.value = r.message;
}

function save(): void {
  downloadBlob(exportRecipe(name.value, steps.value), sanitizeFileName(`${name.value.trim() || 'flujo'}.json`), 'application/json');
}
async function open(event: Event): Promise<void> {
  const el = event.target as HTMLInputElement;
  const file = el.files?.[0];
  el.value = '';
  if (!file) return;
  if (file.size > 100_000) {
    error.value = t('f311.tooBig');
    return;
  }
  const r = importRecipe(await file.text(), tr);
  if (!r.ok) {
    error.value = r.message;
    return;
  }
  name.value = r.data.name;
  steps.value = [];
  for (const s of r.data.steps) add(s.id, s.options);
}

function clearAll(): void {
  input.value = '';
  name.value = '';
  steps.value = [];
}
function loadSample(): void {
  clearAll();
  input.value = 'Contactos: luis@example.test, ana@example.test\nCopia a ANA@example.test y luis@example.test';
  name.value = tr('Correos a IN de SQL', 'Emails to SQL IN');
  add('case', { to: 'lower' });
  add('extract', { kind: 'email' });
  add('sort-lines');
  add('sql-in', { column: 'Correo', values: 'text' });
}
</script>

<template>
  <ToolWorkspace
    :manifest="f311Tool.manifest"
    :output-text="finalText"
    download-file-name="resultado.txt"
    :warnings="warnings"
    :error-message="errorMessage"
    :current-input-length="input.length"
    @load-sample="loadSample"
    @clear="clearAll"
  >
    <section class="panel-card p-5 space-y-2">
      <label for="f311-input" class="text-sm font-semibold text-text">{{ t('f311.input') }}</label>
      <textarea id="f311-input" v-model="input" rows="7" spellcheck="false" class="input-control font-mono text-xs resize-y" data-testid="f311-input" />
    </section>

    <section class="panel-card p-5 space-y-4">
      <h2 class="text-sm font-semibold uppercase tracking-wider text-muted">{{ t('f311.steps') }}</h2>
      <p v-if="steps.length === 0" class="text-sm text-muted">{{ t('f311.none') }}</p>
      <ol class="space-y-3" data-testid="f311-steps">
        <li v-for="(s, i) in steps" :key="s.key" class="border rounded-brand p-3 space-y-2" :class="failure?.step === i ? 'border-danger' : 'border-border'">
          <div class="flex items-center justify-between gap-2">
            <span class="text-sm font-semibold text-text">{{ i + 1 }}. {{ title(s.id) }}</span>
            <span class="flex gap-1 shrink-0">
              <button type="button" class="p-1 text-muted hover:text-primary disabled:opacity-40" :disabled="i === 0" :aria-label="t('f311.up', { n: i + 1 })" @click="move(i, -1)"><ArrowUp class="w-4 h-4" aria-hidden="true" /></button>
              <button type="button" class="p-1 text-muted hover:text-primary disabled:opacity-40" :disabled="i === steps.length - 1" :aria-label="t('f311.down', { n: i + 1 })" @click="move(i, 1)"><ArrowDown class="w-4 h-4" aria-hidden="true" /></button>
              <button type="button" class="p-1 text-muted hover:text-danger" :aria-label="t('f311.remove', { n: i + 1 })" @click="steps.splice(i, 1)"><X class="w-4 h-4" aria-hidden="true" /></button>
            </span>
          </div>
          <div v-if="findStep(s.id)?.options?.length" class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div v-for="o in findStep(s.id)!.options" :key="o.key">
              <label :for="`f311-${s.key}-${o.key}`" class="block text-xs font-medium text-muted">{{ pick(o.label, locale) }}</label>
              <select v-if="o.choices" :id="`f311-${s.key}-${o.key}`" v-model="s.options[o.key]" class="input-control text-sm">
                <option v-for="[value, label] in o.choices" :key="value" :value="value">{{ pick(label, locale) }}</option>
              </select>
              <input v-else :id="`f311-${s.key}-${o.key}`" v-model="s.options[o.key]" type="text" maxlength="1000" autocomplete="off" spellcheck="false" class="input-control text-sm" />
            </div>
          </div>
        </li>
      </ol>
      <div class="flex flex-wrap gap-2 items-end">
        <div class="grow">
          <label for="f311-new" class="block text-xs font-medium text-muted">{{ t('f311.add') }}</label>
          <select id="f311-new" v-model="chosen" class="input-control text-sm" data-testid="f311-new">
            <option v-for="s in STEPS" :key="s.id" :value="s.id">{{ pick(s.title, locale) }}</option>
          </select>
        </div>
        <button type="button" class="btn-secondary text-sm" data-testid="f311-add" :disabled="steps.length >= MAX_STEPS" @click="add()">
          <Plus class="w-4 h-4" aria-hidden="true" /><span>{{ t('f311.add') }}</span>
        </button>
      </div>
      <div class="flex flex-wrap gap-2 items-end border-t border-border pt-4">
        <div class="grow">
          <label for="f311-name" class="block text-xs font-medium text-muted">{{ t('f311.name') }}</label>
          <input id="f311-name" v-model="name" type="text" maxlength="80" autocomplete="off" class="input-control text-sm" />
        </div>
        <button type="button" class="btn-secondary text-sm" data-testid="f311-export" :disabled="steps.length === 0" @click="save">
          <Download class="w-4 h-4" aria-hidden="true" /><span>{{ t('f311.export') }}</span>
        </button>
        <label class="btn-secondary text-sm cursor-pointer focus-within:border-primary">
          <Upload class="w-4 h-4" aria-hidden="true" /><span>{{ t('f311.import') }}</span>
          <input type="file" accept=".json,application/json" class="sr-only" data-testid="f311-import" @change="open" />
        </label>
      </div>
      <p class="text-xs text-muted">{{ t('f311.recipeNote') }}</p>
    </section>

    <div class="flex gap-2">
      <button type="button" class="btn-primary" data-testid="f311-run" :disabled="running || steps.length === 0 || conflict !== null" @click="run">
        <Play class="w-4 h-4" aria-hidden="true" /><span>{{ running ? t('f311.running') : t('f311.run') }}</span>
      </button>
      <button v-if="running" type="button" class="btn-secondary" @click="cancel">{{ t('f311.cancel') }}</button>
    </div>

    <section v-if="result && result.outcomes.length > 0" class="panel-card p-5 space-y-3" data-testid="f311-output" aria-live="polite">
      <details v-for="(o, i) in result.outcomes" :key="i" class="border border-border rounded-brand p-3" :open="i === result.outcomes.length - 1">
        <summary class="cursor-pointer text-sm font-semibold text-text">
          {{ i === steps.length - 1 ? t('f311.final') : t('f311.intermediate', { n: i + 1, title: title(steps[i]!.id), kind: o.kind }) }}
        </summary>
        <pre class="mt-2 text-xs font-mono text-text whitespace-pre-wrap break-all max-h-80 overflow-auto">{{ preview(o.text) }}</pre>
        <p v-if="o.text.length > PREVIEW" class="text-xs text-muted">{{ t('f311.truncated', { count: PREVIEW }) }}</p>
      </details>
    </section>
  </ToolWorkspace>
</template>
