import { degrees, rgb, StandardFonts, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import { fail, ok, type ToolResult } from '@/core/contracts';
import { imageSize, sniffType } from '@/core/files/binary';
import { reencodeImage } from '@/core/files/canvas';
import { ES, type InputFile, type OutputFile, type Tr } from '@/core/schema/schemaTool';
import { loadPdf, parsePageRanges, PDF_MIME } from '@/tools/f2-18-pdf-tools/engine';

const INKS = { gray: rgb(0.45, 0.45, 0.45), red: rgb(0.78, 0.1, 0.1), blue: rgb(0.1, 0.27, 0.66), black: rgb(0, 0, 0) };
export type Ink = keyof typeof INKS;

/** The page as it is seen: turned and cropped. `at` goes from there to the coordinates of the file */
export function seenPage(page: PDFPage) {
  const crop = page.getCropBox();
  const turn = ((page.getRotation().angle % 360) + 360) % 360;
  const side = turn % 180 !== 0;
  const at = (u: number, v: number): { x: number; y: number } => {
    const [x, y] = turn === 90 ? [crop.width - v, u] : turn === 180 ? [crop.width - u, crop.height - v] : turn === 270 ? [v, crop.height - u] : [u, v];
    return { x: crop.x + x, y: crop.y + y };
  };
  return { width: side ? crop.height : crop.width, height: side ? crop.width : crop.height, turn, at };
}

function unsupported(font: PDFFont, text: string): string {
  return [...new Set(text)].filter((c) => { try { font.encodeText(c); return false; } catch { return true; } }).join(' ');
}
const output = (file: InputFile, ending: string, bytes: Uint8Array): OutputFile => ({ name: `${file.name.replace(/\.pdf$/i, '').slice(0, 100)}-${ending}.pdf`, bytes, mime: PDF_MIME });
const signedNote = (signed: boolean, tr: Tr) => (signed ? [tr('Este PDF tiene firma digital: el archivo nuevo ya no conserva su validez.', 'This PDF is digitally signed: the new file does not keep its validity.')] : []);

export interface Watermark {
  text: string;
  image?: InputFile;
  place: 'diagonal' | 'center' | 'tile' | 'bottom';
  size: 'small' | 'medium' | 'large';
  ink: Ink;
  /** From 5 to 100 */
  opacity: number;
  pages: string;
}

export async function addWatermark(file: InputFile | undefined, o: Watermark, signal?: AbortSignal, tr: Tr = ES): Promise<ToolResult<{ file: OutputFile; pages: number }>> {
  if (!file) return fail('COUNT', tr('Agrega un PDF.', 'Add a PDF.'));
  if (!(o.opacity >= 5 && o.opacity <= 100)) return fail('OPACITY', tr('La intensidad va de 5 a 100.', 'Strength ranges from 5 to 100.'));
  const src = await loadPdf(file, tr);
  if (!src.ok) return src;
  const { doc, signed } = src.data;
  const chosen = o.pages.trim() ? parsePageRanges(o.pages, doc.getPageCount(), tr) : ok([doc.getPageIndices()]);
  if (!chosen.ok) return chosen;
  let picture: PDFImage | null = null;
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const text = o.text.trim();
  if (o.image) {
    const { image } = o;
    const kind = sniffType(image.bytes);
    const dim = imageSize(image.bytes);
    if (!['png', 'jpeg', 'webp'].includes(kind) || !dim) return fail('IMAGE', tr(`'${image.name}' no es una imagen PNG, JPG o WebP válida.`, `'${image.name}' is not a valid PNG, JPG or WebP image.`));
    try {
      if (kind === 'jpeg') picture = await doc.embedJpg(image.bytes);
      else {
        const r = kind === 'png' ? image : await reencodeImage(image.bytes, 'image/webp', { mime: 'image/png', quality: 1, size: (width, height) => ({ width, height }) });
        if (r !== 'unsupported') picture = await doc.embedPng(r.bytes);
      }
    } catch { /* told below */ }
    if (!picture) return fail('IMAGE', tr(`'${image.name}' no se pudo leer.`, `'${image.name}' could not be read.`));
  } else {
    if (!text) return fail('TEXT', tr('Escribe el texto de la marca.', 'Enter the text of the watermark.'));
    if (text.length > 80 || /[\r\n]/.test(text)) return fail('TEXT', tr('El texto admite hasta 80 letras.', 'The text allows up to 80 letters.'));
    const bad = unsupported(font, text);
    if (bad) return fail('TEXT', tr(`La letra del PDF no tiene estos signos: ${bad}`, `The PDF font does not have these characters: ${bad}`));
  }
  // Shape of the mark when it is 1 point tall
  const shape = picture ? picture.width / picture.height : font.widthOfTextAtSize(text, 1) / 0.72;
  const pages = [...new Set(chosen.data.flat())];
  for (const [n, i] of pages.entries()) {
    if (signal?.aborted) return fail('CANCELLED', tr('Operación cancelada.', 'Operation cancelled.'));
    if (n % 100 === 99) await new Promise((r) => setTimeout(r));
    const page = doc.getPage(i);
    const { width, height, turn, at } = seenPage(page);
    const diagonal = o.place === 'diagonal' && !picture;
    const tilt = o.place === 'tile' ? Math.PI / 6 : diagonal ? Math.atan2(height, width) : 0;
    const share = { small: 0.35, medium: 0.6, large: 0.85 }[o.size];
    const long = o.place === 'tile' ? Math.min(width, height) * share * 0.45 : o.place === 'bottom' ? width * share * 0.6 : (diagonal ? Math.hypot(width, height) * 0.85 : width) * share;
    // Short texts and tall pictures do not fill the page either
    const tall = Math.min(long / shape, (o.place === 'bottom' ? 0.06 : o.place === 'tile' ? 0.12 : picture ? 0.8 : 0.2) * Math.min(height, width * 1.4));
    const wide = tall * shape;
    const draw = (cu: number, cv: number) => {
      const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
      const spot = at(cu - (wide / 2) * cos + (tall / 2) * sin, cv - (wide / 2) * sin - (tall / 2) * cos);
      const common = { ...spot, rotate: degrees((tilt * 180) / Math.PI + turn), opacity: o.opacity / 100 };
      if (picture) page.drawImage(picture, { ...common, width: wide, height: tall });
      else page.drawText(text, { ...common, size: tall / 0.72, font, color: INKS[o.ink] });
    };
    if (o.place === 'tile') {
      const [stepU, stepV] = [wide + Math.max(tall * 1.5, 40), Math.max(tall * 4, 70)];
      const reach = Math.hypot(width, height) / 2;
      const [cols, rows] = [Math.ceil(reach / stepU), Math.ceil(reach / stepV)];
      for (let r = -rows; r <= rows; r++) for (let c = -cols; c <= cols; c++) {
        const [a, b] = [(c + (r % 2 ? 0.5 : 0)) * stepU, r * stepV];
        const [u, v] = [width / 2 + a * Math.cos(tilt) - b * Math.sin(tilt), height / 2 + a * Math.sin(tilt) + b * Math.cos(tilt)];
        if (u > -wide / 2 && u < width + wide / 2 && v > -wide / 2 && v < height + wide / 2) draw(u, v);
      }
    } else draw(width / 2, o.place === 'bottom' ? 18 + tall / 2 : height / 2);
  }
  return ok({ file: output(file, tr('con-marca', 'watermarked'), await doc.save({ updateFieldAppearances: false })), pages: pages.length }, signedNote(signed, tr));
}

export interface Numbering {
  place: 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center' | 'top-right' | 'top-left';
  style: 'n' | 'n-of' | 'page' | 'page-of' | 'folio';
  /** First page that gets a number, counted from 1 */
  from: number;
  /** Number of that page */
  start: number;
  size: number;
}

export async function addNumbers(file: InputFile | undefined, o: Numbering, signal?: AbortSignal, tr: Tr = ES): Promise<ToolResult<{ file: OutputFile; pages: number }>> {
  if (!file) return fail('COUNT', tr('Agrega un PDF.', 'Add a PDF.'));
  if (!Number.isInteger(o.start) || o.start < 0 || o.start > 1_000_000) return fail('START', tr('El primer número debe ser un entero de 0 a 1,000,000.', 'The first number must be a whole number from 0 to 1,000,000.'));
  if (!(o.size >= 6 && o.size <= 40)) return fail('SIZE', tr('El tamaño de letra va de 6 a 40.', 'Font size ranges from 6 to 40.'));
  const src = await loadPdf(file, tr);
  if (!src.ok) return src;
  const { doc, signed } = src.data;
  const total = doc.getPageCount();
  if (!Number.isInteger(o.from) || o.from < 1 || o.from > total) return fail('FROM', tr(`Este PDF tiene ${total} página(s): elige desde cuál numerar.`, `This PDF has ${total} page(s): choose where numbering starts.`));
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const last = o.start + total - o.from;
  const digits = Math.max(4, String(last).length);
  const write = (n: number) => ({ n: String(n), 'n-of': tr(`${n} de ${last}`, `${n} of ${last}`), page: tr(`Página ${n}`, `Page ${n}`), 'page-of': tr(`Página ${n} de ${last}`, `Page ${n} of ${last}`), folio: String(n).padStart(digits, '0') })[o.style];
  const [vertical, horizontal] = o.place.split('-');
  for (let i = o.from - 1; i < total; i++) {
    if (signal?.aborted) return fail('CANCELLED', tr('Operación cancelada.', 'Operation cancelled.'));
    if (i % 100 === 99) await new Promise((r) => setTimeout(r));
    const page = doc.getPage(i);
    const { width, height, turn, at } = seenPage(page);
    const text = write(o.start + i - o.from + 1);
    const wide = font.widthOfTextAtSize(text, o.size);
    const edge = Math.min(36, width * 0.06);
    const u = horizontal === 'left' ? edge : horizontal === 'right' ? width - edge - wide : (width - wide) / 2;
    const v = vertical === 'top' ? height - 24 - o.size * 0.72 : 24;
    page.drawText(text, { ...at(u, v), size: o.size, font, rotate: degrees(turn), color: INKS.black });
  }
  return ok({ file: output(file, tr('numerado', 'numbered'), await doc.save({ updateFieldAppearances: false })), pages: total - o.from + 1 }, signedNote(signed, tr));
}
