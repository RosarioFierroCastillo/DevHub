import Papa from 'papaparse';
import { fail, ok, type SupportedLocale, type ToolResult } from '@/core/contracts';
import { htmlToBlocks, textToBlocks } from '@/core/office/htmlBlocks';
import { measureText } from '@/core/office/sheet';
import { explain, OfficeError } from '@/core/office/package';
import { blocksToPdf, Cancelled, docxToPdf, PAPERS, PdfBuilder, type Paper, type PdfResult, type Services } from '@/core/office/toPdf';
import { drawGrids, numberPages, tableGrid, xlsxToPdf, type SheetOptions } from '@/core/office/xlsxPdf';
import type { InputFile, OutputFile, Tr } from '@/core/schema/schemaTool';

const MAX_FILES = 20;
export interface Converted {
  files: OutputFile[];
  pages: number;
}

function problem(e: unknown, name: string, tr: Tr): ToolResult<never> {
  const known = explain(e, tr);
  if (e instanceof Cancelled) return fail('CANCELLED', tr('Operación cancelada.', 'Operation cancelled.'));
  if (e instanceof Error && e.message === 'PAGES') return fail('PAGES', tr('El resultado pasa de 3,000 páginas. Divide el archivo.', 'The result has more than 3,000 pages. Split the file.'));
  return fail('FILE', `${name ? `${name}: ` : ''}${known ?? tr('el archivo está dañado o usa algo que no se puede convertir.', 'the file is damaged or uses something that cannot be converted.')}`);
}

async function convertAll(files: InputFile[], tr: Tr, one: (f: InputFile) => Promise<PdfResult>): Promise<ToolResult<Converted>> {
  if (!files.length) return fail('COUNT', tr('Agrega al menos un archivo.', 'Add at least one file.'));
  if (files.length > MAX_FILES) return fail('COUNT', tr(`Puedes convertir hasta ${MAX_FILES} archivos a la vez.`, `You can convert up to ${MAX_FILES} files at once.`));
  const out: Converted = { files: [], pages: 0 };
  const warnings: string[] = [];
  const used = new Set<string>();
  for (const f of files) {
    try {
      const r = await one(f);
      const base = f.name.replace(/\.[^.]+$/, '') || 'documento';
      let name = `${base}.pdf`;
      for (let i = 2; used.has(name.toLowerCase()); i++) name = `${base}-${i}.pdf`;
      used.add(name.toLowerCase());
      out.files.push({ name, bytes: r.bytes, mime: 'application/pdf' });
      out.pages += r.pages;
      warnings.push(...r.warnings.map((w) => (files.length > 1 ? `${f.name}: ${w}` : w)));
    } catch (e) {
      return problem(e, f.name, tr);
    }
  }
  return ok(out, warnings);
}

export const wordToPdf = (files: InputFile[], s: Services, tr: Tr): Promise<ToolResult<Converted>> => convertAll(files, tr, (f) => docxToPdf(f.bytes, f.name, s, tr));

export const slidesToPdf = async (files: InputFile[], s: Services, tr: Tr): Promise<ToolResult<Converted>> => {
  const { pptxToPdf } = await import('@/core/office/pptxPdf');
  return convertAll(files, tr, (f) => pptxToPdf(f.bytes, f.name, s, tr));
};

/** Files saved by older Windows programs are not UTF-8 */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

async function csvToPdf(f: InputFile, o: SheetOptions, s: Services, tr: Tr): Promise<PdfResult> {
  const rows = (Papa.parse<string[]>(decodeText(f.bytes), { skipEmptyLines: true }).data).filter((r) => r.some((c) => c.trim()));
  if (!rows.length) throw new OfficeError('El archivo está vacío.', 'The file is empty.');
  if (rows.length > 100_000) throw new OfficeError('Tiene más de 100,000 renglones.', 'It has more than 100,000 rows.');
  const b = await PdfBuilder.create(s, f.name.replace(/\.[^.]+$/, ''));
  await b.bank.prepare(rows.flat());
  const measure = (text: string, bold: boolean) => measureText(b.bank, text, { font: 'Arial', size: 9, color: '000000', bold }).width;
  const { tiny } = await drawGrids(b, [tableGrid(f.name, rows, measure)], o);
  numberPages(b);
  return b.finish(tr, tiny ? [tr('Hay muchas columnas y la letra sale pequeña. Desactiva "Ajustar al ancho" para repartirlas en varias páginas.', 'There are many columns and the text is small. Turn off "Fit to width" to spread them over several pages.')] : []);
}

export const sheetsToPdf = (files: InputFile[], o: SheetOptions, locale: SupportedLocale, s: Services, tr: Tr): Promise<ToolResult<Converted>> =>
  convertAll(files, tr, (f) => (/\.(?:csv|tsv|txt)$/i.test(f.name) ? csvToPdf(f, o, s, tr) : xlsxToPdf(f.bytes, f.name, o, locale, s, tr)));

export type SourceFormat = 'auto' | 'text' | 'markdown' | 'html';
export function guessFormat(text: string): Exclude<SourceFormat, 'auto'> {
  const start = text.trimStart();
  if (/^(?:<!doctype html|<html|<body|<(?:h[1-6]|p|div|table|ul|ol|section|article|main)[\s>])/i.test(start)) return 'html';
  const marks = [/^#{1,6} \S/m, /^(?:[-*+]|\d+\.) \S.*\n(?:[-*+]|\d+\.) \S/m, /\*\*\S[^*\n]*\*\*/, /^```/m, /^\|.*\|\s*\n\|[\s:|-]+\|/m, /\[[^\]\n]+\]\([^)\s]+\)/, /^> \S/m];
  return marks.some((m) => m.test(text)) ? 'markdown' : 'text';
}

export async function textToPdf(source: string, o: { format: SourceFormat; paper: Paper; mono: boolean; title: string }, s: Services, tr: Tr): Promise<ToolResult<Converted & { format: SourceFormat }>> {
  if (!source.trim()) return fail('EMPTY', tr('Escribe algo o abre un archivo de texto.', 'Write something or open a text file.'));
  if (source.length > 5_000_000) return fail('SIZE', tr('El texto pasa de 5 millones de letras.', 'The text has more than 5 million letters.'));
  const format = o.format === 'auto' ? guessFormat(source) : o.format;
  const warnings: string[] = [];
  try {
    const html = format === 'markdown' ? (new (await import('marked')).Marked({ gfm: true, async: false }).parse(source) as string) : source;
    let title = o.title.trim();
    const r = await blocksToPdf(async (b) => {
      if (format === 'text') return textToBlocks(source, o.mono);
      const made = await htmlToBlocks(html, PAPERS[o.paper][0] - 144, b.pictures, tr);
      warnings.push(...made.warnings);
      if (!title && made.title) b.pdf.setTitle((title = made.title));
      if (!made.blocks.length) throw new OfficeError('No hay contenido visible que convertir.', 'There is no visible content to convert.');
      return made.blocks;
    }, o.paper, title, s, tr, warnings);
    const name = (title || tr('documento', 'document')).replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'documento';
    return ok({ files: [{ name: `${name}.pdf`, bytes: r.bytes, mime: 'application/pdf' }], pages: r.pages, format }, r.warnings);
  } catch (e) {
    return problem(e, '', tr);
  }
}
