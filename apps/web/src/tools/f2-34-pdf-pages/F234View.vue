<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, ref, shallowRef } from 'vue';
import { ArrowLeft, ArrowRight, Check, CopyPlus, FileCheck, FilePlus, GripVertical, RotateCcw, RotateCw, Trash2, Undo2, ZoomIn, ZoomOut } from '@lucide/vue';
import PdfSheet from '@/components/pdf/PdfSheet.vue';
import FileDrop from '@/components/tool/FileDrop.vue';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import { openPdfView, type PDFDocumentProxy } from '@/core/files/pdfjs';
import { formatBytes, LIMITS } from '@/core/limits';
import type { InputFile, OutputFile } from '@/core/schema/schemaTool';
import { useI18n } from '@/i18n/useI18n';
import { loadPdf } from '@/tools/f2-18-pdf-tools/engine';
import { buildPdf, MAX_PAGES, moveTogether, nudge, samplePages, type PagePlan } from './engine';
import { f234Tool } from './index';

const PdfViewer = defineAsyncComponent(() => import('@/components/pdf/PdfViewer.vue'));

interface Card extends PagePlan {
  id: number;
}
const MAX_BYTES = LIMITS.MAX_FILE_BYTES * 4;
const SIZES = [96, 140, 190, 280, 400];

const { locale } = useI18n();
const tr = (es: string, en: string) => (locale.value === 'en' ? en : es);

const sources = shallowRef<Array<{ file: InputFile; pdf: PDFDocumentProxy }>>([]);
const cards = shallowRef<Card[]>([]);
const chosen = shallowRef<ReadonlySet<number>>(new Set());
const past = shallowRef<Card[][]>([]);
const size = ref(window.innerWidth < 640 ? 1 : 2);
const busy = ref(false);
const error = ref<string | null>(null);
const warnings = ref<string[]>([]);
const result = shallowRef<OutputFile[]>([]);
const resultBox = ref<HTMLElement | null>(null);
let nextId = 1;
let request = 0;

const edge = computed(() => SIZES[size.value]!);
const isChosen = (c: Card) => chosen.value.has(c.id);
const count = computed(() => chosen.value.size);

function clear(): void {
  request++;
  for (const s of sources.value) void s.pdf.loadingTask.destroy();
  sources.value = [];
  cards.value = [];
  past.value = [];
  chosen.value = new Set();
  result.value = [];
  warnings.value = [];
  error.value = null;
  busy.value = false;
}
onBeforeUnmount(clear);

/** Every change goes through here, so all of them can be undone */
function update(next: Card[]): void {
  past.value = [...past.value.slice(-49), cards.value];
  cards.value = next;
  result.value = [];
  warnings.value = [];
  const ids = new Set(next.map((c) => c.id));
  chosen.value = new Set([...chosen.value].filter((id) => ids.has(id)));
}
function undo(): void {
  const last = past.value.at(-1);
  if (!last) return;
  update(last);
  past.value = past.value.slice(0, -2);
}

async function add(files: Array<{ name: string; load: () => Promise<Uint8Array> }>): Promise<void> {
  const own = request;
  busy.value = true;
  error.value = null;
  const added: Card[] = [];
  const opened = [...sources.value];
  try {
    for (const { name, load } of files) {
      const file: InputFile = { name, bytes: await load(), type: 'application/pdf', lastModified: 0 };
      // Protected or damaged files are explained now, not after arranging everything
      const check = await loadPdf(file, tr);
      if (own !== request) return;
      if (!check.ok) {
        error.value = check.message;
        continue;
      }
      if (cards.value.length + added.length + check.data.doc.getPageCount() > MAX_PAGES) {
        error.value = tr(`Puedes organizar hasta ${MAX_PAGES} páginas a la vez.`, `You can organize up to ${MAX_PAGES} pages at once.`);
        break;
      }
      const pdf = await openPdfView(file.bytes).catch(() => null);
      if (!pdf) {
        error.value = tr(`'${name}' está dañado o usa un formato no compatible.`, `'${name}' is damaged or uses an unsupported format.`);
        continue;
      }
      opened.push({ file, pdf });
      for (let i = 0; i < pdf.numPages && own === request; i++) {
        const { width, height } = (await pdf.getPage(i + 1)).getViewport({ scale: 1 });
        added.push({ id: nextId++, source: opened.length - 1, index: i, turns: 0, width, height });
      }
    }
  } finally {
    if (own === request) {
      busy.value = false;
      sources.value = opened;
      if (added.length) {
        const first = cards.value.length === 0;
        update([...cards.value, ...added]);
        if (first) past.value = [];
      }
    } else for (const s of opened) void s.pdf.loadingTask.destroy();
  }
}
function choose(files: File[]): void {
  const total = sources.value.reduce((n, s) => n + s.file.bytes.length, 0) + files.reduce((n, f) => n + f.size, 0);
  if (total > MAX_BYTES) {
    error.value = tr(`Entre todos los archivos admite hasta ${formatBytes(MAX_BYTES)}.`, `All the files together may be up to ${formatBytes(MAX_BYTES)}.`);
    return;
  }
  void add(files.map((f) => ({ name: f.name, load: async () => new Uint8Array(await f.arrayBuffer()) })));
}
function onPick(event: Event): void {
  const input = event.target as HTMLInputElement;
  choose(Array.from(input.files ?? []));
  input.value = '';
}
function sample(): void {
  clear();
  void add([{ name: tr('manual-desordenado.pdf', 'untidy-manual.pdf'), load: () => samplePages(tr) }]);
}

