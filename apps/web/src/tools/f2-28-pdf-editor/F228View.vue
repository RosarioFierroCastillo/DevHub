<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef } from 'vue';
import { Download, Eraser, Info, Maximize2, Minimize2, MousePointer2, SquareCheck, TextCursorInput, Trash2, Type, ZoomIn, ZoomOut } from '@lucide/vue';
import { useExpanded } from '@/components/pdf/useExpanded';
import FileDrop from '@/components/tool/FileDrop.vue';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import { openPdfView, type PDFDocumentProxy } from '@/core/files/pdfjs';
import { formatBytes, LIMITS } from '@/core/limits';
import type { InputFile } from '@/core/schema/schemaTool';
import { downloadBlob } from '@/core/security';
import { useI18n } from '@/i18n/useI18n';
import { applyEdits, openForm, sampleForm, type BoxItem, type FieldValue, type FormField, type Item, type PageView, type Rect } from './engine';
import { f228Tool } from './index';
import PdfField from './PdfField.vue';
import PdfItem from './PdfItem.vue';
import PdfPage from './PdfPage.vue';

type Mode = 'select' | 'text' | BoxItem['type'];
const MAX_BYTES = LIMITS.MAX_FILE_BYTES * 4;
const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48];

const { locale } = useI18n();
const tr = (es: string, en: string) => (locale.value === 'en' ? en : es);

const file = shallowRef<InputFile | null>(null);
const pdf = shallowRef<PDFDocumentProxy | null>(null);
const pages = shallowRef<PageView[]>([]);
const fields = shallowRef<FormField[]>([]);
const original = shallowRef<Record<string, FieldValue>>({});
const values = ref<Record<string, FieldValue>>({});
const items = ref<Item[]>([]);
const mode = ref<Mode>('select');
const selectedId = ref<number | null>(null);
const scale = ref(1);
const style = ref({ size: 14, color: '#000000', bold: false });
const flatten = ref(false);
const busy = ref(false);
const error = ref<string | null>(null);
const openWarnings = ref<string[]>([]);
const saveWarnings = ref<string[]>([]);
const saved = ref('');
const board = ref<HTMLElement | null>(null);
const editor = ref<HTMLElement | null>(null);
const { expanded, toggle } = useExpanded();
let nextId = 1;
let request = 0;

const modes = computed(() => [
  { id: 'select' as const, icon: MousePointer2, label: tr('Seleccionar', 'Select'), hint: tr('Llena los campos, o mueve y edita lo que agregaste.', 'Fill in the fields, or move and edit what you added.') },
  { id: 'text' as const, icon: Type, label: tr('Texto', 'Text'), hint: tr('Haz clic en la página donde quieras escribir.', 'Click on the page where you want to write.') },
  { id: 'cover' as const, icon: Eraser, label: tr('Tapar', 'Cover'), hint: tr('Arrastra sobre lo que quieras cubrir. Solo se tapa: lo de abajo sigue dentro del archivo.', 'Drag over what you want to cover. It only hides: what is underneath stays in the file.') },
  { id: 'field-text' as const, icon: TextCursorInput, label: tr('Campo de texto', 'Text field'), hint: tr('Arrastra para crear un campo que otras personas podrán llenar.', 'Drag to create a field that other people can fill in.') },
  { id: 'field-check' as const, icon: SquareCheck, label: tr('Casilla', 'Checkbox'), hint: tr('Haz clic donde quieras una casilla.', 'Click where you want a checkbox.') },
]);
const hint = computed(() => modes.value.find((m) => m.id === mode.value)!.hint);
const drawing = computed(() => (mode.value === 'select' ? 'none' : mode.value === 'cover' || mode.value === 'field-text' ? 'box' : 'point'));
const selected = computed(() => items.value.find((i) => i.id === selectedId.value));
const changedValues = computed(() => Object.fromEntries(Object.entries(values.value).filter(([k, v]) => v !== original.value[k])));
const edited = computed(() => items.value.length > 0 || Object.keys(changedValues.value).length > 0);
const covers = computed(() => items.value.some((i) => i.type === 'cover'));
const hasFields = computed(() => fields.value.length > 0 || items.value.some((i) => i.type === 'field-text' || i.type === 'field-check'));
const widgets = computed(() => pages.value.map((_, page) => fields.value.flatMap((field) => field.widgets.flatMap((w, i) => (w.page === page ? [{ field, w, key: `${field.name}/${i}` }] : [])))));

