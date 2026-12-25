import { zipSync } from 'fflate';
import { fail, ok, type ToolResult } from '@/core/contracts';
import { breather } from '@/core/office/web';
import { encodeCanvas, makeCutter, openPdf, readPages, renderPage, slideBackground } from '@/core/pdf/browser';
import type { PageContent } from '@/core/pdf/content';
import { hiddenText, layoutDocument, type PdfDocumentLayout } from '@/core/pdf/document';
import type { PDFDocumentProxy } from '@/core/files/pdfjs';
import type { InputFile, OutputFile, RunContext, Tr } from '@/core/schema/schemaTool';
import { parsePageRanges } from '@/tools/f2-18-pdf-tools/engine';

const MAX_PAGES = 500;
const MAX_IMAGES = 200;
export const TYPES = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
} as const;

export interface Converted {
  file: OutputFile;
  pages: number;
  extra?: Array<readonly [string, string]>;
  text?: string;
  html?: string;
}
type Ctx = Pick<RunContext, 'signal' | 'tr' | 'locale'>;
class Stopped extends Error {}

interface Work {
  doc: PDFDocumentProxy;
  numbers: number[];
  name: string;
  tick: () => Promise<void>;
  tr: Tr;
}

/** Opens the PDF, picks the pages and always frees the memory at the end */
async function withPdf(file: InputFile | undefined, pages: string, max: number, ctx: Ctx, work: (w: Work) => Promise<ToolResult<Converted>>): Promise<ToolResult<Converted>> {
  const { tr, signal } = ctx;
  const opened = await openPdf(file, tr);
  if (!opened.ok) return opened;
  const doc = opened.data;
  const breathe = breather();
  const tick = async () => {
    await breathe();
    if (signal.aborted) throw new Stopped();
  };
  try {
    let numbers = Array.from({ length: doc.numPages }, (_, i) => i);
    if (pages.trim()) {
      const parsed = parsePageRanges(pages, doc.numPages, tr);
      if (!parsed.ok) return parsed;
      numbers = [...new Set(parsed.data.flat())];
    }
    if (numbers.length > max) return fail('PAGES', tr(`Son ${numbers.length} páginas y el máximo es ${max}. Indica un rango y hazlo por partes.`, `There are ${numbers.length} pages and the limit is ${max}. Enter a range and do it in parts.`));
    return await work({ doc, numbers, name: file!.name.replace(/\.pdf$/i, '') || 'documento', tick, tr });
  } catch (e) {
    if (e instanceof Stopped || signal.aborted) return fail('CANCELLED', tr('Operación cancelada.', 'Operation cancelled.'));
    throw e;
  } finally {
    await doc.loadingTask.destroy();
  }
}

interface Read {
  contents: PageContent[];
  layout: PdfDocumentLayout;
  warnings: string[];
  /** No page has text that can be read */
  empty: boolean;
}
async function read(w: Work, signal: AbortSignal, o: { headers: boolean; cells?: boolean }): Promise<Read> {
  const contents = await readPages(w.doc, w.numbers, () => signal.aborted);
  if (!contents) throw new Stopped();
  const layout = await layoutDocument(contents, { ...o, tick: w.tick });
  const warnings: string[] = [];
  const scanned = layout.pages.filter((p) => p.scanned).length;
  if (scanned) warnings.push(w.tr(`${scanned} página(s) no tienen texto que se pueda leer (son escaneos o dibujos). Esta herramienta no reconoce letras dentro de imágenes.`, `${scanned} page(s) have no readable text (they are scans or drawings). This tool does not recognize letters inside pictures.`));
  if (layout.pages.some((p) => p.recognized)) warnings.push(w.tr('El PDF es un escaneo con texto reconocido por otro programa: revisa que las palabras estén bien.', 'The PDF is a scan whose text was recognized by another program: check that the words are right.'));
  return { contents, layout, warnings, empty: scanned === layout.pages.length };
}
const noText = (tr: Tr) => fail('NO_TEXT', tr('El PDF no tiene texto que se pueda leer: parece un escaneo. Puedes convertirlo a imágenes o a Word, donde cada página queda como imagen.', 'The PDF has no readable text: it looks like a scan. You can convert it to images or to Word, where every page becomes a picture.'));

export function pdfToWord(file: InputFile | undefined, o: { pages: string; pageBreaks: boolean; headers: boolean }, ctx: Ctx): Promise<ToolResult<Converted>> {
  return withPdf(file, o.pages, MAX_PAGES, ctx, async (w) => {
    const { writeDocx } = await import('@/core/pdf/toWord');
    const r = await read(w, ctx.signal, { headers: o.headers });
    const cut = makeCutter(w.doc, w.numbers, r.contents, () => r.layout.pages);
    const bytes = await writeDocx(r.layout, cut, { pageBreaks: o.pageBreaks, title: w.name }, w.tick);
    return ok({ file: { name: `${w.name}.docx`, bytes, mime: TYPES.docx }, pages: w.numbers.length }, r.warnings);
  });
}