const turn = (which: (c: Card) => boolean, by: number) => update(cards.value.map((c) => (which(c) ? { ...c, turns: (c.turns + by + 4) % 4 } : c)));
const remove = (which: (c: Card) => boolean) => update(cards.value.filter((c) => !which(c)));
const step = (by: -1 | 1) => update(nudge(cards.value, isChosen, by));
function duplicate(): void {
  if (cards.value.length + count.value > MAX_PAGES) return;
  update(cards.value.flatMap((c) => (isChosen(c) ? [c, { ...c, id: nextId++ }] : [c])));
}
/** After the chosen page, or at the end, with the size of its neighbour */
function addBlank(): void {
  if (cards.value.length >= MAX_PAGES) return;
  const at = cards.value.map(isChosen).lastIndexOf(true);
  const place = at === -1 ? cards.value.length : at + 1;
  const near = cards.value[place - 1];
  const side = (near?.turns ?? 0) % 2 === 1;
  const card: Card = { id: nextId++, source: null, index: 0, turns: 0, width: (side ? near?.height : near?.width) ?? 612, height: (side ? near?.width : near?.height) ?? 792 };
  update([...cards.value.slice(0, place), card, ...cards.value.slice(place)]);
}
function toggle(c: Card): void {
  if (justDragged) return;
  const next = new Set(chosen.value);
  if (!next.delete(c.id)) next.add(c.id);
  chosen.value = next;
}
const toggleAll = () => (chosen.value = count.value === cards.value.length ? new Set() : new Set(cards.value.map((c) => c.id)));

/** Dragging: with the mouse from anywhere on the page; with a finger from the handle, so the list still scrolls */
const moving = shallowRef<ReadonlySet<number> | null>(null);
const drop = ref(-1);
const ghost = ref({ x: 0, y: 0 });
let justDragged = false;
let stopDrag: (() => void) | null = null;
function press(e: PointerEvent, card: Card): void {
  const from = e.target as HTMLElement;
  if (e.button !== 0 || from.closest('[data-still]') || (e.pointerType !== 'mouse' && !from.closest('[data-grip]'))) return;
  stopDrag?.();
  let frame = 0;
  const locate = () => {
    const under = document.elementFromPoint(ghost.value.x, ghost.value.y)?.closest<HTMLElement>('[data-card]');
    if (!under) return;
    const box = under.getBoundingClientRect();
    drop.value = Number(under.dataset.card) + (ghost.value.x > box.left + box.width / 2 ? 1 : 0);
  };
  // Near the top or the bottom of the window, the list scrolls by itself
  const roll = () => {
    const { y } = ghost.value;
    const by = y < 150 ? y - 150 : y > window.innerHeight - 90 ? y - window.innerHeight + 90 : 0;
    if (by) {
      window.scrollBy(0, by / 6);
      locate();
    }
    frame = requestAnimationFrame(roll);
  };
  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== e.pointerId) return;
    if (!moving.value) {
      if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 6) return;
      moving.value = isChosen(card) ? chosen.value : new Set([card.id]);
      frame = requestAnimationFrame(roll);
    }
    ghost.value = { x: ev.clientX, y: ev.clientY };
    locate();
  };
  const finish = (ev: Event) => {
    if (ev instanceof PointerEvent && ev.pointerId !== e.pointerId) return;
    if (ev instanceof KeyboardEvent && ev.key !== 'Escape') return;
    const held = moving.value;
    const to = drop.value;
    stopDrag?.();
    if (!held) return;
    // The click that follows the drag must not choose the page
    justDragged = true;
    setTimeout(() => (justDragged = false));
    if (ev.type === 'pointerup' && to !== -1) {
      const next = moveTogether(cards.value, (c) => held.has(c.id), to);
      if (next.some((c, i) => c !== cards.value[i])) update(next);
    }
  };
  stopDrag = () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('pointermove', move);
    for (const n of ['pointerup', 'pointercancel', 'keydown']) window.removeEventListener(n, finish);
    moving.value = null;
    drop.value = -1;
    stopDrag = null;
  };
  window.addEventListener('pointermove', move);
  for (const n of ['pointerup', 'pointercancel', 'keydown']) window.addEventListener(n, finish);
}
onBeforeUnmount(() => stopDrag?.());

