<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { Download, Maximize2, Minimize2, MoveHorizontal, ZoomIn, ZoomOut } from '@lucide/vue';
import { openPdfView, type PDFDocumentProxy } from '@/core/files/pdfjs';
import { formatBytes } from '@/core/limits';
import type { OutputFile } from '@/core/schema/schemaTool';
import { downloadBlob } from '@/core/security';
import { useI18n } from '@/i18n/useI18n';
import PdfSheet from './PdfSheet.vue';
import { useExpanded } from './useExpanded';

/** Shows finished PDFs as large as the page allows, before downloading them */
const props = withDefaults(defineProps<{ files: OutputFile[]; /** Hidden when the file is offered in another way */ download?: boolean }>(), { download: true });
const { locale } = useI18n();
const tr = (es: string, en: string) => (locale.value === 'en' ? en : es);
const { expanded, toggle } = useExpanded();

const chosen = ref(0);
const file = computed(() => props.files[chosen.value] ?? props.files[0]);
const pdf = shallowRef<PDFDocumentProxy | null>(null);
const views = shallowRef<Array<{ width: number; height: number }>>([]);
const problem = ref<string | null>(null);
const root = ref<HTMLElement | null>(null);
const box = ref<HTMLElement | null>(null);
const room = ref(0);
/** 1 fills the width */
const zoom = ref(1);
const current = ref(1);
let request = 0;

const widest = computed(() => Math.max(1, ...views.value.map((v) => v.width)));
// Small pages, such as receipts, are not blown up beyond what looks good
const fit = computed(() => Math.min(3, Math.max(0.05, room.value / widest.value)));
const scale = computed(() => fit.value * zoom.value);

const observer = new ResizeObserver(([e]) => {
  if (e && e.contentRect.width > 0) room.value = e.contentRect.width;
});
watch(box, (el) => {
  observer.disconnect();
  if (el) observer.observe(el);
});

function close(): void {
  request++;
  void pdf.value?.loadingTask.destroy();
  pdf.value = null;
  views.value = [];
}

watch(() => props.files, () => (chosen.value = 0));
watch(
  file,
  async (f) => {
    close();
    problem.value = null;
    zoom.value = current.value = 1;
    if (!f) return;
    const own = request;
    try {
      const doc = await openPdfView(f.bytes, false, f.password);
      if (own !== request) return void doc.loadingTask.destroy();
      const size = async (i: number) => {
        const { width, height } = (await doc.getPage(i)).getViewport({ scale: 1 });
        return { width, height };
      };
      // The first page appears at once; the rest take its size until theirs is known
      const all = Array<{ width: number; height: number }>(doc.numPages).fill(await size(1));
      if (own !== request) return void doc.loadingTask.destroy();
      views.value = [...all];
      pdf.value = doc;
      for (let i = 2; i <= doc.numPages && own === request; i++) all[i - 1] = await size(i);
      if (own === request) views.value = all;
    } catch (e) {
      if (own !== request) return;
      problem.value =
        e instanceof Error && e.name === 'PasswordException'
          ? tr('Este PDF tiene contraseña, así que aquí no se puede mostrar. Puedes descargarlo y abrirlo con su contraseña.', 'This PDF has a password, so it cannot be shown here. You can download it and open it with its password.')
          : tr('Este PDF no se pudo mostrar. Puede estar dañado o incompleto.', 'This PDF could not be shown. It may be damaged or incomplete.');
    }
  },
  { immediate: true }
);
onBeforeUnmount(() => {
  close();
  observer.disconnect();
});

/** The place being read stays in view when the pages change size */
let place = 0;
function onScroll(): void {
  const el = box.value;
  if (!el) return;
  place = el.scrollHeight > el.clientHeight ? el.scrollTop / el.scrollHeight : 0;
  const top = el.getBoundingClientRect().top + el.clientHeight / 2;
  const sheets = el.querySelectorAll<HTMLElement>('[data-page]');
  let [low, high] = [0, sheets.length - 1];
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (sheets[middle]!.getBoundingClientRect().top <= top) low = middle;
    else high = middle - 1;
  }
  current.value = low + 1;
}
watch([scale, expanded], async () => {
  const keep = place;
  await nextTick();
  if (box.value) box.value.scrollTop = keep * box.value.scrollHeight;
});
const changeZoom = (delta: number) => (zoom.value = Math.max(0.25, Math.min(5, Math.round((zoom.value + delta) * 20) / 20)));
async function expand(): Promise<void> {
  toggle();
  await nextTick();
  root.value?.querySelector<HTMLElement>('[data-expand]')?.focus();
  if (!expanded.value) root.value?.scrollIntoView({ block: 'nearest' });
}
function save(): void {
  if (file.value) downloadBlob(file.value.bytes.slice().buffer, file.value.name, file.value.mime);
}
</script>