function clear(): void {
  request++;
  expanded.value = false;
  void pdf.value?.loadingTask.destroy();
  pdf.value = null;
  file.value = null;
  pages.value = [];
  fields.value = [];
  original.value = values.value = {};
  items.value = [];
  selectedId.value = null;
  mode.value = 'select';
  flatten.value = false;
  busy.value = false;
  error.value = null;
  openWarnings.value = saveWarnings.value = [];
  saved.value = '';
}
onBeforeUnmount(clear);

async function open(name: string, load: () => Promise<Uint8Array>): Promise<void> {
  clear();
  const own = request;
  busy.value = true;
  let doc: PDFDocumentProxy | null = null;
  try {
    const input: InputFile = { name, bytes: await load(), type: 'application/pdf', lastModified: 0 };
    // First the checks for protected or damaged files, which give a clear reason
    const check = await openForm(input, [], tr);
    if (own !== request) return;
    if (!check.ok) {
      error.value = check.message;
      return;
    }
    doc = await openPdfView(input.bytes);
    const views: PageView[] = [];
    for (let i = 1; i <= doc.numPages && own === request; i++) {
      const v = (await doc.getPage(i)).getViewport({ scale: 1 });
      views.push({ width: v.width, height: v.height, rotation: v.rotation, transform: [...v.transform] });
    }
    const form = await openForm(input, views, tr);
    if (own !== request) return;
    if (!form.ok) {
      error.value = form.message;
      return;
    }
    file.value = input;
    pages.value = views;
    fields.value = form.data.fields;
    original.value = form.data.values;
    values.value = { ...form.data.values };
    openWarnings.value = form.data.warnings;
    mode.value = form.data.fields.length ? 'select' : 'text';
    pdf.value = doc;
    doc = null;
    await nextTick();
    fit();
  } catch {
    if (own === request) error.value = tr(`'${name}' está dañado o usa un formato no compatible.`, `'${name}' is damaged or uses an unsupported format.`);
  } finally {
    if (own === request) busy.value = false;
    void doc?.loadingTask.destroy();
  }
}
/** As large as the space allows */
function fit(): void {
  const room = (board.value?.clientWidth ?? 800) - (window.innerWidth < 640 ? 38 : 48);
  scale.value = Math.max(0.3, Math.min(2.5, Math.floor((room / Math.max(1, ...pages.value.map((v) => v.width))) * 20) / 20));
}
async function expand(): Promise<void> {
  toggle();
  await nextTick();
  fit();
  await nextTick();
  editor.value?.querySelector<HTMLElement>('[data-expand]')?.focus();
}
function choose(f: File): void {
  if (f.size > MAX_BYTES) {
    error.value = tr(`El archivo supera ${formatBytes(MAX_BYTES)}.`, `The file exceeds ${formatBytes(MAX_BYTES)}.`);
    return;
  }
  void open(f.name, async () => new Uint8Array(await f.arrayBuffer()));
}

