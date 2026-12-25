<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { fail, type ToolManifest, type ToolResult } from '@/core/contracts';
import { formatBytes, LIMITS } from '@/core/limits';
import { downloadBlob } from '@/core/security';
import {
  createContext,
  defaultValues,
  pick,
  ToolValues,
  type FieldDef,
  type FieldValue,
  type InputFile,
  type OutputFile,
  type SchemaToolDefinition,
  type ToolOutput,
} from '@/core/schema/schemaTool';
import { useI18n } from '@/i18n/useI18n';
import { useAppStore } from '@/stores/appStore';
import { findToolBySlug } from '@/tools/registry';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import ValueTree from '@/components/tool/ValueTree.vue';
import { ArrowDown, ArrowUp, Download, Play, Upload, X } from '@lucide/vue';

// Carries the PDF reader, which only a few tools need
const PdfViewer = defineAsyncComponent(() => import('@/components/pdf/PdfViewer.vue'));

const props = defineProps<{ definition: SchemaToolDefinition; manifest: ToolManifest }>();
const { t, locale } = useI18n();

const MAX_ROWS_SHOWN = 500;
/** Longer texts freeze the page when they are drawn */
const MAX_TEXT_SHOWN = 200_000;
const MAX_TOTAL_FILE_BYTES = LIMITS.MAX_FILE_BYTES * 4;
const values = reactive<Record<string, FieldValue>>(defaultValues(props.definition));
const result = shallowRef<ToolResult<ToolOutput> | null>(null);
const running = ref(false);
const fileError = ref<string | null>(null);
const previews = shallowRef<Array<{ url: string; name: string }>>([]);
const manual = props.definition.mode === 'manual';
const idPrefix = props.definition.id.toLowerCase();
let controller: AbortController | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

const tr = (es: string, en: string) => (locale.value === 'en' ? en : es);
const accessor = computed(() => new ToolValues({ ...values }));
const visibleFields = computed(() =>
  props.definition.fields.filter((f) => !f.showIf || f.showIf(accessor.value))
);
const bigFields = computed(() =>
  visibleFields.value.filter((f) => f.kind === 'textarea' || f.kind === 'files')
);
const optionFields = computed(() =>
  visibleFields.value.filter((f) => f.kind !== 'textarea' && f.kind !== 'files')
);
const inputLength = computed(() =>
  Object.values(values).reduce((n, v) => n + (typeof v === 'string' ? v.length : 0), 0)
);
const output = computed(() => (result.value?.ok ? result.value.data : null));
const errorMessage = computed(
  () => fileError.value ?? (result.value && !result.value.ok ? result.value.message : null)
);
const store = useAppStore();
const links = computed(() =>
  (output.value?.links ?? []).flatMap((slug) => {
    const m = findToolBySlug(slug)?.manifest;
    return m && store.isToolEnabled(m.id, m.phase) ? [{ slug, title: t(m.titleKey) }] : [];
  })
);
const warnings = computed(() => (result.value?.ok ? result.value.warnings : []));

const tableText = computed(() =>
  (output.value?.tables ?? [])
    .map((tb) =>
      [...(tb.title ? [tb.title] : []), tb.headers.join('\t'), ...tb.rows.map((r) => r.join('\t'))].join('\n')
    )
    .join('\n\n')
);
const outputText = computed(() => {
  const o = output.value;
  if (!o) return '';
  if (o.text !== undefined) return o.text;
  // A second download button, only for the figures, would be taken for the one of the file
  if ((o.files ?? []).length > 0) return '';
  const stats = (o.stats ?? []).map(([k, v]) => `${k}: ${v}`).join('\n');
  return [stats, tableText.value].filter((s) => s.length > 0).join('\n\n');
});