export function pdfToExcel(file: InputFile | undefined, o: { pages: string; oneSheet: boolean; tablesOnly: boolean; numbers: boolean }, ctx: Ctx): Promise<ToolResult<Converted>> {
  return withPdf(file, o.pages, MAX_PAGES, ctx, async (w) => {
    const { writeXlsx } = await import('@/core/pdf/toExcel');
    const { tr } = w;
    const r = await read(w, ctx.signal, { headers: true, cells: true });
    if (r.empty) return noText(tr);
    const cut = makeCutter(w.doc, w.numbers, r.contents, () => r.layout.pages);
    const x = await writeXlsx(r.layout.pages, w.numbers, cut, { oneSheet: o.oneSheet, tablesOnly: o.tablesOnly, numbers: o.numbers, pageName: tr('Página', 'Page'), dataName: tr('Datos', 'Data') }, w.tick);
    if (o.tablesOnly && !x.tables) return fail('NO_TABLES', tr('No se encontraron tablas. Desactiva "Solo las tablas" para pasar todo el texto.', 'No tables were found. Turn off "Tables only" to move all the text.'));
    if (!x.tables) r.warnings.push(tr('No se encontraron tablas: el texto quedó en renglones.', 'No tables were found: the text was placed in rows.'));
    return ok({ file: { name: `${w.name}.xlsx`, bytes: x.bytes, mime: TYPES.xlsx }, pages: w.numbers.length, extra: [[tr('Tablas', 'Tables'), String(x.tables)], [tr('Celdas con números', 'Cells with numbers'), String(x.numbers)]] }, r.warnings);
  });
}

export function pdfToSlides(file: InputFile | undefined, o: { pages: string }, ctx: Ctx): Promise<ToolResult<Converted>> {
  return withPdf(file, o.pages, MAX_IMAGES, ctx, async (w) => {
    const { writePptx } = await import('@/core/pdf/toSlides');
    const r = await read(w, ctx.signal, { headers: false });
    const bytes = await writePptx(r.layout.pages, slideBackground(w.doc, w.numbers, r.contents, r.layout.pages), w.name, w.tick);
    return ok({ file: { name: `${w.name}.pptx`, bytes, mime: TYPES.pptx }, pages: w.numbers.length }, r.warnings);
  });
}

export type TextFormat = 'txt' | 'md' | 'html';
export function pdfToText(file: InputFile | undefined, o: { pages: string; format: TextFormat; headers: boolean; marks: boolean }, ctx: Ctx): Promise<ToolResult<Converted>> {
  return withPdf(file, o.pages, MAX_PAGES, ctx, async (w) => {
    const { toHtml, toMarkdown, toPlainText } = await import('@/core/pdf/toText');
    const { tr } = w;
    const r = await read(w, ctx.signal, { headers: o.headers });
    if (r.empty) return noText(tr);
    const label = (i: number) => `${tr('Página', 'Page')} ${w.numbers[i]! + 1}`;
    const text = o.format === 'html' ? toHtml(r.layout, w.name, ctx.locale === 'en' ? 'en' : 'es') : o.format === 'md' ? toMarkdown(r.layout, (i) => (o.marks ? `*${label(i)}*\n\n` : '')) : toPlainText(r.layout, (i) => (o.marks ? `--- ${label(i)} ---\n` : ''));
    const mime = { txt: 'text/plain', md: 'text/markdown', html: 'text/html' }[o.format];
    const words = text.replace(/<[^>]+>/g, ' ').match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
    return ok({ file: { name: `${w.name}.${o.format}`, bytes: new TextEncoder().encode(text), mime }, pages: w.numbers.length, extra: o.format === 'html' ? [] : [[tr('Palabras', 'Words'), String(words)]], text, ...(o.format === 'html' ? { html: text } : {}) }, r.warnings);
  });
}

