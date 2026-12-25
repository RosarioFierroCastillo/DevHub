import { nextTick, onBeforeUnmount, ref, shallowRef, type Ref } from 'vue';
import { useExpanded } from '@/components/pdf/useExpanded';
import { openPdfView, type PDFDocumentProxy } from '@/core/files/pdfjs';
import { formatBytes, LIMITS } from '@/core/limits';
import type { InputFile, Tr } from '@/core/schema/schemaTool';
import { openForm, type OpenedPdf, type PageView } from './engine';

const MAX_BYTES = LIMITS.MAX_FILE_BYTES * 4;

/** Opening, zoom and full window for the tools that work on top of the pages of one PDF */
export function usePdfStage(tr: Tr, on: { board: Ref<HTMLElement | null>; editor: Ref<HTMLElement | null>; open: (form: OpenedPdf) => void; clear: () => void }) {
  const file = shallowRef<InputFile | null>(null);
  const pdf = shallowRef<PDFDocumentProxy | null>(null);
  const pages = shallowRef<PageView[]>([]);
  const scale = ref(1);
  const busy = ref(false);
  const error = ref<string | null>(null);
  const openWarnings = ref<string[]>([]);
  const { board, editor } = on;
  const { expanded, toggle } = useExpanded();
  let request = 0;

  function clear(): void {
    request++;
    expanded.value = false;
    void pdf.value?.loadingTask.destroy();
    pdf.value = null;
    file.value = null;
    pages.value = [];
    busy.value = false;
    error.value = null;
    openWarnings.value = [];
    on.clear();
  }
  onBeforeUnmount(clear);

  /** As large as the space allows */
  function fit(): void {
    const room = (board.value?.clientWidth ?? 800) - (window.innerWidth < 640 ? 38 : 48);
    scale.value = Math.max(0.3, Math.min(2.5, Math.floor((room / Math.max(1, ...pages.value.map((v) => v.width))) * 20) / 20));
  }
  const zoom = (delta: number) => (scale.value = Math.max(0.3, Math.min(3, Math.round((scale.value + delta) * 20) / 20)));
  async function expand(): Promise<void> {
    toggle();
    await nextTick();
    fit();
    await nextTick();
    editor.value?.querySelector<HTMLElement>('[data-expand]')?.focus();
  }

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
      openWarnings.value = form.data.warnings;
      on.open(form.data);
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
  function choose(f: File): void {
    if (f.size > MAX_BYTES) {
      error.value = tr(`El archivo supera ${formatBytes(MAX_BYTES)}.`, `The file exceeds ${formatBytes(MAX_BYTES)}.`);
      return;
    }
    void open(f.name, async () => new Uint8Array(await f.arrayBuffer()));
  }

  /** The page in the middle of the window and the height of that point on it, in page units */
  function middle(): { page: number; y: number } | null {
    const center = window.innerHeight / 2;
    const shown = Array.from(board.value?.querySelectorAll<HTMLElement>('[data-page]') ?? [], (el) => ({ page: Number(el.dataset.page), box: el.getBoundingClientRect() }));
    const best = shown.sort((a, b) => Math.abs((a.box.top + a.box.bottom) / 2 - center) - Math.abs((b.box.top + b.box.bottom) / 2 - center))[0];
    return best ? { page: best.page, y: Math.max(20, Math.min(pages.value[best.page]!.height - 20, (center - best.box.top) / scale.value)) } : null;
  }

  /** Runs a save, unless the file was closed meanwhile */
  async function whileOpen<T>(job: (file: InputFile) => Promise<T>): Promise<T | undefined> {
    if (!file.value || busy.value) return undefined;
    const own = request;
    busy.value = true;
    error.value = null;
    try {
      const done = await job(file.value);
      return own === request ? done : undefined;
    } finally {
      if (own === request) busy.value = false;
    }
  }

  return { file, pdf, pages, scale, busy, error, openWarnings, expanded, clear, open, choose, zoom, expand, middle, whileOpen };
}