const pdfs = computed(() => output.value?.pdfs ?? (output.value?.files ?? []).filter((f) => f.mime === 'application/pdf'));
/** The viewer has its own download button */
const otherFiles = computed(() => (output.value?.files ?? []).filter((f) => pdfs.value.length > 1 || !pdfs.value.includes(f)));
const shownText = computed(() => output.value?.text?.slice(0, MAX_TEXT_SHOWN) ?? '');

function isMissingRequired(): boolean {
  return (props.definition.required ?? []).some((key) => {
    const v = values[key];
    return typeof v === 'string' ? v.length === 0 : Array.isArray(v) && v.length === 0;
  });
}

function cancel(): void {
  controller?.abort();
  controller = null;
  running.value = false;
}

async function execute(): Promise<void> {
  cancel();
  if (!manual && isMissingRequired()) {
    result.value = null;
    return;
  }
  const own = new AbortController();
  controller = own;
  running.value = true;
  let res: ToolResult<ToolOutput>;
  try {
    res = await props.definition.run(accessor.value, createContext(locale.value, own.signal));
  } catch (err) {
    res = fail('UNEXPECTED', err instanceof Error ? err.message : String(err));
  }
  if (own.signal.aborted) return;
  result.value = res;
  running.value = false;
}

watch(
  [() => ({ ...values }), locale],
  () => {
    clearTimeout(timer);
    fileError.value = null;
    if (manual) {
      cancel();
      result.value = null;
      return;
    }
    timer = setTimeout(() => void execute(), 150);
  },
  { immediate: true }
);

function revokePreviews(): void {
  for (const p of previews.value) URL.revokeObjectURL(p.url);
}
watch(output, (o) => {
  revokePreviews();
  previews.value = (o?.files ?? [])
    .filter((f) => /^image\/(png|jpeg|webp)$/.test(f.mime))
    .slice(0, 12)
    .map((f) => ({
      name: f.name,
      url: URL.createObjectURL(new Blob([f.bytes.slice().buffer], { type: f.mime })),
    }));
});
onBeforeUnmount(() => {
  clearTimeout(timer);
  cancel();
  revokePreviews();
});

function onFiles(field: FieldDef, event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const picked = Array.from(input.files ?? []);
  input.value = '';
  return addFiles(field, picked);
}
async function addFiles(field: FieldDef, picked: File[]): Promise<void> {
  if (picked.length === 0) return;
  const current = field.multiple ? (values[field.key] as InputFile[]) : [];
  const total = current.reduce((n, f) => n + f.bytes.length, 0) + picked.reduce((n, f) => n + f.size, 0);
  if (picked.some((f) => f.size > LIMITS.MAX_FILE_BYTES) || total > MAX_TOTAL_FILE_BYTES) {
    fileError.value = tr(
      `Cada archivo admite hasta ${formatBytes(LIMITS.MAX_FILE_BYTES)} y el total hasta ${formatBytes(MAX_TOTAL_FILE_BYTES)}.`,
      `Each file may be up to ${formatBytes(LIMITS.MAX_FILE_BYTES)} and the total up to ${formatBytes(MAX_TOTAL_FILE_BYTES)}.`
    );
    return;
  }
  const loaded = await Promise.all(
    picked.map(async (f) => ({
      name: f.name,
      type: f.type,
      lastModified: f.lastModified,
      bytes: new Uint8Array(await f.arrayBuffer()),
    }))
  );
  values[field.key] = [...current, ...loaded];
}

const pasteField = props.definition.fields.find((f) => f.paste);
async function onPaste(event: ClipboardEvent): Promise<void> {
  const files = Array.from(event.clipboardData?.files ?? []);
  if (!pasteField || files.length === 0) return;
  event.preventDefault();
  await addFiles(pasteField, files);
  if (!manual) return;
  await nextTick();
  await execute();
}
if (pasteField) window.addEventListener('paste', onPaste);
onBeforeUnmount(() => window.removeEventListener('paste', onPaste));

