import { zipSync } from 'fflate';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRef, PDFSignature, StandardFonts, type PDFObject, type PDFPage } from 'pdf-lib';
import { fail, ok, type ToolResult } from '@/core/contracts';
import { imageSize, sniffType } from '@/core/files/binary';
import { reencodeImage } from '@/core/files/canvas';
import { ES, type InputFile, type OutputFile, type Tr } from '@/core/schema/schemaTool';

export const PDF_MIME = 'application/pdf';
const MAX_PAGES = 5000;
const MAX_PIXELS = 50_000_000;

const contains = (b: Uint8Array, text: string): boolean => {
  const first = text.charCodeAt(0);
  for (let i = b.indexOf(first); i >= 0; i = b.indexOf(first, i + 1)) {
    let k = 1;
    while (k < text.length && b[i + k] === text.charCodeAt(k)) k++;
    if (k === text.length) return true;
  }
  return false;
};

export interface LoadedPdf {
  doc: PDFDocument;
  signed: boolean;
  hasForm: boolean;
}

export async function loadPdf(file: InputFile, tr: Tr = ES): Promise<ToolResult<LoadedPdf>> {
  if (sniffType(file.bytes) !== 'pdf') return fail('TYPE', tr(`'${file.name}' no es un PDF.`, `'${file.name}' is not a PDF.`));
  try {
    const doc = await PDFDocument.load(file.bytes, { ignoreEncryption: true, updateMetadata: false });
    if (doc.isEncrypted) return fail('ENCRYPTED', tr(`'${file.name}' está protegido o cifrado y no se puede procesar.`, `'${file.name}' is protected or encrypted and cannot be processed.`));
    if (doc.getPageCount() > MAX_PAGES) return fail('PAGES', tr(`'${file.name}' supera ${MAX_PAGES} páginas.`, `'${file.name}' exceeds ${MAX_PAGES} pages.`));
    const hasForm = doc.catalog.has(PDFName.of('AcroForm'));
    let signed = contains(file.bytes, '/ByteRange');
    if (hasForm && !signed) signed = doc.getForm().getFields().some((f) => f instanceof PDFSignature && f.acroField.dict.has(PDFName.of('V')));
    return ok({ doc, signed, hasForm });
  } catch {
    return fail('DAMAGED', tr(`'${file.name}' está dañado o usa un formato no compatible.`, `'${file.name}' is damaged or uses an unsupported format.`));
  }
}

export function pdfWarnings(p: LoadedPdf, name: string, tr: Tr): string[] {
  return [
    ...(p.signed ? [tr(`'${name}' tiene firma digital: el archivo nuevo ya no conserva su validez.`, `'${name}' is digitally signed: the new file does not keep its validity.`)] : []),
    ...(p.hasForm ? [tr(`'${name}' tiene formulario: sus campos pueden dejar de ser editables.`, `'${name}' has a form: its fields may no longer be editable.`)] : []),
  ];
}

interface PageLink {
  /** Position of the link among the notes of its page */
  at: number;
  target: number;
  view: PDFObject[];
}
const detached = new WeakMap<PDFDocument, PageLink[][]>();

/**
 * pdf-lib copies everything a page points to, and links and form fields point to other pages:
 * a page left out would stay hidden inside the new file. Those references are cut and the links noted.
 */
function detachPages(src: PDFDocument): PageLink[][] {
  const known = detached.get(src);
  if (known) return known;
  const pages = src.getPages();
  const numbers = new Map<PDFObject, number>(pages.map((p, i) => [p.ref, i]));
  const links = pages.map(({ node }) => {
    const found: PageLink[] = [];
    node.delete(PDFName.of('B'));
    const notes = node.lookup(PDFName.of('Annots'));
    if (!(notes instanceof PDFArray)) return found;
    for (let at = 0; at < notes.size(); at++) {
      const note = notes.lookup(at);
      if (!(note instanceof PDFDict)) continue;
      note.delete(PDFName.of('P'));
      const action = note.lookup(PDFName.of('A'));
      const jump = action instanceof PDFDict && action.lookup(PDFName.of('S')) === PDFName.of('GoTo');
      const dest = jump ? action.lookup(PDFName.of('D')) : note.lookup(PDFName.of('Dest'));
      const page = dest instanceof PDFArray && dest.size() > 0 ? dest.get(0) : null;
      if (!(dest instanceof PDFArray) || !(page instanceof PDFRef)) continue;
      note.delete(PDFName.of('Dest'));
      if (jump) note.delete(PDFName.of('A'));
      const target = numbers.get(page);
      if (target !== undefined) found.push({ at, target, view: dest.asArray().slice(1).filter((o) => o instanceof PDFName || o instanceof PDFNumber) });
    }
    return found;
  });
  detached.set(src, links);
  return links;
}