export type ImageFormat = 'png' | 'jpeg' | 'webp';
export function pdfToImages(file: InputFile | undefined, o: { pages: string; what: 'pages' | 'pictures'; format: ImageFormat; dpi: number; quality: number }, ctx: Ctx): Promise<ToolResult<Converted>> {
  const { tr } = ctx;
  if (![72, 150, 300].includes(o.dpi)) return Promise.resolve(fail('DPI', tr('Elige una resolución de la lista.', 'Choose a resolution from the list.')));
  return withPdf(file, o.pages, MAX_IMAGES, ctx, async (w) => {
    const ext = o.format === 'jpeg' ? 'jpg' : o.format;
    const encode = (c: HTMLCanvasElement) => encodeCanvas(c, `image/${o.format}`, o.quality);
    const files: OutputFile[] = [];
    const digits = String(Math.max(...w.numbers) + 1).length;
    const label = (n: number) => String(n + 1).padStart(digits, '0');
    let reduced = false;
    let total = 0;
    const add = (name: string, bytes: Uint8Array) => {
      total += bytes.length;
      files.push({ name, bytes, mime: `image/${o.format}` });
    };
    const heavy = () => total > 600 * 1024 * 1024;
    for (const n of w.numbers) {
      await w.tick();
      if (heavy()) return fail('SIZE', tr('Las imágenes pesan demasiado juntas. Usa menos páginas o menor resolución.', 'The images are too large together. Use fewer pages or a lower resolution.'));
      const page = await w.doc.getPage(n + 1);
      if (o.what === 'pages') {
        const canvas = await renderPage(w.doc, n, { scale: o.dpi / 72 });
        reduced ||= canvas.width < (page.getViewport({ scale: 1 }).width * o.dpi) / 72 - 2;
        add(`${w.name}-${label(n)}.${ext}`, await encode(canvas));
        canvas.width = canvas.height = 0;
      } else {
        const content = (await readPages(w.doc, [n], () => ctx.signal.aborted))?.[0];
        if (!content) throw new Stopped();
        const list = content.images.filter((i) => i.w > 12 && i.h > 12);
        if (!list.length) continue;
        // Texts written over a photo are left out of it
        const layout = (await layoutDocument([content], { headers: false, tick: w.tick })).pages[0]!;
        const canvas = await renderPage(w.doc, n, { scale: Math.min(5, Math.max(1, ...list.map((i) => i.pixels))), hide: layout.scanned ? new Set() : hiddenText(content, layout) });
        const k = canvas.width / content.width;
        for (const [i, b] of list.entries()) {
          const piece = document.createElement('canvas');
          piece.width = Math.max(1, Math.round(b.w * k));
          piece.height = Math.max(1, Math.round(b.h * k));
          piece.getContext('2d')!.drawImage(canvas, -Math.round(b.x * k), -Math.round(b.y * k));
          add(`${w.name}-${label(n)}-${String(i + 1).padStart(2, '0')}.${ext}`, await encode(piece));
        }
        canvas.width = canvas.height = 0;
      }
    }
    if (!files.length) return fail('NO_PICTURES', tr('Esas páginas no tienen fotos. Elige "Cada página completa" para guardarlas como imagen.', 'Those pages have no photos. Choose "Every full page" to save them as images.'));
    const warnings = reduced ? [tr('Hay páginas muy grandes: su resolución se redujo para que el navegador pudiera dibujarlas.', 'Some pages are very large: their resolution was reduced so the browser could draw them.')] : [];
    const extra = [[tr('Imágenes', 'Images'), String(files.length)] as const];
    if (files.length === 1) return ok({ file: files[0]!, pages: w.numbers.length, extra }, warnings);
    const zip = zipSync(Object.fromEntries(files.map((f) => [f.name, f.bytes])), { level: 0 });
    return ok({ file: { name: `${w.name}-${tr('imagenes', 'images')}.zip`, bytes: zip, mime: 'application/zip' }, pages: w.numbers.length, extra }, warnings);
  });
}

/** A small document with a heading, a paragraph, a list and a table with lines */
export async function sampleReport(): Promise<Uint8Array> {
  const { PDFDocument, rgb, StandardFonts } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  const [font, bold] = [await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold)];
  const page = doc.addPage([612, 792]);
  const write = (text: string, x: number, y: number, size = 11, f = font) => page.drawText(text, { x, y, size, font: f });
  write('Reporte de ventas', 72, 700, 22, bold);
  ['Este documento de ejemplo resume las ventas del primer trimestre y sirve para', 'comprobar que los párrafos, las listas y las tablas se conservan al convertir el', 'archivo.'].forEach((t, i) => write(t, 72, 664 - i * 15));
  ['Entregas completas', 'Pagos al corriente'].forEach((t, i) => write(`• ${t}`, 84, 608 - i * 16));
  const rows = [['Producto', 'Cantidad', 'Importe'], ['Cemento gris', '120', '$22,740.00'], ['Varilla 3/8', '85', '$14,025.50'], ['Pintura blanca', '40', '$9,960.00']];
  const xs = [72, 252, 352, 472];
  rows.forEach((r, i) => r.forEach((t, c) => {
    const f = i === 0 ? bold : font;
    write(t, c === 0 ? xs[0]! + 6 : xs[c + 1]! - 6 - f.widthOfTextAtSize(t, 11), 548 - i * 22, 11, f);
  }));
  const line = (x0: number, y0: number, x1: number, y1: number) => page.drawLine({ start: { x: x0, y: y0 }, end: { x: x1, y: y1 }, thickness: 0.75, color: rgb(0.4, 0.45, 0.5) });
  for (let i = 0; i <= rows.length; i++) line(xs[0]!, 563 - i * 22, xs[3]!, 563 - i * 22);
  for (const x of xs) line(x, 563, x, 563 - rows.length * 22);
  return doc.save();
}