function freeName(base: string): string {
  const used = new Set([...fields.value.map((f) => f.name), ...items.value.map((i) => (i.type === 'text' ? '' : i.name))]);
  let n = 1;
  while (used.has(`${base}_${n}`)) n++;
  return `${base}_${n}`;
}
function create(kind: Mode, page: number, r: Rect, clicked: boolean): void {
  const view = pages.value[page];
  if (!view || kind === 'select') return;
  const id = nextId++;
  const inside = (w: number, h: number, x: number, y: number) => ({ x: Math.max(0, Math.min(view.width - w, x)), y: Math.max(0, Math.min(view.height - h, y)) });
  if (kind === 'text') {
    const { size } = style.value;
    items.value.push({ id, type: 'text', page, text: '', ...style.value, ...inside(size, size, r.x, r.y - size * 0.6) });
  } else {
    const [w, h] = !clicked ? [Math.max(6, r.w), Math.max(6, r.h)] : kind === 'cover' ? [120, 20] : kind === 'field-text' ? [170, 22] : [14, 14];
    const at = !clicked ? { x: r.x, y: r.y } : kind === 'field-text' ? inside(w, h, r.x, r.y - h / 2) : inside(w, h, r.x - w / 2, r.y - h / 2);
    const name = kind === 'cover' ? '' : freeName(kind === 'field-text' ? tr('campo', 'field') : tr('casilla', 'checkbox'));
    items.value.push({ id, type: kind, page, w, h, ...at, color: '#ffffff', name });
  }
  selectedId.value = id;
  mode.value = 'select';
  saved.value = '';
}
/** With the keyboard there is no place to click: the item appears in the middle of the visible page */
function chooseMode(id: Mode, event: MouseEvent): void {
  mode.value = id;
  selectedId.value = null;
  if (event.detail !== 0 || id === 'select') return;
  const middle = window.innerHeight / 2;
  const shown = Array.from(board.value?.querySelectorAll<HTMLElement>('[data-page]') ?? [], (el) => ({ page: Number(el.dataset.page), box: el.getBoundingClientRect() }));
  const best = shown.sort((a, b) => Math.abs((a.box.top + a.box.bottom) / 2 - middle) - Math.abs((b.box.top + b.box.bottom) / 2 - middle))[0];
  if (!best) return;
  const view = pages.value[best.page]!;
  const y = Math.max(20, Math.min(view.height - 20, (middle - best.box.top) / scale.value));
  create(id, best.page, { x: view.width / 2, y, w: 0, h: 0 }, true);
}
function change(id: number, patch: Partial<Item>): void {
  items.value = items.value.map((i) => (i.id === id ? ({ ...i, ...patch } as Item) : i));
  saved.value = '';
}
function select(item: Item): void {
  selectedId.value = item.id;
  if (item.type === 'text') style.value = { size: item.size, color: item.color, bold: item.bold };
}
function restyle(patch: Partial<{ size: number; color: string; bold: boolean }>): void {
  Object.assign(style.value, patch);
  if (selected.value?.type === 'text') change(selected.value.id, patch);
}
function remove(id: number): void {
  items.value = items.value.filter((i) => i.id !== id);
  if (selectedId.value === id) selectedId.value = null;
  saved.value = '';
}
function setValue(name: string, value: FieldValue | undefined): void {
  values.value[name] = value ?? '';
  saved.value = '';
}
function onEscape(): void {
  if (expanded.value && mode.value === 'select' && selectedId.value === null && (document.activeElement as HTMLElement | null)?.matches('button, a')) return void expand();
  (document.activeElement as HTMLElement | null)?.blur();
  selectedId.value = null;
  mode.value = 'select';
}
const zoom = (delta: number) => (scale.value = Math.max(0.3, Math.min(3, Math.round((scale.value + delta) * 20) / 20)));

async function save(): Promise<void> {
  if (!file.value || busy.value) return;
  busy.value = true;
  error.value = null;
  saved.value = '';
  const own = request;
  const res = await applyEdits(file.value, { pages: pages.value, values: changedValues.value, items: items.value, flatten: flatten.value }, tr);
  if (own !== request) return;
  busy.value = false;
  if (!res.ok) {
    error.value = res.message;
    return;
  }
  saveWarnings.value = res.warnings;
  downloadBlob(res.data.bytes.slice().buffer, res.data.name, res.data.mime);
  saved.value = res.data.name;
}
</script>