/** Copies pages into another document, without bringing along the ones left out */
export async function copyPages(out: PDFDocument, src: PDFDocument, indexes: number[]): Promise<PDFPage[]> {
  const links = detachPages(src);
  const made = await out.copyPages(src, indexes);
  indexes.forEach((from, i) => {
    for (const { at, target, view } of links[from]!) {
      const page = made[indexes.indexOf(target)];
      const note = made[i]!.node.lookupMaybe(PDFName.of('Annots'), PDFArray)?.lookup(at);
      if (page && note instanceof PDFDict) note.set(PDFName.of('Dest'), out.context.obj([page.ref, ...(view.length ? view : [PDFName.of('Fit')])]));
    }
  });
  return made;
}

const pdfFile = async (doc: PDFDocument, name: string): Promise<OutputFile> => ({ name, bytes: await doc.save(), mime: PDF_MIME });

export async function mergePdfs(files: InputFile[], signal?: AbortSignal, tr: Tr = ES): Promise<ToolResult<{ file: OutputFile; pages: number }>> {
  if (files.length < 2) return fail('COUNT', tr('Agrega al menos dos PDF.', 'Add at least two PDFs.'));
  const out = await PDFDocument.create();
  const warnings: string[] = [];
  for (const f of files) {
    if (signal?.aborted) return fail('CANCELLED', tr('Operación cancelada.', 'Operation cancelled.'));
    const src = await loadPdf(f, tr);
    if (!src.ok) return src;
    warnings.push(...pdfWarnings(src.data, f.name, tr));
    for (const p of await copyPages(out, src.data.doc, src.data.doc.getPageIndices())) out.addPage(p);
  }
  return ok({ file: await pdfFile(out, 'unido.pdf'), pages: out.getPageCount() }, warnings);
}

/** "1-3, 5, 8-" → groups of zero-based indexes, keeping the requested order */
export function parsePageRanges(text: string, total: number, tr: Tr = ES): ToolResult<number[][]> {
  const groups: number[][] = [];
  for (const part of text.split(',').map((s) => s.trim()).filter(Boolean)) {
    const m = /^(\d{1,5})(?:\s*(-)\s*(\d{1,5})?)?$/.exec(part);
    const from = Number(m?.[1]);
    const to = m?.[2] ? Number(m[3] ?? total) : from;
    if (!m || from < 1 || to > total || from > to) return fail('RANGE', tr(`Rango no válido: '${part}'. El PDF tiene ${total} página(s).`, `Invalid range: '${part}'. The PDF has ${total} page(s).`));
    groups.push(Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i));
  }
  return groups.length ? ok(groups) : fail('RANGE', tr('Indica qué páginas quieres.', 'Enter the pages you want.'));
}

export type SplitMode = 'extract' | 'ranges' | 'each';

export async function splitPdf(file: InputFile | undefined, mode: SplitMode, ranges: string, signal?: AbortSignal, tr: Tr = ES): Promise<ToolResult<{ file: OutputFile; pdfs: OutputFile[]; documents: number }>> {
  if (!file) return fail('COUNT', tr('Agrega un PDF.', 'Add a PDF.'));
  const src = await loadPdf(file, tr);
  if (!src.ok) return src;
  const total = src.data.doc.getPageCount();
  let groups: number[][];
  if (mode === 'each') groups = Array.from({ length: total }, (_, i) => [i]);
  else {
    const parsed = parsePageRanges(ranges, total, tr);
    if (!parsed.ok) return parsed;
    groups = mode === 'extract' ? [parsed.data.flat()] : parsed.data;
  }
  const base = file.name.replace(/\.pdf$/i, '');
  const outputs: OutputFile[] = [];
  const digits = String(groups.length).length;
  for (const [i, g] of groups.entries()) {
    if (signal?.aborted) return fail('CANCELLED', tr('Operación cancelada.', 'Operation cancelled.'));
    const doc = await PDFDocument.create();
    for (const p of await copyPages(doc, src.data.doc, g)) doc.addPage(p);
    outputs.push(await pdfFile(doc, groups.length === 1 ? `${base}-paginas.pdf` : `${base}-${String(i + 1).padStart(digits, '0')}.pdf`));
  }
  const warnings = pdfWarnings(src.data, file.name, tr);
  if (outputs.length === 1) return ok({ file: outputs[0]!, pdfs: outputs, documents: 1 }, warnings);
  const zip = zipSync(Object.fromEntries(outputs.map((o) => [o.name, o.bytes])), { level: 0 });
  return ok({ file: { name: `${base}-dividido.zip`, bytes: zip, mime: 'application/zip' }, pdfs: outputs, documents: outputs.length }, warnings);
}

