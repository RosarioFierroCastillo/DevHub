import { PDFDocument } from 'pdf-lib';
import type { Tr } from '@/core/schema/schemaTool';
import { countAs, DocxReader, type DocxSection } from './docxReader';
import { FontBank, type FontLoader } from './fonts';
import { drawStack, flow, layoutBlocks, settleFloating, stackHeight, type Env, type Frame, type Section } from './layout';
import { textsOf, type Block } from './model';
import { OfficePackage } from './package';
import { PictureStore, Sheet, type ImageConverter } from './sheet';

export interface Services {
  fonts: FontLoader;
  convertImage?: ImageConverter;
  /** Lets the page breathe and stops when the person cancels */
  tick: () => Promise<void>;
  stopped: () => boolean;
}
export class Cancelled extends Error {}

export interface PdfResult {
  bytes: Uint8Array;
  pages: number;
  warnings: string[];
}

export class PdfBuilder {
  readonly sheets: Sheet[] = [];
  private constructor(readonly pdf: PDFDocument, readonly bank: FontBank, readonly pictures: PictureStore, readonly services: Services) {}
  static async create(services: Services, title: string): Promise<PdfBuilder> {
    const pdf = await PDFDocument.create();
    if (title) pdf.setTitle(title);
    pdf.setProducer('Toolix');
    pdf.setCreator('Toolix');
    return new PdfBuilder(pdf, await FontBank.create(pdf, services.fonts), new PictureStore(pdf, services.convertImage), services);
  }
  addSheet(width: number, height: number): Sheet {
    if (this.services.stopped()) throw new Cancelled();
    if (this.sheets.length >= 3000) throw new Error('PAGES');
    const s = new Sheet(this.pdf.addPage([width, height]), this.bank);
    this.sheets.push(s);
    return s;
  }
  async finish(tr: Tr, warnings: string[]): Promise<PdfResult> {
    this.sheets.forEach((s) => s.flush());
    this.bank.finish();
    if (this.bank.missing.size) {
      const list = [...this.bank.missing].slice(0, 8).join(' ');
      warnings.push(tr(`Algunos caracteres no se pueden escribir con las letras disponibles y salieron como "?": ${list}`, `Some characters cannot be written with the available fonts and appear as "?": ${list}`));
    }
    if (this.pictures.failed) warnings.push(tr(`${this.pictures.failed} imagen(es) usan un formato que el navegador no puede leer (EMF, WMF o TIFF) y no aparecen.`, `${this.pictures.failed} picture(s) use a format the browser cannot read (EMF, WMF or TIFF) and are missing.`));
    return { bytes: await this.pdf.save(), pages: this.sheets.length, warnings };
  }
}

const stopper = (s: Services) => () => {
  if (s.stopped()) throw new Cancelled();
};