const label = (c: Card) => (c.source === null ? tr('En blanco', 'Blank') : sources.value.length > 1 ? `${sources.value[c.source]!.file.name} · ${c.index + 1}` : tr(`Era la ${c.index + 1}`, `Was ${c.index + 1}`));
const fits = (c: Card) => (edge.value - 12) / Math.max(c.width, c.height);

async function build(): Promise<void> {
  busy.value = true;
  error.value = null;
  const own = request;
  const plan = cards.value;
  const res = await buildPdf(sources.value.map((s) => s.file), plan, tr);
  if (own !== request) return;
  busy.value = false;
  if (plan !== cards.value) return;
  if (!res.ok) {
    error.value = res.message;
    return;
  }
  warnings.value = res.warnings;
  result.value = [res.data];
  await nextTick();
  resultBox.value?.scrollIntoView({ block: 'start' });
}
</script>

<template>
  <ToolWorkspace :manifest="f234Tool.manifest" :error-message="error" :warnings="warnings" :has-large-input="past.length > 0" @load-sample="sample" @clear="clear">
    <FileDrop
      v-if="cards.length === 0 && past.length === 0"
      multiple
      :title="busy ? tr('Abriendo…', 'Opening…') : tr('Arrastra uno o varios PDF aquí o haz clic para elegirlos', 'Drop one or more PDFs here or click to choose them')"
      :hint="tr('Verás todas sus páginas para acomodarlas.', 'You will see all their pages, ready to arrange.')"
      accept="application/pdf,.pdf"
      :busy="busy"
      test-id="f2-34-file"
      @files="choose"
    />

    <template v-else>
      <section class="panel-card">
        <div class="bar flex flex-wrap items-center gap-1 p-2 bg-surface border-b border-border" role="toolbar" :aria-label="tr('Acciones para las páginas', 'Page actions')">
          <button type="button" class="tool" data-testid="f2-34-all" :aria-pressed="count > 0 && count === cards.length" @click="toggleAll">
            <Check class="w-4 h-4" aria-hidden="true" />
            <span>{{ count > 0 && count === cards.length ? tr('Ninguna', 'None') : tr('Todas', 'All') }}</span>
          </button>
          <span class="mx-1 h-6 border-l border-border" aria-hidden="true" />
          <button type="button" class="tool" :disabled="!count" :aria-label="tr('Mover antes', 'Move earlier')" :title="tr('Mover antes', 'Move earlier')" data-testid="f2-34-back" @click="step(-1)"><ArrowLeft class="w-5 h-5" aria-hidden="true" /></button>
          <button type="button" class="tool" :disabled="!count" :aria-label="tr('Mover después', 'Move later')" :title="tr('Mover después', 'Move later')" data-testid="f2-34-forward" @click="step(1)"><ArrowRight class="w-5 h-5" aria-hidden="true" /></button>
          <button type="button" class="tool" :disabled="!count" :aria-label="tr('Girar a la izquierda', 'Turn left')" :title="tr('Girar a la izquierda', 'Turn left')" data-testid="f2-34-left" @click="turn(isChosen, -1)"><RotateCcw class="w-5 h-5" aria-hidden="true" /></button>
          <button type="button" class="tool" :disabled="!count" :aria-label="tr('Girar a la derecha', 'Turn right')" :title="tr('Girar a la derecha', 'Turn right')" data-testid="f2-34-right" @click="turn(isChosen, 1)"><RotateCw class="w-5 h-5" aria-hidden="true" /></button>
          <button type="button" class="tool" :disabled="!count" :aria-label="tr('Duplicar', 'Duplicate')" :title="tr('Duplicar', 'Duplicate')" data-testid="f2-34-duplicate" @click="duplicate"><CopyPlus class="w-5 h-5" aria-hidden="true" /></button>
          <button type="button" class="tool" :disabled="!count" :aria-label="tr('Borrar', 'Delete')" :title="tr('Borrar', 'Delete')" data-testid="f2-34-delete" @click="remove(isChosen)"><Trash2 class="w-5 h-5" aria-hidden="true" /></button>
          <span class="mx-1 h-6 border-l border-border" aria-hidden="true" />
          <button type="button" class="tool" :disabled="!past.length" :aria-label="tr('Deshacer', 'Undo')" :title="tr('Deshacer', 'Undo')" data-testid="f2-34-undo" @click="undo"><Undo2 class="w-5 h-5" aria-hidden="true" /></button>
          <div class="flex items-center lg:ml-auto">
            <button type="button" class="tool" :disabled="size === 0" :aria-label="tr('Páginas más chicas', 'Smaller pages')" @click="size--"><ZoomOut class="w-5 h-5" aria-hidden="true" /></button>
            <button type="button" class="tool" :disabled="size === SIZES.length - 1" :aria-label="tr('Páginas más grandes', 'Larger pages')" data-testid="f2-34-larger" @click="size++"><ZoomIn class="w-5 h-5" aria-hidden="true" /></button>
          </div>
          <button type="button" class="btn-primary text-sm grow sm:grow-0" :disabled="busy || !cards.length" data-testid="f2-34-build" @click="build">
            <FileCheck class="w-4 h-4" aria-hidden="true" />
            <span>{{ busy ? tr('Un momento…', 'One moment…') : tr('Crear PDF', 'Create PDF') }}</span>
          </button>
        </div>

        <div class="p-3 sm:p-5 space-y-4">
          <p class="text-sm text-muted" role="status" data-testid="f2-34-summary">
            {{ tr(`Páginas: ${cards.length}`, `Pages: ${cards.length}`) }}{{ count ? tr(` · Elegidas: ${count}`, ` · Chosen: ${count}`) : tr('. Arrastra para cambiar el orden, o toca una para elegirla.', '. Drag to change the order, or tap one to choose it.') }}
          </p>

          <ol class="grid gap-2 sm:gap-3 justify-center" :style="{ gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${edge + 8}px), max-content))` }" data-testid="f2-34-pages">
            <li
              v-for="(c, i) in cards"
              :key="c.id"
              :data-card="i"
              :data-testid="`f2-34-card-${i + 1}`"
              class="card relative rounded-brand border"
              :class="[isChosen(c) ? 'chosen' : 'border-border', { held: moving?.has(c.id), before: moving && drop === i, after: moving && drop === cards.length && i === cards.length - 1 }]"
              @pointerdown="press($event, c)"
            >
              <button
                type="button"
                class="paper grid place-items-center w-full"
                :style="{ height: `${edge}px` }"
                :aria-pressed="isChosen(c)"
                :aria-label="tr(`Página ${i + 1}. ${label(c)}`, `Page ${i + 1}. ${label(c)}`)"
                @click="toggle(c)"
                @keydown.delete.prevent="remove((x) => x.id === c.id)"
              >
                <span class="block" :style="{ transform: `rotate(${c.turns * 90}deg)` }">
                  <PdfSheet v-if="c.source !== null" :pdf="sources[c.source]!.pdf" :index="c.index" :view="c" :scale="fits(c)" :label="label(c)" />
                  <span v-else class="blank block shadow-lg" :style="{ width: `${c.width * fits(c)}px`, height: `${c.height * fits(c)}px` }" />
                </span>
              </button>
              <span class="grip touch-none" data-grip aria-hidden="true"><GripVertical class="w-5 h-5" /></span>
              <div class="flex items-center gap-1 px-1.5 pb-1">
                <span class="min-w-0 flex-1">
                  <span class="block text-sm font-bold leading-tight tabular-nums">{{ i + 1 }}</span>
                  <span class="block truncate text-[11px] leading-tight text-muted" :title="label(c)">{{ label(c) }}</span>
                </span>
                <template v-if="edge > 100">
                  <button type="button" class="small" data-still :aria-label="tr(`Girar la página ${i + 1}`, `Turn page ${i + 1}`)" @click="turn((x) => x.id === c.id, 1)"><RotateCw class="w-4 h-4" aria-hidden="true" /></button>
                  <button type="button" class="small" data-still :aria-label="tr(`Borrar la página ${i + 1}`, `Delete page ${i + 1}`)" @click="remove((x) => x.id === c.id)"><Trash2 class="w-4 h-4" aria-hidden="true" /></button>
                </template>
              </div>
            </li>
          </ol>
          <p v-if="!cards.length" class="py-10 text-center text-sm text-muted">{{ tr('Borraste todas las páginas. Deshaz el último cambio o agrega un PDF.', 'You deleted every page. Undo the last change or add a PDF.') }}</p>

          <div class="flex flex-wrap gap-2">
            <label class="btn-secondary text-sm cursor-pointer">
              <FilePlus class="w-4 h-4" aria-hidden="true" />
              <span>{{ tr('Agregar otro PDF', 'Add another PDF') }}</span>
              <input type="file" class="sr-only" accept="application/pdf,.pdf" multiple :disabled="busy" data-testid="f2-34-more" @change="onPick" />
            </label>
            <button type="button" class="btn-secondary text-sm" data-testid="f2-34-blank" @click="addBlank">
              <FilePlus class="w-4 h-4" aria-hidden="true" />
              <span>{{ tr('Agregar hoja en blanco', 'Add blank page') }}</span>
            </button>
          </div>
        </div>
      </section>

      <div v-if="result.length" ref="resultBox" class="result"><PdfViewer :files="result" /></div>
    </template>

    <Teleport to="body">
      <div v-if="moving" class="ghost" :style="{ left: `${ghost.x}px`, top: `${ghost.y}px` }" aria-hidden="true">
        {{ moving.size === 1 ? tr('Mover página', 'Move page') : tr(`Mover ${moving.size} páginas`, `Move ${moving.size} pages`) }}
      </div>
    </Teleport>
  </ToolWorkspace>