async function onTextUpload(field: FieldDef, event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (file.size > LIMITS.MAX_FILE_BYTES) {
    fileError.value = tr('El archivo excede 25 MiB.', 'File exceeds 25 MiB.');
    return;
  }
  values[field.key] = await file.text();
}

function moveFile(key: string, index: number, delta: number): void {
  const list = [...(values[key] as InputFile[])];
  const target = index + delta;
  const a = list[index];
  const b = list[target];
  if (!a || !b) return;
  list[index] = b;
  list[target] = a;
  values[key] = list;
}
function removeFile(key: string, index: number): void {
  values[key] = (values[key] as InputFile[]).filter((_, i) => i !== index);
}

async function loadSample(): Promise<void> {
  Object.assign(values, defaultValues(props.definition), await props.definition.sample());
  if (manual) {
    await nextTick();
    await execute();
  }
}
function clearAll(): void {
  Object.assign(values, defaultValues(props.definition));
}
function saveFile(f: OutputFile): void {
  downloadBlob(f.bytes.slice().buffer, f.name, f.mime);
}
function setText(key: string, event: Event): void {
  values[key] = (event.target as HTMLInputElement).value;
}
</script>

<template>
  <ToolWorkspace
    :manifest="manifest"
    :output-text="outputText"
    :download-file-name="definition.fileName ?? 'resultado.txt'"
    :download-mime-type="definition.mimeType ?? 'text/plain;charset=utf-8'"
    :warnings="warnings"
    :error-message="errorMessage"
    :current-input-length="inputLength"
    :show-sensitive-notice="definition.sensitive"
    @load-sample="loadSample"
    @clear="clearAll"
  >
    <template v-if="optionFields.length > 0" #options>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div v-for="f in optionFields" :key="f.key" class="space-y-1">
          <label
            v-if="f.kind === 'checkbox'"
            class="inline-flex items-center gap-2 text-sm text-text cursor-pointer sm:pt-6"
          >
            <input
              type="checkbox"
              class="rounded-brand border-border"
              :checked="values[f.key] === true"
              :data-testid="`${idPrefix}-${f.key}`"
              @change="values[f.key] = ($event.target as HTMLInputElement).checked"
            />
            <span>{{ pick(f.label, locale) }}</span>
          </label>
          <template v-else>
            <label :for="`${idPrefix}-${f.key}`" class="block text-xs font-medium text-muted">
              {{ pick(f.label, locale) }}
            </label>
            <select
              v-if="f.kind === 'select'"
              :id="`${idPrefix}-${f.key}`"
              class="input-control text-sm"
              :value="values[f.key]"
              :data-testid="`${idPrefix}-${f.key}`"
              @change="setText(f.key, $event)"
            >
              <option v-for="[value, label] in f.options ?? []" :key="value" :value="value">
                {{ pick(label, locale) }}
              </option>
            </select>
            <input
              v-else
              :id="`${idPrefix}-${f.key}`"
              :type="f.kind === 'datetime' ? 'datetime-local' : f.kind"
              :step="f.kind === 'number' ? 'any' : f.kind === 'datetime' ? '1' : undefined"
              :value="values[f.key]"
              :placeholder="f.placeholder"
              :autocomplete="f.kind === 'password' ? 'new-password' : 'off'"
              spellcheck="false"
              class="input-control text-sm"
              :data-testid="`${idPrefix}-${f.key}`"
              @input="setText(f.key, $event)"
            />
          </template>
          <p v-if="f.help" class="text-xs text-muted">{{ pick(f.help, locale) }}</p>
        </div>
      </div>
    </template>

    <section v-if="bigFields.length > 0" class="panel-card p-5 space-y-5">
      <h2 class="text-sm font-semibold uppercase tracking-wider text-muted">
        {{ t('tool.stepInput') }}
      </h2>
      <div class="grid grid-cols-1 gap-5" :class="bigFields.length > 1 ? 'lg:grid-cols-2' : ''">
        <div v-for="f in bigFields" :key="f.key" class="space-y-2 min-w-0">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <label :for="`${idPrefix}-${f.key}`" class="text-sm font-semibold text-text">
              {{ pick(f.label, locale) }}
            </label>
            <label v-if="f.upload" class="btn-secondary text-xs cursor-pointer py-1">
              <Upload class="w-3.5 h-3.5" aria-hidden="true" />
              <span>{{ t('tool.uploadFile') }}</span>
              <input type="file" class="sr-only" :accept="f.upload" @change="onTextUpload(f, $event)" />
            </label>
          </div>
          <textarea
            v-if="f.kind === 'textarea'"
            :id="`${idPrefix}-${f.key}`"
            :rows="f.rows ?? 9"
            :value="(values[f.key] as string)"
            :placeholder="f.placeholder"
            spellcheck="false"
            class="input-control font-mono text-xs leading-relaxed resize-y"
            :data-testid="`${idPrefix}-${f.key}`"
            @input="setText(f.key, $event)"
          />
          <template v-else>
            <input
              :id="`${idPrefix}-${f.key}`"
              type="file"
              :accept="f.accept"
              :multiple="f.multiple"
              class="input-control text-sm"
              :data-testid="`${idPrefix}-${f.key}`"
              @change="onFiles(f, $event)"
            />
            <ol class="space-y-1 max-h-72 overflow-y-auto">
              <li
                v-for="(file, i) in (values[f.key] as InputFile[])"
                :key="`${i}-${file.name}`"
                class="flex items-center justify-between gap-2 text-xs border border-border rounded-brand px-2 py-1"
              >
                <span class="truncate text-text">
                  {{ i + 1 }}. {{ file.name }}
                  <span class="text-muted">({{ formatBytes(file.bytes.length) }})</span>
                </span>
                <span class="flex items-center gap-1 shrink-0">
                  <button
                    v-if="f.multiple"
                    type="button"
                    class="p-1 text-muted hover:text-primary"
                    :aria-label="tr(`Subir ${file.name}`, `Move ${file.name} up`)"
                    @click="moveFile(f.key, i, -1)"
                  >
                    <ArrowUp class="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    v-if="f.multiple"
                    type="button"
                    class="p-1 text-muted hover:text-primary"
                    :aria-label="tr(`Bajar ${file.name}`, `Move ${file.name} down`)"
                    @click="moveFile(f.key, i, 1)"
                  >
                    <ArrowDown class="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    class="p-1 text-muted hover:text-danger"
                    :aria-label="tr(`Quitar ${file.name}`, `Remove ${file.name}`)"
                    @click="removeFile(f.key, i)"
                  >
                    <X class="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </span>
              </li>
            </ol>
          </template>
          <p v-if="f.help" class="text-xs text-muted">{{ pick(f.help, locale) }}</p>
        </div>
      </div>
    </section>

    <div v-if="manual" class="flex gap-2">
      <button
        type="button"
        class="btn-primary"
        :disabled="running"
        :data-testid="`${idPrefix}-run`"
        @click="execute"
      >
        <Play class="w-4 h-4" aria-hidden="true" />
        <span>{{ running ? tr('Procesando…', 'Working…') : t('tool.execute') }}</span>
      </button>
      <button v-if="running" type="button" class="btn-secondary" @click="cancel">
        {{ tr('Cancelar', 'Cancel') }}
      </button>
    </div>

    <section
      v-if="output && Object.keys(output).length > 0"
      class="panel-card p-5 space-y-4"
      :data-testid="`${idPrefix}-output`"
      aria-live="polite"
    >
      <h2 class="text-sm font-semibold uppercase tracking-wider text-muted">
        {{ t('tool.stepOutput') }}
      </h2>
      <dl
        v-if="output.stats && output.stats.length > 0"
        class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
      >
        <div v-for="[label, value] in output.stats" :key="label" class="border border-border rounded-brand p-3">
          <dt class="text-xs text-muted">{{ label }}</dt>
          <dd class="text-sm font-semibold font-mono text-text break-all">{{ value }}</dd>
        </div>
      </dl>

      <nav v-if="links.length > 0" class="space-y-2" :aria-label="tr('Herramientas sugeridas', 'Suggested tools')">
        <h3 class="text-sm font-semibold text-text">{{ tr('Herramientas sugeridas', 'Suggested tools') }}</h3>
        <div class="flex flex-wrap gap-2">
          <RouterLink v-for="l in links" :key="l.slug" :to="`/herramientas/${l.slug}`" class="btn-secondary text-xs">
            {{ l.title }}
          </RouterLink>
        </div>
      </nav>

      <ValueTree v-if="output.tree" :node="output.tree" />

      <iframe
        v-if="output.html !== undefined"
        :srcdoc="output.html"
        sandbox=""
        :title="tr('Vista previa', 'Preview')"
        class="w-full h-96 border border-border rounded-brand bg-surface"
      />

      <div v-if="previews.length > 0" class="grid grid-cols-2 md:grid-cols-3 gap-3">
        <img
          v-for="p in previews"
          :key="p.url"
          :src="p.url"
          :alt="p.name"
          class="border border-border rounded-brand max-h-64 object-contain w-full"
        />
      </div>

      <ul v-if="otherFiles.length > 0" class="space-y-2">
        <li
          v-for="(f, i) in otherFiles"
          :key="`${i}-${f.name}`"
          class="flex flex-wrap items-center justify-between gap-2 border border-border rounded-brand p-3 text-sm"
        >
          <span class="text-text break-all">
            {{ f.name }} <span class="text-muted">({{ formatBytes(f.bytes.length) }})</span>
          </span>
          <button type="button" class="btn-primary text-xs" @click="saveFile(f)">
            <Download class="w-4 h-4" aria-hidden="true" />
            <span>{{ t('tool.download') }}</span>
          </button>
        </li>
      </ul>

      <!-- On phones it goes from edge to edge of the card -->
      <div v-if="pdfs.length > 0" class="-mx-5 sm:mx-0"><PdfViewer :files="pdfs" /></div>

      <div v-for="(tb, i) in output.tables ?? []" :key="i" class="space-y-2">
        <h3 v-if="tb.title" class="text-sm font-semibold text-text">{{ tb.title }}</h3>
        <div class="overflow-auto max-h-96 border border-border rounded-brand">
          <table class="w-full text-xs">
            <thead class="bg-background text-muted text-left sticky top-0">
              <tr>
                <th v-for="(head, c) in tb.headers" :key="c" scope="col" class="px-3 py-2">{{ head }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, r) in tb.rows.slice(0, MAX_ROWS_SHOWN)" :key="r" class="border-t border-border">
                <td v-for="(cell, c) in row" :key="c" class="px-3 py-1.5 font-mono text-text">{{ cell }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="tb.rows.length > MAX_ROWS_SHOWN" class="text-xs text-muted">
          {{
            tr(
              `Se muestran ${MAX_ROWS_SHOWN} de ${tb.rows.length} filas; copiar y descargar incluyen todas.`,
              `Showing ${MAX_ROWS_SHOWN} of ${tb.rows.length} rows; copy and download include all of them.`
            )
          }}
        </p>
      </div>

      <textarea
        v-if="output.text !== undefined"
        :value="shownText"
        readonly
        rows="12"
        spellcheck="false"
        :aria-label="t('tool.stepOutput')"
        class="input-control font-mono text-xs leading-relaxed resize-y"
        :data-testid="`${idPrefix}-result`"
      />
      <p v-if="(output.text?.length ?? 0) > MAX_TEXT_SHOWN" class="text-xs text-muted">
        {{ tr('Aquí se ve solo el principio; copiar y descargar incluyen todo.', 'Only the beginning is shown here; copy and download include everything.') }}
      </p>
    </section>
  </ToolWorkspace>
</template>
