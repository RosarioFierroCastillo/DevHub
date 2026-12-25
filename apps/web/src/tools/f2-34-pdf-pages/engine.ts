import { degrees, PDFDocument, StandardFonts } from 'pdf-lib';
import { fail, ok, type ToolResult } from '@/core/contracts';
import { ES, type InputFile, type OutputFile, type Tr } from '@/core/schema/schemaTool';
import { copyPages, loadPdf, PDF_MIME, pdfWarnings } from '@/tools/f2-18-pdf-tools/engine';

export const MAX_PAGES = 1000;

export interface PagePlan {
  /** Position of its file in the list, or null for a blank page */
  source: number | null;
  /** Position inside that file */
  index: number;
  /** Quarter turns to the right added to the ones the page already had */
  turns: number;
  /** As it is seen before those turns, in points */
  width: number;
  height: number;
}

/** Moves the chosen elements together to a place counted on the original list */
export function moveTogether<T>(list: readonly T[], chosen: (item: T) => boolean, to: number): T[] {
  const stay = (from: readonly T[]) => from.filter((x) => !chosen(x));
  return [...stay(list.slice(0, to)), ...list.filter(chosen), ...stay(list.slice(to))];
}

/** One step back or forward. A scattered choice comes together at its first element */
export function nudge<T>(list: readonly T[], chosen: (item: T) => boolean, step: -1 | 1): T[] {
  const marks = list.map(chosen);
  const first = marks.indexOf(true);
  const last = marks.lastIndexOf(true);
  if (first === -1) return [...list];
  return moveTogether(list, chosen, step === -1 ? Math.max(0, first - 1) : Math.min(list.length, last + 2));
}

export async function buildPdf(files: InputFile[], plan: PagePlan[], tr: Tr = ES): Promise<ToolResult<OutputFile>> {
  if (!plan.length) return fail('EMPTY', tr('Deja al menos una página.', 'Keep at least one page.'));
  const out = await PDFDocument.create();
  const warnings: string[] = [];
  const pages = new Array<Awaited<ReturnType<typeof copyPages>>[number]>(plan.length);
  for (const [source, file] of files.entries()) {
    const used = plan.flatMap((p, at) => (p.source === source ? [{ at, index: p.index }] : []));
    if (!used.length) continue;
    const src = await loadPdf(file, tr);
    if (!src.ok) return src;
    warnings.push(...pdfWarnings(src.data, file.name, tr));
    const made = await copyPages(out, src.data.doc, used.map((u) => u.index));
    used.forEach((u, i) => (pages[u.at] = made[i]!));
  }
  try {
    plan.forEach((p, i) => {
      const page = pages[i];
      if (page) {
        out.addPage(page);
        page.setRotation(degrees((((page.getRotation().angle + p.turns * 90) % 360) + 360) % 360));
      } else out.addPage(p.turns % 2 ? [p.height, p.width] : [p.width, p.height]);
    });
    const base = (files[0]?.name ?? 'documento').replace(/\.pdf$/i, '').slice(0, 100);
    return ok({ name: `${base}-organizado.pdf`, bytes: await out.save(), mime: PDF_MIME }, warnings);
  } catch {
    return fail('SAVE', tr('No se pudo crear el PDF.', 'The PDF could not be created.'));
  }
}

/** Pages out of order and one of them on its side, so there is something to fix */
export async function samplePages(tr: Tr = ES): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const body = await doc.embedFont(StandardFonts.Helvetica);
  for (const n of [1, 3, 2, 4, 5]) {
    const page = doc.addPage([612, 792]);
    page.drawText(tr(`Capítulo ${n}`, `Chapter ${n}`), { x: 70, y: 660, size: 60, font });
    for (let i = 0; i < 14; i++) page.drawText(tr('Texto ficticio para probar cómo se acomodan las páginas.', 'Made-up text to try how the pages are arranged.'), { x: 70, y: 590 - i * 34, size: 17, font: body });
    if (n === 4) page.setRotation(degrees(90));
  }
  return doc.save();
}