<template>
  <ToolWorkspace
    :manifest="f228Tool.manifest"
    :error-message="error"
    :warnings="[...openWarnings, ...saveWarnings]"
    :has-large-input="edited"
    @load-sample="open(tr('solicitud-ejemplo.pdf', 'sample-request.pdf'), () => sampleForm(tr))"
    @clear="clear"
  >
    <FileDrop
      v-if="!pdf"
      :title="busy ? tr('Abriendo…', 'Opening…') : tr('Arrastra un PDF aquí o haz clic para elegirlo', 'Drop a PDF here or click to choose it')"
      :hint="tr('Si tiene formulario, sus campos aparecerán listos para llenar.', 'If it has a form, its fields will be ready to fill in.')"
      accept="application/pdf,.pdf"
      :busy="busy"
      test-id="f2-28-file"
      @files="choose($event[0]!)"
    />

    <Teleport v-else to="body" :disabled="!expanded">
      <div
        ref="editor"
        class="editor grid gap-4 lg:grid-cols-[minmax(0,1fr)_17rem] items-start text-text"
        :class="expanded ? 'expanded fixed inset-0 z-50 overflow-y-auto bg-background p-2 sm:p-4' : ''"
        :role="expanded ? 'dialog' : undefined"
        :aria-modal="expanded || undefined"
        :aria-label="tr('Editor de PDF', 'PDF editor')"
        @keydown.esc="onEscape"
      >
        <div class="min-w-0 space-y-4">
          <div class="bar panel-card p-2 space-y-2">
            <div class="flex flex-wrap items-center gap-1" role="toolbar" :aria-label="tr('Herramientas del editor', 'Editor tools')">
              <button
                v-for="m in modes"
                :key="m.id"
                type="button"
                class="tool"
                :class="mode === m.id ? 'bg-primary text-background' : 'text-text hover:bg-primary/10'"
                :aria-pressed="mode === m.id"
                :aria-label="m.label"
                :title="m.label"
                :data-testid="`f2-28-mode-${m.id}`"
                @click="chooseMode(m.id, $event)"
              >
                <component :is="m.icon" class="w-4 h-4" aria-hidden="true" />
                <span class="hidden sm:inline">{{ m.label }}</span>
              </button>
              <div class="ml-auto flex items-center">
                <button type="button" class="tool text-text" :aria-label="tr('Alejar', 'Zoom out')" @click="zoom(-0.1)"><ZoomOut class="w-4 h-4" aria-hidden="true" /></button>
                <span class="w-11 text-center text-xs font-semibold tabular-nums text-text">{{ Math.round(scale * 100) }}%</span>
                <button type="button" class="tool text-text" :aria-label="tr('Acercar', 'Zoom in')" @click="zoom(0.1)"><ZoomIn class="w-4 h-4" aria-hidden="true" /></button>
                <button type="button" class="tool text-text" data-expand :aria-pressed="expanded" :aria-label="expanded ? tr('Reducir', 'Shrink') : tr('Ampliar', 'Enlarge')" data-testid="f2-28-expand" @click="expand">
                  <component :is="expanded ? Minimize2 : Maximize2" class="w-4 h-4" aria-hidden="true" />
                  <span class="hidden sm:inline">{{ expanded ? tr('Reducir', 'Shrink') : tr('Ampliar', 'Enlarge') }}</span>
                </button>
              </div>
            </div>
            <p class="px-1 text-xs text-muted">{{ hint }}</p>
          </div>

          <div ref="board" class="overflow-x-auto rounded-brand border border-border bg-border/40 py-4 pr-2 sm:pr-4">
            <div class="flex flex-col gap-6 w-max mx-auto pl-7">
              <PdfPage
                v-for="(view, i) in pages"
                :key="i"
                :pdf="pdf"
                :index="i"
                :view="view"
                :scale="scale"
                :drawing="drawing"
                :label="tr(`Página ${i + 1}`, `Page ${i + 1}`)"
                @create="(r, clicked) => create(mode, i, r, clicked)"
                @background="selectedId = null"
              >
                <PdfField
                  v-for="{ field, w, key } in widgets[i]"
                  :key="key"
                  on-page
                  :field="field"
                  :option="w.option"
                  :model-value="values[field.name]"
                  :style="{
                    left: `${w.x * scale}px`,
                    top: `${w.y * scale}px`,
                    width: `${w.w * scale}px`,
                    height: `${w.h * scale}px`,
                    fontSize: `${Math.max(6, Math.min(w.h * 0.6, 12)) * scale}px`,
                    pointerEvents: mode === 'select' ? 'auto' : 'none',
                  }"
                  @update:model-value="setValue(field.name, $event)"
                />
                <PdfItem
                  v-for="item in items.filter((it) => it.page === i)"
                  :key="item.id"
                  :item="item"
                  :view="view"
                  :scale="scale"
                  :selected="item.id === selectedId"
                  :style="{ pointerEvents: mode === 'select' ? 'auto' : 'none' }"
                  @select="select(item)"
                  @remove="remove(item.id)"
                  @change="change(item.id, $event)"
                />
              </PdfPage>
            </div>
          </div>
        </div>

        <div class="side space-y-4">
          <section class="panel-card p-4 space-y-3">
            <div>
              <h2 class="text-sm font-semibold text-text truncate" :title="file?.name">{{ file?.name }}</h2>
              <p class="text-xs text-muted" data-testid="f2-28-summary">
                {{ tr(`Páginas: ${pages.length} · Campos: ${fields.length} · Agregados: ${items.length}`, `Pages: ${pages.length} · Fields: ${fields.length} · Added: ${items.length}`) }}
              </p>
            </div>
            <p v-if="covers" role="note" data-testid="f2-28-cover-note" class="flex items-start gap-2 rounded-brand border border-warning/50 bg-warning/10 p-3 text-xs text-text">
              <Info class="w-4 h-4 shrink-0 text-warning" aria-hidden="true" />
              {{ tr('Tapar solo cubre: lo de abajo sigue dentro del archivo y alguien podría copiarlo. No lo uses para ocultar datos confidenciales.', 'Covering only hides: what is underneath stays in the file and someone could copy it. Do not use it to hide confidential data.') }}
            </p>
            <label v-if="hasFields" class="flex items-start gap-2 text-sm text-text cursor-pointer">
              <input v-model="flatten" type="checkbox" class="mt-0.5 w-4 h-4 accent-primary" data-testid="f2-28-flatten" />
              <span>
                {{ tr('Fijar el formulario', 'Lock the form') }}
                <span class="block text-xs text-muted">{{ tr('Los campos quedan como texto y ya no se pueden cambiar.', 'Fields become plain text and can no longer be changed.') }}</span>
              </span>
            </label>
            <button type="button" class="btn-primary w-full" :disabled="busy" data-testid="f2-28-save" @click="save">
              <Download class="w-4 h-4" aria-hidden="true" />
              <span>{{ busy ? tr('Guardando…', 'Saving…') : tr('Descargar PDF', 'Download PDF') }}</span>
            </button>
            <p v-if="saved" role="status" class="text-xs text-text break-all" data-testid="f2-28-saved">{{ tr(`Se descargó ${saved}`, `Downloaded ${saved}`) }}</p>
          </section>

          <section v-if="selected || mode === 'text'" class="panel-card p-4 space-y-3" data-testid="f2-28-properties">
            <h2 class="text-sm font-semibold text-text">
              {{ !selected || selected.type === 'text' ? tr('Texto', 'Text') : selected.type === 'cover' ? tr('Área tapada', 'Covered area') : selected.type === 'field-text' ? tr('Campo de texto nuevo', 'New text field') : tr('Casilla nueva', 'New checkbox') }}
            </h2>
            <div v-if="!selected || selected.type === 'text'" class="flex items-end gap-3">
              <label class="text-xs text-muted flex-1">
                {{ tr('Tamaño', 'Size') }}
                <select class="input-control mt-1" :value="style.size" data-testid="f2-28-size" @change="restyle({ size: Number(($event.target as HTMLSelectElement).value) })">
                  <option v-for="s in SIZES" :key="s" :value="s">{{ s }}</option>
                </select>
              </label>
              <label class="text-xs text-muted">
                Color
                <input type="color" class="swatch mt-1" :value="style.color" @input="restyle({ color: ($event.target as HTMLInputElement).value })" />
              </label>
              <button type="button" class="btn-secondary font-bold" :class="style.bold ? 'border-primary bg-primary/10' : ''" :aria-pressed="style.bold" :aria-label="tr('Negrita', 'Bold')" @click="restyle({ bold: !style.bold })">{{ tr('N', 'B') }}</button>
            </div>
            <label v-else-if="selected.type === 'cover'" class="flex items-center justify-between text-xs text-muted">
              {{ tr('Color', 'Color') }}
              <input type="color" class="swatch" :value="selected.color" @input="change(selected.id, { color: ($event.target as HTMLInputElement).value })" />
            </label>
            <label v-else class="block text-xs text-muted">
              {{ tr('Nombre del campo', 'Field name') }}
              <input class="input-control mt-1" :value="selected.name" @input="change(selected.id, { name: ($event.target as HTMLInputElement).value })" />
            </label>
            <template v-if="selected">
              <button type="button" class="btn-secondary text-xs w-full" data-testid="f2-28-remove" @click="remove(selected.id)">
                <Trash2 class="w-4 h-4" aria-hidden="true" />
                <span>{{ tr('Eliminar', 'Delete') }}</span>
              </button>
              <p class="text-xs text-muted">
                {{ selected.type === 'text'
                  ? tr('Arrástralo desde el botón de color a su izquierda.', 'Drag it by the coloured button on its left.')
                  : tr('Flechas para mover, Mayús y flechas para cambiar el tamaño, Supr para borrar.', 'Arrows to move, Shift and arrows to resize, Delete to remove.') }}
              </p>
            </template>
          </section>

          <section v-if="fields.length" class="panel-card p-4 space-y-3">
            <h2 class="text-sm font-semibold text-text">{{ tr('Campos del formulario', 'Form fields') }}</h2>
            <div class="space-y-3 max-h-96 overflow-y-auto pr-1" data-testid="f2-28-fields">
              <label v-for="f in fields" :key="f.name" class="block space-y-1">
                <span class="block truncate text-xs text-muted" :title="f.name">{{ f.name }}</span>
                <PdfField :field="f" :model-value="values[f.name]" @update:model-value="setValue(f.name, $event)" />
              </label>
            </div>
          </section>
        </div>
      </div>
    </Teleport>
  </ToolWorkspace>
</template>

<style scoped>
/* Marks sit on white paper in both themes, so they use the PDF category colour instead of the theme's */
.editor {
  --pdf-mark: var(--cat-pdf);
}
.bar {
  position: sticky;
  top: 4.5rem;
  z-index: 20;
}
.expanded .bar {
  top: 0;
}
.tool {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.5rem 0.625rem;
  border-radius: var(--radius-base);
  font-size: 0.8125rem;
  font-weight: 600;
}
.swatch {
  display: block;
  width: 2.75rem;
  height: 2.375rem;
  padding: 2px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-base);
  background: var(--color-surface);
  cursor: pointer;
}
@media (min-width: 1024px) {
  .side {
    position: sticky;
    top: 4.5rem;
    max-height: calc(100vh - 6rem);
    overflow-y: auto;
  }
  .expanded .side {
    top: 0;
  }
}
</style>
