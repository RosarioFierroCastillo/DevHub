<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef } from 'vue';
import { CalendarDays, Copy, Crosshair, Download, Info, Maximize2, Minimize2, Plus, Signature as SignatureIcon, Trash2, Type, X, ZoomIn, ZoomOut } from '@lucide/vue';
import FileDrop from '@/components/tool/FileDrop.vue';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import { downloadBlob } from '@/core/security';
import { useI18n } from '@/i18n/useI18n';
import { applyEdits, type Item } from '@/tools/f2-28-pdf-editor/engine';
import PdfItem from '@/tools/f2-28-pdf-editor/PdfItem.vue';
import PdfPage from '@/tools/f2-28-pdf-editor/PdfPage.vue';
import { usePdfStage } from '@/tools/f2-28-pdf-editor/usePdfStage';
import type { Signature } from './drawing';
import { sampleContract, spread } from './engine';
import { f235Tool } from './index';
import SignaturePad from './SignaturePad.vue';

const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24];
const { locale } = useI18n();
const tr = (es: string, en: string) => (locale.value === 'en' ? en : es);

const items = ref<Item[]>([]);
const signatures = shallowRef<Signature[]>([]);
const selectedId = ref<number | null>(null);
const drawing = ref(false);
const size = ref(12);
const notes = ref<string[]>([]);
const saved = ref('');
const board = ref<HTMLElement | null>(null);
const editor = ref<HTMLElement | null>(null);
let nextId = 1;

const { file, pdf, pages, scale, busy, error, openWarnings, expanded, clear, open, choose, zoom, expand, middle, whileOpen } = usePdfStage(tr, {
  board,
  editor,
  open: () => {},
  clear: () => {
    items.value = [];
    selectedId.value = null;
    drawing.value = false;
    notes.value = [];
    saved.value = '';
  },
});
// The signatures stay while the tool is open, to sign several documents; they are never stored
onBeforeUnmount(() => signatures.value.forEach((s) => URL.revokeObjectURL(s.url)));

const selected = computed(() => items.value.find((i) => i.id === selectedId.value));
const signed = computed(() => items.value.filter((i) => i.type === 'image').length);

function add(item: Item): void {
  items.value = [...items.value, item];
  selectedId.value = item.id;
  saved.value = '';
}
/** It appears in the middle of what is being seen, ready to be dragged to its place */
function place(s: Signature): void {
  const at = middle();
  if (!at) return;
  const view = pages.value[at.page]!;
  const w = Math.min(view.width * 0.32, (90 * s.width) / s.height);
  const h = (w * s.height) / s.width;
  add({ id: nextId++, type: 'image', page: at.page, url: s.url, png: s.png, w, h, x: (view.width - w) / 2, y: Math.max(0, Math.min(view.height - h, at.y - h / 2)) });
}
async function useNew(s: Signature): Promise<void> {
  signatures.value = [...signatures.value, s];
  drawing.value = false;
  await nextTick();
  place(s);
}
function forget(s: Signature): void {
  items.value = items.value.filter((i) => i.type !== 'image' || i.png !== s.png);
  signatures.value = signatures.value.filter((x) => x !== s);
  URL.revokeObjectURL(s.url);
}
function write(text: string): void {
  const at = middle();
  if (!at) return;
  const view = pages.value[at.page]!;
  add({ id: nextId++, type: 'text', page: at.page, text, size: size.value, color: '#000000', bold: false, x: view.width / 2 - 40, y: at.y });
}
const today = () => new Intl.DateTimeFormat(locale.value === 'en' ? 'en-US' : 'es-MX', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());

function change(id: number, patch: Partial<Item>): void {
  items.value = items.value.map((i) => (i.id === id ? ({ ...i, ...patch } as Item) : i));
  saved.value = '';
}
function remove(id: number): void {
  items.value = items.value.filter((i) => i.id !== id);
  if (selectedId.value === id) selectedId.value = null;
  saved.value = '';
}
/** Signatures usually go on the last page, and dragging does not leave the sheet */
function bringHere(): void {
  const it = selected.value;
  const at = middle();
  if (!it || !at) return;
  const view = pages.value[at.page]!;
  const [w, h] = it.type === 'text' ? [it.size, it.size] : [it.w, it.h];
  change(it.id, { page: at.page, x: Math.max(0, Math.min(view.width - w, it.x)), y: Math.max(0, Math.min(view.height - h, at.y - h / 2)) });
}
function resizeText(to: number): void {
  size.value = to;
  if (selected.value) change(selected.value.id, { size: to });
}
function onEverySheet(): void {
  const it = selected.value;
  if (it?.type !== 'image') return;
  const others = items.value.filter((i) => i.type !== 'image' || i.png !== it.png || i.page === it.page);
  items.value = [...others, ...spread(it, pages.value).map((copy) => ({ ...copy, id: nextId++ }))];
  saved.value = '';
}
function onEscape(): void {
  if (expanded.value && selectedId.value === null) return void expand();
  (document.activeElement as HTMLElement | null)?.blur();
  selectedId.value = null;
}