<template>
  <Teleport to="body" :disabled="!expanded">
    <section
      ref="root"
      class="viewer flex flex-col bg-surface text-text"
      :class="expanded ? 'fixed inset-0 z-50' : 'border-y sm:border border-border sm:rounded-brand overflow-hidden'"
      :role="expanded ? 'dialog' : undefined"
      :aria-modal="expanded || undefined"
      :aria-label="tr('Vista del PDF', 'PDF view')"
      aria-live="off"
      data-testid="pdf-viewer"
      @keydown.esc="expanded && expand()"
    >
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border p-2 sm:px-3">
        <div class="min-w-0 flex-1 basis-40">
          <select v-if="files.length > 1" v-model="chosen" class="input-control text-sm" :aria-label="tr('PDF que se muestra', 'PDF being shown')" data-testid="pdf-viewer-file">
            <option v-for="(f, i) in files" :key="i" :value="i">{{ f.name }}</option>
          </select>
          <p v-else class="truncate text-sm font-semibold" :title="file?.name">{{ file?.name }}</p>
          <p class="text-xs text-muted tabular-nums" data-testid="pdf-viewer-place">
            <template v-if="pdf">{{ tr(`Página ${current} de ${views.length}`, `Page ${current} of ${views.length}`) }} · </template>{{ formatBytes(file?.bytes.length ?? 0) }}
          </p>
        </div>
        <div class="flex items-center gap-1" role="toolbar" :aria-label="tr('Tamaño de la vista', 'View size')">
          <button type="button" class="tool" :disabled="!pdf" :aria-label="tr('Alejar', 'Zoom out')" @click="changeZoom(-0.25)"><ZoomOut class="w-5 h-5" aria-hidden="true" /></button>
          <span class="hidden sm:inline w-12 text-center text-xs font-semibold tabular-nums">{{ Math.round(scale * 100) }}%</span>
          <button type="button" class="tool" :disabled="!pdf" :aria-label="tr('Acercar', 'Zoom in')" data-testid="pdf-viewer-zoom-in" @click="changeZoom(0.25)"><ZoomIn class="w-5 h-5" aria-hidden="true" /></button>
          <button type="button" class="tool" :disabled="!pdf || zoom === 1" :aria-label="tr('Ajustar al ancho', 'Fit to width')" :title="tr('Ajustar al ancho', 'Fit to width')" @click="zoom = 1"><MoveHorizontal class="w-5 h-5" aria-hidden="true" /></button>
          <button type="button" class="tool" data-expand :aria-pressed="expanded" data-testid="pdf-viewer-expand" @click="expand">
            <component :is="expanded ? Minimize2 : Maximize2" class="w-5 h-5" aria-hidden="true" />
            <span>{{ expanded ? tr('Reducir', 'Shrink') : tr('Ampliar', 'Enlarge') }}</span>
          </button>
        </div>
        <button v-if="download" type="button" class="btn-primary text-sm grow sm:grow-0" data-testid="pdf-viewer-download" @click="save">
          <Download class="w-4 h-4" aria-hidden="true" />
          <span>{{ tr('Descargar PDF', 'Download PDF') }}</span>
        </button>
      </div>

      <p v-if="problem" role="alert" class="p-6 text-sm text-center" data-testid="pdf-viewer-problem">{{ problem }}</p>
      <div v-else ref="box" class="desk overflow-auto p-1.5 sm:p-4" :class="expanded ? 'flex-1 min-h-0' : 'inline-desk'" data-pdf-scroll tabindex="0" :aria-label="tr('Páginas del PDF', 'PDF pages')" role="region" @scroll.passive="onScroll">
        <p v-if="!pdf" class="py-24 text-center text-sm text-muted">{{ tr('Abriendo el PDF…', 'Opening the PDF…') }}</p>
        <div v-else class="flex flex-col items-center gap-3 sm:gap-4 w-max min-w-full">
          <PdfSheet v-for="(view, i) in views" :key="i" :pdf="pdf" :index="i" :view="view" :scale="scale" :label="tr(`Página ${i + 1}`, `Page ${i + 1}`)" />
        </div>
      </div>
    </section>
  </Teleport>
</template>

<style scoped>
.desk {
  background: color-mix(in srgb, var(--color-border) 55%, var(--color-background));
  /* Keeps the width steady, so the fit does not change when the scroll bar appears */
  scrollbar-gutter: stable;
}
/* Nearly the whole window. On phones a little less, to leave room to scroll past it */
.inline-desk {
  max-height: 75vh;
  max-height: 75dvh;
}
@media (min-width: 640px) {
  .inline-desk {
    max-height: max(18rem, 88vh);
  }
}
.tool {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  min-width: 2.5rem;
  min-height: 2.5rem;
  padding: 0.5rem;
  border-radius: var(--radius-base);
  font-size: 0.875rem;
  font-weight: 600;
}
.tool:hover:not(:disabled) {
  background: color-mix(in srgb, var(--color-primary) 12%, transparent);
}
.tool:disabled {
  opacity: 0.4;
}
</style>