export type PageSize = 'image' | 'letter' | 'a4';
const SIZES = { letter: [612, 792], a4: [595.28, 841.89] } as const;

export async function imagesToPdf(files: InputFile[], size: PageSize, margin: number, signal?: AbortSignal, tr: Tr = ES): Promise<ToolResult<{ file: OutputFile; pages: number }>> {
  if (files.length === 0) return fail('COUNT', tr('Agrega al menos una imagen.', 'Add at least one image.'));
  if (!Number.isFinite(margin) || margin < 0 || margin > 200) return fail('MARGIN', tr('El margen va de 0 a 200 puntos.', 'Margin ranges from 0 to 200 points.'));
  const doc = await PDFDocument.create();
  const warnings: string[] = [];
  for (const f of files) {
    if (signal?.aborted) return fail('CANCELLED', tr('Operación cancelada.', 'Operation cancelled.'));
    const type = sniffType(f.bytes);
    const dim = imageSize(f.bytes);
    if (!['png', 'jpeg', 'webp'].includes(type) || !dim || dim.width * dim.height === 0) return fail('TYPE', tr(`'${f.name}' no es una imagen PNG, JPG o WebP válida.`, `'${f.name}' is not a valid PNG, JPG or WebP image.`));
    if (dim.width * dim.height > MAX_PIXELS) return fail('PIXELS', tr(`'${f.name}' supera 50 megapíxeles.`, `'${f.name}' exceeds 50 megapixels.`));
    let bytes = f.bytes;
    let kind = type;
    // PDF viewers ignore EXIF orientation, so rotated JPEGs must be redrawn upright
    if (type === 'webp' || (type === 'jpeg' && contains(f.bytes.subarray(0, 65_536), 'Exif') && typeof createImageBitmap !== 'undefined')) {
      const mime = type === 'webp' ? 'image/png' : 'image/jpeg';
      const r = await reencodeImage(f.bytes, `image/${type}`, { mime, quality: 0.95, size: (width, height) => ({ width, height }) });
      if (r === 'unsupported') return fail('DECODE', tr(`Tu navegador no puede leer '${f.name}'.`, `Your browser cannot read '${f.name}'.`));
      bytes = r.bytes;
      kind = type === 'webp' ? 'png' : 'jpeg';
    }
    try {
      const img = kind === 'png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
      let page: PDFPage;
      if (size === 'image') page = doc.addPage([img.width + margin * 2, img.height + margin * 2]);
      else {
        const [w, h] = SIZES[size];
        page = doc.addPage(img.width > img.height ? [h, w] : [w, h]);
      }
      const box = { w: page.getWidth() - margin * 2, h: page.getHeight() - margin * 2 };
      const scale = Math.min(box.w / img.width, box.h / img.height, 1);
      page.drawImage(img, { x: (page.getWidth() - img.width * scale) / 2, y: (page.getHeight() - img.height * scale) / 2, width: img.width * scale, height: img.height * scale });
    } catch {
      return fail('DAMAGED', tr(`'${f.name}' está dañada o usa un formato no compatible.`, `'${f.name}' is damaged or uses an unsupported format.`));
    }
  }
  return ok({ file: await pdfFile(doc, 'imagenes.pdf'), pages: doc.getPageCount() }, warnings);
}

export async function samplePdf(title: string, pages: number): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) doc.addPage([400, 300]).drawText(`${title} - ${i}/${pages}`, { x: 40, y: 150, size: 18, font });
  return doc.save();
}