</template>

<style scoped>
.bar {
  position: sticky;
  top: 4rem;
  z-index: 10;
  border-radius: var(--radius-base) var(--radius-base) 0 0;
}
.result {
  scroll-margin-top: 5rem;
}
.tool,
.small {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  min-width: 2.25rem;
  min-height: 2.25rem;
  padding: 0.375rem;
  border-radius: var(--radius-base);
  font-size: 0.875rem;
  font-weight: 600;
}
.small {
  min-width: 1.75rem;
  min-height: 1.75rem;
  color: var(--color-muted);
}
:is(.tool, .small):hover:not(:disabled) {
  color: var(--color-text);
  background: color-mix(in srgb, var(--color-primary) 14%, transparent);
}
.tool:disabled {
  opacity: 0.35;
}
.card {
  background: var(--color-background);
  user-select: none;
  -webkit-touch-callout: none;
}
.card.chosen {
  border-color: var(--color-primary);
  outline: 2px solid var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 14%, var(--color-background));
}
.card.held {
  opacity: 0.35;
}
/* Where the page will land */
.card.before::before,
.card.after::after {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  width: 4px;
  border-radius: 2px;
  background: var(--color-primary);
}
.card.before::before {
  left: -0.5rem;
}
.card.after::after {
  right: -0.5rem;
}
.paper {
  cursor: grab;
}
.blank {
  background: white;
}
.grip {
  display: none;
  position: absolute;
  top: 0;
  left: 0;
  width: 2.75rem;
  height: 2.75rem;
  place-items: start;
}
/* Small to the eye, large for the finger */
.grip svg {
  width: 1.625rem;
  height: 1.625rem;
  padding: 0.25rem;
  color: var(--color-background);
  background: var(--color-primary);
  border-radius: var(--radius-base) 0 var(--radius-base) 0;
}
@media (pointer: coarse) {
  .grip {
    display: grid;
  }
}
.ghost {
  position: fixed;
  z-index: 60;
  padding: 0.375rem 0.75rem;
  border-radius: 999px;
  font-size: 0.8125rem;
  font-weight: 700;
  color: var(--color-background);
  background: var(--color-primary);
  box-shadow: 0 4px 14px rgb(0 0 0 / 0.35);
  transform: translate(12px, 12px);
  pointer-events: none;
}
</style>
