// @vitest-environment node
import { unzipSync, strFromU8 } from 'fflate';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { docxToPdf } from '@/core/office/toPdf';
import { sampleReport } from '@/tools/f2-31-pdf-to-office/engine';
import { detectStyle, readCell } from './cellValue';
import { readPage, type PageContent } from './content';
import { layoutDocument } from './document';
import { blockTexts, type PageBlock, type TableBlock } from './layout';
import { writeXlsx } from './toExcel';
import { writePptx } from './toSlides';
import { toHtml, toMarkdown, toPlainText } from './toText';
import { writeDocx, type Cutter } from './toWord';

const tick = async () => undefined;
async function read(bytes: Uint8Array): Promise<PageContent[]> {
  const doc = await getDocument({ data: bytes.slice(), verbosity: 0, useWasm: false, fontExtraProperties: true }).promise;
  const pages: PageContent[] = [];
  for (let i = 1; i <= doc.numPages; i++) pages.push(await readPage(await doc.getPage(i), OPS as unknown as Parameters<typeof readPage>[1]));
  return pages;
}
const layout = async (bytes: Uint8Array, cells = false) => layoutDocument(await read(bytes), { headers: true, cells, tick });
const texts = (t: TableBlock) => t.rows.map((r) => r.cells.map((c) => blockTexts(c.blocks).map((b) => b.spans.map((s) => s.text).join('')).join(' ')));
const tables = (blocks: PageBlock[]): TableBlock[] => blocks.flatMap((b) => (b.kind !== 'table' ? [] : b.layout ? b.rows.flatMap((r) => r.cells.flatMap((c) => tables(c.blocks))) : [b]));
const noPictures: Cutter = async (_, boxes) => boxes.map(() => ({ bytes: new Uint8Array([137, 80, 78, 71]), mime: 'image/png' }));
const part = (bytes: Uint8Array, name: string) => strFromU8(unzipSync(bytes)[name]!);

type Draw = (write: (text: string, x: number, y: number, size?: number, bold?: boolean) => void, line: (x0: number, x1: number, y: number) => void, fill: (x: number, y: number, w: number, h: number) => void) => void;
async function pdf(...pages: Draw[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const [font, bold] = [await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold)];
  for (const draw of pages) {
    const page = doc.addPage([612, 792]);
    draw(
      (text, x, y, size = 10, b = false) => page.drawText(text, { x, y: 792 - y, size, font: b ? bold : font }),
      (x0, x1, y) => page.drawLine({ start: { x: x0, y: 792 - y }, end: { x: x1, y: 792 - y }, thickness: 0.7, color: rgb(0.8, 0.8, 0.8) }),
      (x, y, w, h) => page.drawRectangle({ x, y: 792 - y - h, width: w, height: h, color: rgb(0.85, 0.9, 1) })
    );
  }
  return doc.save();
}
/** Rows without vertical lines, one of them with a text of three lines centred beside the others */
const invoice = () => pdf((write, line, fill) => {
  write('Factura', 50, 60, 22, true);
  fill(50, 100, 500, 22);
  ['Código', 'Descripción', 'Cantidad', 'Importe'].forEach((t, i) => write(t, [55, 130, 340, 480][i]!, 115, 10, true));
  write('A-001', 55, 137);
  write('Cemento gris', 130, 137);
  write('12', 370, 137);
  write('$2,274.00', 495, 137);
  line(50, 550, 144);
  ['Varilla corrugada con doblez', 'especial para castillos de', 'refuerzo'].forEach((t, i) => write(t, 130, 157 + i * 12));
  write('A-014', 55, 169);
  write('85', 370, 169);
  write('$14,025.00', 490, 169);
  line(50, 550, 188);
  write('00120', 55, 203);
  write('Pintura', 130, 203);
  write('4', 375, 203);
  write('$999.60', 503, 203);
  line(50, 550, 210);
  [['Subtotal', '$17,298.60'], ['IVA', '$2,767.78'], ['Total', '$20,066.38']].forEach(([a, b], i) => {
    write(a!, 400, 232 + i * 14);
    write(b!, 490, 232 + i * 14);
  });
});

describe('Values for a spreadsheet', () => {
  const style = { decimal: '.', dates: 'dmy' } as const;
  it.each([
    ['1,234.50', 1234.5, '#,##0.00'],
    ['$2,274.00', 2274, '"$"#,##0.00'],
    ['(1,500.50)', -1500.5, '#,##0.00_);(#,##0.00)'],
    ['-20', -20, 'General'],
    ['15.3%', 0.153, '0.0%'],
    ['25/12/2026', 46381, 'dd/mm/yyyy'],
  ])('reads %s as a number', (text, value, format) => expect(readCell(text, style)).toEqual({ kind: 'number', value, format }));
  it.each(['00120', '8112345678', '31/02/2026', '1,23,4', 'A-001', '12 34', '1234567890123456.7'])('leaves %s as text', (text) => expect(readCell(text, style)).toEqual({ kind: 'text', text }));
  it('finds out how the document writes decimals and dates', () => {
    expect(detectStyle(['1.234,50', '13/01/2026'])).toEqual({ decimal: ',', dates: 'dmy' });
    expect(detectStyle(['1,234.50', '01/13/2026'])).toEqual({ decimal: '.', dates: 'mdy' });
    // A date that can be read in two ways is not turned into a number
    expect(readCell('01/02/2026', detectStyle(['01/02/2026']))).toEqual({ kind: 'text', text: '01/02/2026' });
    expect(readCell('1.234,50', { decimal: ',', dates: null })).toMatchObject({ value: 1234.5 });
  });
});