export async function docxToPdf(bytes: Uint8Array, name: string, services: Services, tr: Tr): Promise<PdfResult> {
  const pkg = OfficePackage.open(bytes, name);
  const builder = await PdfBuilder.create(services, '');
  const doc = await new DocxReader(pkg, builder.pictures, services.tick).read();
  if (doc.title) builder.pdf.setTitle(doc.title);
  const extras = doc.sections.flatMap((s) => [...Object.values(s.header), ...Object.values(s.footer)]);
  await builder.bank.prepare(textsOf([...doc.sections.flatMap((s) => s.blocks), ...extras.flat()]));
  const env: Env = { bank: builder.bank, frame: doc.sections[0]!.frame, defaultTab: doc.defaultTab };
  const pages: Array<{ sheet: Sheet; section: DocxSection; header?: Block[]; footer?: Block[]; number: string }> = [];
  settleFloating(doc.sections, env, stopper(services));
  let count = 0;
  let current = -1;
  flow(doc.sections, env, (index) => {
    const section = doc.sections[index]!;
    const first = index !== current;
    if (first && section.pageStart !== undefined) count = section.pageStart - 1;
    current = index;
    count++;
    const kind = first && section.titlePage ? 'first' : doc.evenHeaders && count % 2 === 0 ? 'even' : 'default';
    const { frame } = section;
    const sheet = builder.addSheet(frame.pageWidth, frame.pageHeight);
    const page = { sheet, section, header: section.header[kind], footer: section.footer[kind], number: countAs(count, section.pageFormat) };
    pages.push(page);
    const tall = (b?: Block[]) => (b ? stackHeight(layoutBlocks(b, frame.pageWidth - frame.left - frame.right, { ...env, frame, page: count, pages: count })) : 0);
    // A header taller than its margin pushes the text down
    return { sheet, top: Math.max(frame.top, page.header ? section.headerAt + tall(page.header) : 0), bottom: frame.pageHeight - Math.max(frame.bottom, page.footer ? section.footerAt + tall(page.footer) : 0) };
  }, stopper(services));
  for (const p of pages) {
    const { frame } = p.section;
    const width = frame.pageWidth - frame.left - frame.right;
    const inner: Env = { ...env, frame, page: p.number, pages: pages.length };
    if (p.header) drawStack(p.sheet, layoutBlocks(p.header, width, inner), frame.left, p.section.headerAt);
    if (p.footer) {
      const list = layoutBlocks(p.footer, width, inner);
      drawStack(p.sheet, list, frame.left, frame.pageHeight - p.section.footerAt - stackHeight(list));
    }
  }
  const warnings: string[] = [];
  if (doc.skipped.has('chart')) warnings.push(tr('Los gráficos y diagramas SmartArt no se convierten. Guárdalos como imagen en Word si los necesitas.', 'Charts and SmartArt are not converted. Save them as pictures in Word if you need them.'));
  if (doc.skipped.has('note')) warnings.push(tr('Las notas al pie salen juntas al final del documento.', 'Footnotes appear together at the end of the document.'));
  if (doc.skipped.has('equation')) warnings.push(tr('Las ecuaciones salen como texto simple.', 'Equations appear as plain text.'));
  if (doc.skipped.has('comment')) warnings.push(tr('Los comentarios de Word no se incluyen.', 'Word comments are not included.'));
  if (doc.skipped.has('object')) warnings.push(tr('Los objetos insertados de otros programas no se incluyen.', 'Objects embedded from other programs are not included.'));
  return builder.finish(tr, warnings);
}

const LETTER: Frame = { pageWidth: 612, pageHeight: 792, top: 72, bottom: 72, left: 72, right: 72 };
export const PAPERS = { letter: [612, 792], a4: [595.28, 841.89], legal: [612, 1008] } as const;
export type Paper = keyof typeof PAPERS;

/** Lays out simple content (text, Markdown, HTML) with page numbers when it needs more than one page */
export async function blocksToPdf(make: (b: PdfBuilder) => Promise<Block[]> | Block[], paper: Paper, title: string, services: Services, tr: Tr, warnings: string[] = []): Promise<PdfResult> {
  const builder = await PdfBuilder.create(services, title);
  const blocks = await make(builder);
  if (blocks[0]?.kind === 'paragraph') blocks[0].before = 0;
  await builder.bank.prepare(textsOf(blocks));
  const frame: Frame = { ...LETTER, pageWidth: PAPERS[paper][0], pageHeight: PAPERS[paper][1] };
  const section: Section = { frame, columns: 1, gap: 0, joined: false, blocks };
  flow([section], { bank: builder.bank, frame, defaultTab: 36 }, () => ({ sheet: builder.addSheet(frame.pageWidth, frame.pageHeight), top: frame.top, bottom: frame.pageHeight - frame.bottom }), stopper(services));
  if (builder.sheets.length > 1) {
    const style = { font: 'Arial', size: 9, color: '666666' };
    builder.sheets.forEach((s, i) => {
      const m = s.measure(`${i + 1} / ${builder.sheets.length}`, style);
      s.text(m.chunks, (frame.pageWidth - m.width) / 2, frame.pageHeight - 36, style, 9);
    });
  }
  return builder.finish(tr, warnings);
}
