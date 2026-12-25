import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { ES, type Tr } from '@/core/schema/schemaTool';
import type { ImageItem, PageView } from '@/tools/f2-28-pdf-editor/engine';

/** The same signature on the other pages, at the same distance from the nearest edges */
export function spread(item: ImageItem, pages: readonly PageView[]): ImageItem[] {
  const own = pages[item.page]!;
  const along = (at: number, own: number, made: number, from: number, to: number) => Math.max(0, Math.min(to - made, at + own / 2 > from / 2 ? to - (from - at - own) - made : at));
  return pages.flatMap((view, page) => {
    if (page === item.page) return [];
    const shrink = Math.min(1, view.width / item.w, view.height / item.h);
    const [w, h] = [item.w * shrink, item.h * shrink];
    return [{ ...item, page, w, h, x: along(item.x, item.w, w, own.width, view.width), y: along(item.y, item.h, h, own.height, view.height) }];
  });
}

export async function sampleContract(tr: Tr = ES): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(tr('Contrato de ejemplo', 'Sample contract'));
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  const strong = await doc.embedFont(StandardFonts.TimesRomanBold);
  const line = tr('Texto ficticio que ocupa el lugar de una cláusula, solo para probar la herramienta.', 'Made-up text in the place of a clause, only to try the tool.');
  for (let n = 1; n <= 2; n++) {
    const page = doc.addPage([612, 792]);
    page.drawText(n === 1 ? tr('Contrato de prestación de servicios', 'Services agreement') : tr('Cláusulas finales', 'Final clauses'), { x: 60, y: 710, size: 22, font: strong });
    for (let i = 0; i < (n === 1 ? 7 : 4); i++) {
      page.drawText(tr(`Cláusula ${(n - 1) * 7 + i + 1}`, `Clause ${(n - 1) * 7 + i + 1}`), { x: 60, y: 660 - i * 78, size: 12, font: strong });
      for (let k = 0; k < 2; k++) page.drawText(line, { x: 60, y: 642 - i * 78 - k * 17, size: 12, font });
    }
    if (n === 2)
      [tr('Firma del cliente', 'Client signature'), tr('Lugar y fecha', 'Place and date')].forEach((t, i) => {
        page.drawLine({ start: { x: 60 + i * 260, y: 230 }, end: { x: 270 + i * 260, y: 230 }, thickness: 0.8, color: rgb(0.3, 0.3, 0.35) });
        page.drawText(t, { x: 60 + i * 260, y: 212, size: 11, font });
      });
  }
  return doc.save();
}