describe('Reading a PDF', () => {
  it('recognizes a title, a paragraph, a list and a table with lines', async () => {
    const doc = await layout(await sampleReport());
    const blocks = doc.pages[0]!.blocks;
    expect(blocks.map((b) => b.kind)).toEqual(['text', 'text', 'text', 'text', 'table']);
    expect(blockTexts(blocks)[1]!.lines).toBe(3);
    expect(blockTexts(blocks)[2]!.bullet).toBe('•');
    expect(texts(tables(blocks)[0]!)[2]).toEqual(['Varilla 3/8', '85', '$14,025.50']);
  });

  it('reads rows separated only by lines and strips, with cells of several lines', async () => {
    for (const cells of [false, true]) {
      const [main, totals, ...others] = tables((await layout(await invoice(), cells)).pages[0]!.blocks);
      expect(texts(main!)).toEqual([
        ['Código', 'Descripción', 'Cantidad', 'Importe'],
        ['A-001', 'Cemento gris', '12', '$2,274.00'],
        ['A-014', 'Varilla corrugada con doblez especial para castillos de refuerzo', '85', '$14,025.00'],
        ['00120', 'Pintura', '4', '$999.60'],
      ]);
      expect(main!.rows[0]!.cells.every((c) => c.fill)).toBe(true);
      expect(main!.rows[2]!.cells[0]!.borders.bottom).toBeDefined();
      expect(texts(totals!)).toEqual([['Subtotal', '$17,298.60'], ['IVA', '$2,767.78'], ['Total', '$20,066.38']]);
      expect(totals!.left).toBeGreaterThan(300);
      expect(others).toEqual([]);
    }
  });

  it('reads two columns one after the other and joins the paragraph they cut', async () => {
    const line = (n: number) => `renglón ${n} con varias palabras de relleno aquí`;
    const doc = await layout(await pdf((write) => {
      for (let i = 0; i < 12; i++) {
        write(line(i), 50, 80 + i * 13);
        write(line(i + 12), 320, 80 + i * 13);
      }
    }));
    expect(doc.pages[0]!.blocks[0]!.kind).toBe('columns');
    const text = toPlainText(doc, () => '');
    const order = [...text.matchAll(/renglón (\d+)/g)].map((m) => +m[1]!);
    expect(order).toEqual(Array.from({ length: 24 }, (_, i) => i));
    expect(text.trim().split('\n')).toHaveLength(1);
  });

  it('separates what repeats on every page', async () => {
    const page = (n: number): Draw => (write) => {
      write('Constructora Ejemplo', 50, 30, 8);
      write(`Contenido propio de la hoja ${['uno', 'dos', 'tres'][n - 1]}`, 50, 120);
      write(`Página ${n} de 3`, 280, 770, 8);
    };
    const text = toPlainText(await layout(await pdf(page(1), page(2), page(3))), () => '');
    expect(text).toContain('hoja dos');
    expect(text).not.toMatch(/Constructora|Página/);
  });

  it('says when a page has no text', async () => {
    const doc = await layout(await pdf((_, __, fill) => fill(50, 50, 300, 300)));
    expect(doc.pages[0]!.scanned).toBe(true);
  });
});

describe('Writing what was read', () => {
  it('makes Markdown and a web page without letting the text act as code', async () => {
    const doc = await layout(await invoice());
    expect(toMarkdown(doc, () => '')).toContain('| A-001 | Cemento gris | 12 | $2,274.00 |');
    const risky = await layout(await pdf((write) => write('<script>alert(1)</script> *hola*', 50, 100)));
    expect(toHtml(risky, '"><img>', 'es')).not.toMatch(/<script|<img/);
    expect(toMarkdown(risky, () => '')).toContain('\\*hola\\*');
  });

  it('makes a Word document that converts back into the same text', async () => {
    const source = await sampleReport();
    const docx = await writeDocx(await layout(source), noPictures, { pageBreaks: true, title: 'Reporte' }, tick);
    expect(part(docx, 'word/document.xml')).toContain('<w:tbl>');
    const back = await docxToPdf(docx, 'reporte.docx', { fonts: async () => null, tick, stopped: () => false }, (es) => es);
    expect(back.pages).toBe(1);
    const words = async (b: Uint8Array) => toPlainText(await layout(b), () => '').replace(/\s+/g, ' ');
    expect(await words(back.bytes)).toBe(await words(source));
  });

  it('makes a workbook with real numbers and keeps the codes', async () => {
    const o = { oneSheet: false, tablesOnly: true, numbers: true, pageName: 'Página', dataName: 'Datos' };
    const x = await writeXlsx((await layout(await invoice(), true)).pages, [0], noPictures, o, tick);
    expect(x.tables).toBe(2);
    const sheet = part(x.bytes, 'xl/worksheets/sheet1.xml');
    expect(sheet).toMatch(/<v>14025<\/v>/);
    expect(sheet).toContain('00120');
    // The totals stay under the amounts
    expect(sheet).toMatch(/<c r="D7"[^>]*><v>20066.38<\/v>/);
    const same = await writeXlsx((await layout(await invoice(), true)).pages, [0], noPictures, { ...o, numbers: false }, tick);
    expect(same.numbers).toBe(0);
  });

  it('makes one slide per page with editable text', async () => {
    const pages = (await layout(await pdf((w) => w('Primera diapositiva', 50, 100, 30), (w) => w('Segunda & última', 50, 100, 30)))).pages;
    const pptx = await writePptx(pages, async () => null, 'Plan', tick);
    expect(part(pptx, 'ppt/slides/slide1.xml')).toContain('Primera diapositiva');
    expect(part(pptx, 'ppt/slides/slide2.xml')).toContain('Segunda &amp; última');
  });
});