async function save(): Promise<void> {
  saved.value = '';
  const res = await whileOpen((f) => applyEdits(f, { pages: pages.value, values: {}, items: items.value, flatten: false, ending: tr('firmado', 'signed') }, tr));
  if (!res) return;
  if (!res.ok) {
    error.value = res.message;
    return;
  }
  notes.value = res.warnings;
  downloadBlob(res.data.bytes.slice().buffer, res.data.name, res.data.mime);
  saved.value = res.data.name;
}
</script>

<template>
  <ToolWorkspace
    :manifest="f235Tool.manifest"
    :error-message="error"
    :warnings="[...openWarnings, ...notes]"
    :has-large-input="items.length > 0"
    @load-sample="open(tr('contrato-ejemplo.pdf', 'sample-contract.pdf'), () => sampleContract(tr))"
    @clear="clear"
  >
    <FileDrop
      v-if="!pdf"
      :title="busy ? tr('Abriendo…', 'Opening…') : tr('Arrastra aquí el PDF que vas a firmar o haz clic para elegirlo', 'Drop here the PDF you are going to sign or click to choose it')"
      :hint="tr('Después podrás dibujar tu firma y colocarla.', 'Then you can draw your signature and place it.')"
      accept="application/pdf,.pdf"
      :busy="busy"
      test-id="f2-35-file"
      @files="choose($event[0]!)"
    />

    <Teleport v-else to="body" :disabled="!expanded">
      <div
        ref="editor"
        class="editor grid gap-4 lg:grid-cols-[minmax(0,1fr)_17rem] items-start text-text"
        :class="expanded ? 'expanded fixed inset-0 z-50 overflow-y-auto bg-background p-2 sm:p-4' : ''"
        :role="expanded ? 'dialog' : undefined"
        :aria-modal="expanded || undefined"
        :aria-label="tr('Firmar PDF', 'Sign PDF')"
        @keydown.esc="onEscape"
      >
        <div class="min-w-0 space-y-4">
          <div class="bar panel-card p-2 space-y-2">
            <div class="flex flex-wrap items-center gap-1" role="toolbar" :aria-label="tr('Herramientas para firmar', 'Signing tools')">
              <button type="button" class="tool" :class="signatures.length ? 'text-text hover:bg-primary/10' : 'bg-primary text-background'" data-testid="f2-35-new" @click="drawing = true">
                <SignatureIcon class="w-4 h-4" aria-hidden="true" />
                <span>{{ signatures.length ? tr('Otra firma', 'Another signature') : tr('Crear firma', 'Create signature') }}</span>
              </button>
              <button type="button" class="tool text-text hover:bg-primary/10" :aria-label="tr('Fecha de hoy', 'Today’s date')" data-testid="f2-35-date" @click="write(today())">
                <CalendarDays class="w-4 h-4" aria-hidden="true" /><span class="hidden sm:inline">{{ tr('Fecha', 'Date') }}</span>
              </button>
              <button type="button" class="tool text-text hover:bg-primary/10" :aria-label="tr('Agregar texto', 'Add text')" data-testid="f2-35-text" @click="write('')">
                <Type class="w-4 h-4" aria-hidden="true" /><span class="hidden sm:inline">{{ tr('Texto', 'Text') }}</span>
              </button>
              <div class="ml-auto flex items-center">
                <!-- Phones already zoom with two fingers -->
                <div class="hidden sm:flex items-center">
                  <button type="button" class="tool text-text" :aria-label="tr('Alejar', 'Zoom out')" @click="zoom(-0.1)"><ZoomOut class="w-4 h-4" aria-hidden="true" /></button>
                  <span class="w-11 text-center text-xs font-semibold tabular-nums">{{ Math.round(scale * 100) }}%</span>
                  <button type="button" class="tool text-text" :aria-label="tr('Acercar', 'Zoom in')" @click="zoom(0.1)"><ZoomIn class="w-4 h-4" aria-hidden="true" /></button>
                </div>
                <button type="button" class="tool text-text" data-expand :aria-pressed="expanded" :aria-label="expanded ? tr('Reducir', 'Shrink') : tr('Ampliar', 'Enlarge')" data-testid="f2-35-expand" @click="expand">
                  <component :is="expanded ? Minimize2 : Maximize2" class="w-4 h-4" aria-hidden="true" />
                  <span class="hidden sm:inline">{{ expanded ? tr('Reducir', 'Shrink') : tr('Ampliar', 'Enlarge') }}</span>
                </button>
                <button type="button" class="btn-primary lg:hidden" :disabled="busy || !items.length" :aria-label="tr('Descargar PDF firmado', 'Download signed PDF')" data-testid="f2-35-save-small" @click="save"><Download class="w-4 h-4" aria-hidden="true" /></button>
              </div>
            </div>
            <div v-if="signatures.length" class="flex gap-2 overflow-x-auto pb-1" data-testid="f2-35-signatures">
              <div v-for="s in signatures" :key="s.url" class="stamp">
                <button type="button" class="stamp-use" :aria-label="tr('Poner esta firma en la página que ves', 'Place this signature on the page you see')" @click="place(s)">
                  <Plus class="w-4 h-4 shrink-0" aria-hidden="true" /><img :src="s.url" alt="" class="h-8 max-w-[7rem] object-contain" />
                </button>
                <button type="button" class="stamp-drop" :aria-label="tr('Quitar esta firma', 'Remove this signature')" @click="forget(s)"><X class="w-4 h-4" aria-hidden="true" /></button>
              </div>
            </div>
            <div v-if="selected" class="flex flex-wrap items-center gap-1.5" data-testid="f2-35-properties">
              <template v-if="pages.length > 1">
                <button type="button" class="btn-secondary text-xs" data-testid="f2-35-here" @click="bringHere"><Crosshair class="w-4 h-4" aria-hidden="true" /><span class="sm:hidden">{{ tr('Traer aquí', 'Bring here') }}</span><span class="hidden sm:inline">{{ tr('Traer a la página que veo', 'Bring to the page I see') }}</span></button>
                <button v-if="selected.type === 'image'" type="button" class="btn-secondary text-xs" data-testid="f2-35-every" @click="onEverySheet"><Copy class="w-4 h-4" aria-hidden="true" /><span class="sm:hidden">{{ tr('En todas', 'On all') }}</span><span class="hidden sm:inline">{{ tr('En todas las páginas', 'On every page') }}</span></button>
              </template>
              <select v-if="selected.type === 'text'" class="input-control text-xs size" :aria-label="tr('Tamaño del texto', 'Text size')" :value="selected.size" @change="resizeText(Number(($event.target as HTMLSelectElement).value))">
                <option v-for="s in SIZES" :key="s" :value="s">{{ s }}</option>
              </select>
              <button type="button" class="btn-secondary text-xs" data-testid="f2-35-remove" @click="remove(selected.id)"><Trash2 class="w-4 h-4" aria-hidden="true" /><span>{{ tr('Quitar', 'Remove') }}</span></button>
            </div>
            <p v-else class="px-1 text-xs text-muted">
              {{ signatures.length ? tr('Toca tu firma de arriba para ponerla en la página que ves. Si ya la pusiste, tócala en la hoja para moverla.', 'Tap your signature above to place it on the page you see. If it is already placed, tap it on the sheet to move it.') : tr('Crea tu firma para empezar.', 'Create your signature to begin.') }}
            </p>
          </div>

          <div ref="board" class="overflow-x-auto rounded-brand border border-border bg-border/40 py-4 pr-2 sm:pr-4">
            <div class="flex flex-col gap-6 w-max mx-auto pl-7">
              <PdfPage v-for="(view, i) in pages" :key="i" :pdf="pdf" :index="i" :view="view" :scale="scale" drawing="none" :label="tr(`Página ${i + 1}`, `Page ${i + 1}`)" @background="selectedId = null">
                <PdfItem
                  v-for="item in items.filter((it) => it.page === i)"
                  :key="item.id"
                  :item="item"
                  :view="view"
                  :scale="scale"
                  :selected="item.id === selectedId"
                  @select="selectedId = item.id"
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
              <h2 class="text-sm font-semibold truncate" :title="file?.name">{{ file?.name }}</h2>
              <p class="text-xs text-muted" data-testid="f2-35-summary">{{ tr(`Páginas: ${pages.length} · Firmas puestas: ${signed}`, `Pages: ${pages.length} · Signatures placed: ${signed}`) }}</p>
            </div>
            <button type="button" class="btn-primary w-full" :disabled="busy || !items.length" data-testid="f2-35-save" @click="save">
              <Download class="w-4 h-4" aria-hidden="true" /><span>{{ busy ? tr('Guardando…', 'Saving…') : tr('Descargar PDF firmado', 'Download signed PDF') }}</span>
            </button>
            <p v-if="saved" role="status" class="text-xs break-all" data-testid="f2-35-saved">{{ tr(`Se descargó ${saved}`, `Downloaded ${saved}`) }}</p>
            <p class="flex items-start gap-2 text-xs text-muted">
              <Info class="w-4 h-4 shrink-0" aria-hidden="true" />
              {{ tr('Es la imagen de tu firma, como firmar en papel y escanear. No es una firma electrónica con certificado, como la e.firma del SAT.', 'It is the image of your signature, like signing on paper and scanning. It is not a certificate-based electronic signature.') }}
            </p>
          </section>
        </div>
        <SignaturePad v-if="drawing" @done="useNew" @close="drawing = false" />
      </div>
    </Teleport>
  </ToolWorkspace>
</template>

<style scoped>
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
/* Only as wide as its number */
.size {
  width: 4.5rem;
}
.stamp {
  display: flex;
  flex-shrink: 0;
  overflow: hidden;
  color: black;
  background: white;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-base);
}
.stamp-use,
.stamp-drop {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
  padding: 0.25rem 0.375rem;
}
.stamp-drop {
  border-left: 1px solid lightgray;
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
