import { OPS } from 'pdfjs-dist';
import { fail, ok, type ToolResult } from '@/core/contracts';
import { sniffType } from '@/core/files/binary';
import { openPdfView, type PDFDocumentProxy } from '@/core/files/pdfjs';
import type { InputFile, Tr } from '@/core/schema/schemaTool';
import { readPage, type PageContent } from './content';
import { hiddenText } from './document';
import type { PageLayout } from './layout';
import type { Cutter, PictureFile } from './toWord';

const MAX_PIXELS = 24_000_000;

export async function openPdf(file: InputFile | undefined, tr: Tr): Promise<ToolResult<PDFDocumentProxy>> {
  if (!file) return fail('FILES', tr('Elige un PDF.', 'Choose a PDF.'));
  if (sniffType(file.bytes) !== 'pdf') return fail('TYPE', tr(`'${file.name}' no es un PDF.`, `'${file.name}' is not a PDF.`));
  try {
    return ok(await openPdfView(file.bytes, true));
  } catch (e) {
    if (e instanceof Error && e.name === 'PasswordException') return fail('ENCRYPTED', tr(`'${file.name}' tiene contraseña para abrirse. Quítasela primero.`, `'${file.name}' needs a password to open. Remove it first.`));
    return fail('DAMAGED', tr(`'${file.name}' está dañado o usa un formato no compatible.`, `'${file.name}' is damaged or uses an unsupported format.`));
  }
}

export async function readPages(doc: PDFDocumentProxy, pages: number[], stopped: () => boolean): Promise<PageContent[] | null> {
  const out: PageContent[] = [];
  for (const n of pages) {
    if (stopped()) return null;
    const page = await doc.getPage(n + 1);
    out.push(await readPage(page, OPS));
  }
  return out;
}

export interface RenderOptions {
  scale: number;
  /** Order of the text operations that must not be drawn */
  hide?: Set<number>;
  background?: string;
}
export async function renderPage(doc: PDFDocumentProxy, n: number, o: RenderOptions): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(n + 1);
  const size = page.getViewport({ scale: 1 });
  const scale = Math.min(o.scale, Math.sqrt(MAX_PIXELS / (size.width * size.height)), 16_000 / Math.max(size.width, size.height));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  let read = 0;
  let texts = -1;
  const order = new Map<number, number>();
  const filter = (i: number, list: { fnArray: number[] }): boolean => {
    for (; read <= i; read++) if (list.fnArray[read] === OPS.showText) order.set(read, ++texts);
    const own = order.get(i);
    return own === undefined || !o.hide?.has(own);
  };
  await page.render({ canvas, viewport, background: o.background ?? 'white', ...(o.hide?.size ? { operationsFilter: ((i: number, list: { fnArray: number[] }) => filter(i, list)) as never } : {}) }).promise;
  return canvas;
}

export async function encodeCanvas(canvas: HTMLCanvasElement, mime: 'image/png' | 'image/jpeg' | 'image/webp', quality = 0.92): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));
  if (!blob || blob.type !== mime) throw new Error('CANVAS');
  return new Uint8Array(await blob.arrayBuffer());
}
/** Drawings stay sharp as PNG; photographs weigh much less as JPEG */
export async function smallestPicture(canvas: HTMLCanvasElement): Promise<PictureFile> {
  const png = await encodeCanvas(canvas, 'image/png');
  if (png.length < 150_000) return { bytes: png, mime: 'image/png' };
  const jpeg = await encodeCanvas(canvas, 'image/jpeg', 0.9);
  return jpeg.length < png.length * 0.6 ? { bytes: jpeg, mime: 'image/jpeg' } : { bytes: png, mime: 'image/png' };
}

/** Takes pictures from the drawn page, so masks, crops and rotations look as they do in the PDF */
export function makeCutter(doc: PDFDocumentProxy, numbers: number[], contents: PageContent[], layouts: () => PageLayout[]): Cutter {
  return async (index, boxes, wholePage) => {
    if (!boxes.length) return [];
    const content = contents[index]!;
    const scale = Math.min(5, Math.max(1.6, ...boxes.map((b) => Math.min(5, b.density || 2))));
    const canvas = await renderPage(doc, numbers[index]!, { scale, ...(wholePage ? {} : { hide: hiddenText(content, layouts()[index]!) }) });
    const k = canvas.width / content.width;
    const out: PictureFile[] = [];
    for (const b of boxes) {
      const [x, y] = [Math.max(0, Math.floor(b.x * k)), Math.max(0, Math.floor(b.y * k))];
      const piece = document.createElement('canvas');
      piece.width = Math.max(1, Math.min(canvas.width - x, Math.ceil(b.w * k)));
      piece.height = Math.max(1, Math.min(canvas.height - y, Math.ceil(b.h * k)));
      piece.getContext('2d')!.drawImage(canvas, -x, -y);
      out.push(await smallestPicture(piece));
    }
    canvas.width = canvas.height = 0;
    return out;
  };
}

/** Everything in the page except its text, or null when it is a blank sheet */
export function slideBackground(doc: PDFDocumentProxy, numbers: number[], contents: PageContent[], layouts: PageLayout[]): (index: number) => Promise<PictureFile | null> {
  return async (index) => {
    const c = contents[index]!;
    const layout = layouts[index]!;
    const drawn = c.background || c.images.length + c.strokes.length + c.fills.length + c.rules.length > 0 || layout.scanned || c.glyphs.some((g) => g.angle);
    if (!drawn) return null;
    // Vertical text has no place in the text boxes, so it stays in the picture
    const hide = layout.scanned ? new Set<number>() : hiddenText(c, layout, true);
    const canvas = await renderPage(doc, numbers[index]!, { scale: Math.min(3, 2000 / Math.max(c.width, c.height)), hide });
    const file = await smallestPicture(canvas);
    canvas.width = canvas.height = 0;
    return file;
  };
}
