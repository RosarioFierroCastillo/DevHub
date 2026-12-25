// @vitest-environment node
import { strToU8 } from 'fflate';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { fileFrom } from '@/core/schema/schemaTool';
import { decodeText, guessFormat, sheetsToPdf, slidesToPdf, textToPdf, wordToPdf, type Converted } from '@/tools/f2-32-office-to-pdf/engine';
import { sampleDocx, samplePptx, SAMPLE_MARKDOWN } from '@/tools/f2-32-office-to-pdf/samples';
import { writeXlsx } from '@/core/tabular/xlsxWriter';
import type { ToolResult } from '@/core/contracts';
import { formatNumber } from './numberFormat';
import { PackageWriter } from './package';
import type { Services } from './toPdf';

const tr = (es: string) => es;
const services = (o: Partial<Services> = {}): Services => ({ fonts: async () => null, tick: async () => undefined, stopped: () => false, ...o });
async function seen(r: ToolResult<Converted>) {
  if (!r.ok) throw new Error(r.message);
  const doc = await getDocument({ data: r.data.files[0]!.bytes.slice(), verbosity: 0, useWasm: false }).promise;
  const pages = await Promise.all(Array.from({ length: doc.numPages }, async (_, i) => {
    const page = await doc.getPage(i + 1);
    const v = page.getViewport({ scale: 1 });
    const items = (await page.getTextContent()).items.flatMap((t) => ('str' in t && t.str.trim() ? [{ text: t.str, x: t.transform[4] as number, y: v.height - (t.transform[5] as number) }] : []));
    return { width: v.width, height: v.height, items, text: items.map((t) => t.text).join(' ').replace(/\s+/g, ' ') };
  }));
  return { pages, warnings: r.warnings ?? [] };
}
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
/** A document made only of the given body */
function docx(body: string, extra?: (w: PackageWriter, main: string) => void): Uint8Array {
  const w = new PackageWriter();
  const main = 'word/document.xml';
  w.relate('', 'officeDocument', main);
  extra?.(w, main);
  w.part(main, `${DOCX}.document.main+xml`, `<w:document xmlns:w="${W}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return w.build();
}
const p = (text: string, props = '') => `<w:p><w:pPr>${props}</w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
const word = async (bytes: Uint8Array, o?: Partial<Services>) => seen(await wordToPdf([fileFrom('a.docx', bytes)], services(o), tr));

describe('Word to PDF', () => {
  it('writes the text and the table of a document', async () => {
    const { pages, warnings } = await word(sampleDocx());
    expect(pages).toHaveLength(1);
    for (const t of ['Propuesta de trabajo', 'Instalación', '$2,300.00']) expect(pages[0]!.text).toContain(t);
    expect(warnings).toEqual([]);
  });

  it('starts a page where the document says and repeats the heading of a long table', async () => {
    const cell = (t: string) => `<w:tc><w:tcPr><w:tcW w:w="4000" w:type="dxa"/></w:tcPr>${p(t)}</w:tc>`;
    const rows = Array.from({ length: 160 }, (_, i) => `<w:tr>${cell(`Fila ${i + 1}`)}</w:tr>`).join('');
    const { pages } = await word(docx(`${p('Portada')}${p('Capítulo', '<w:pageBreakBefore/>')}<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="4000"/></w:tblGrid><w:tr><w:trPr><w:tblHeader/></w:trPr>${cell('Encabezado')}</w:tr>${rows}</w:tbl>`));
    expect(pages[0]!.text).toBe('Portada');
    expect(pages.length).toBeGreaterThan(3);
    for (const page of pages.slice(2)) expect(page.items[0]!.text).toBe('Encabezado');
    expect([...pages.map((x) => x.text).join(' ').matchAll(/Fila (\d+)/g)].map((m) => +m[1]!)).toEqual(Array.from({ length: 160 }, (_, i) => i + 1));
  });

  it('writes around a box, even when it belongs to a later paragraph', async () => {
    const long = 'palabras de relleno que ocupan varios renglones '.repeat(16);
    // Two inches wide, on the left margin and three inches from the top of the page
    const box = `<w:r><w:drawing><wp:anchor behindDoc="0"><wp:positionH relativeFrom="margin"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>1371600</wp:posOffset></wp:positionV><wp:extent cx="1828800" cy="457200"/><wp:wrapSquare wrapText="bothSides"/><a:graphic><a:graphicData><wps:wsp><wps:spPr/><wps:txbx><w:txbxContent>${p('Aviso')}</w:txbxContent></wps:txbx></wps:wsp></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
    const { pages } = await word(docx(`${p(long)}<w:p>${box}<w:r><w:t>Final</w:t></w:r></w:p>`));
    const lefts = pages[0]!.items.filter((i) => !/Aviso/.test(i.text)).map((i) => ({ x: i.x, y: i.y }));
    const beside = lefts.filter((i) => i.y > 118 && i.y < 142);
    expect(beside.length).toBeGreaterThan(0);
    expect(Math.min(...beside.map((i) => i.x))).toBeGreaterThan(72 + 144);
    expect(Math.min(...lefts.filter((i) => i.y > 165).map((i) => i.x))).toBeCloseTo(72, 0);
  });

  it('explains files it cannot convert', async () => {
    const message = async (name: string, bytes: Uint8Array) => {
      const r = await wordToPdf([fileFrom(name, bytes)], services(), tr);
      return r.ok ? 'ok' : r.message;
    };
    expect(await message('viejo.doc', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))).toContain('viejo.doc');
    expect(await message('roto.docx', strToU8('hola'))).toContain('roto.docx');
    expect(await message('hoja.docx', writeXlsx([{ name: 'A', headers: ['x'], rows: [] }]))).toContain('hoja.docx');
    expect((await wordToPdf([], services(), tr)).ok).toBe(false);
  });

  it('stops when the person cancels', async () => {
    const r = await wordToPdf([fileFrom('a.docx', sampleDocx())], services({ stopped: () => true }), tr);
    expect(r).toMatchObject({ ok: false, code: 'CANCELLED' });
  });

  it('gives each file its own name', async () => {
    const r = await wordToPdf([fileFrom('a.docx', sampleDocx()), fileFrom('A.docx', sampleDocx())], services(), tr);
    expect(r.ok && r.data.files.map((f) => f.name)).toEqual(['a.pdf', 'A-2.pdf']);
  });
});

describe('PowerPoint to PDF', () => {
  it('makes one page of the size of the slide', async () => {
    const { pages } = await seen(await slidesToPdf([fileFrom('a.pptx', samplePptx())], services(), tr));
    expect(pages).toHaveLength(1);
    expect([pages[0]!.width, pages[0]!.height]).toEqual([960, 540]);
    expect(pages[0]!.text).toContain('Ejemplo de presentación');
  });
});

describe('Excel and CSV to PDF', () => {
  const o = { paper: 'letter', orientation: 'portrait', fit: true, lines: false, titles: false } as const;
  it('writes the values with their format', async () => {
    const n = (value: string) => ({ type: 'number' as const, value });
    const bytes = writeXlsx([{ name: 'Ventas', headers: ['Producto', 'Precio'], rows: [[{ type: 'text', value: 'Varilla' }, n('165.25')]] }]);
    const { pages } = await seen(await sheetsToPdf([fileFrom('a.xlsx', bytes)], o, 'es-MX', services(), tr));
    expect(pages[0]!.text).toMatch(/Producto.*Precio.*Varilla.*165\.25/);
  });
  it('reads a CSV saved by an older program', async () => {
    const bytes = Uint8Array.from([...'Cliente,Importe\nN'].map((c) => c.charCodeAt(0)).concat(0xfa, 0xf1, ...[...'ez,1500.50\n'].map((c) => c.charCodeAt(0))));
    expect(decodeText(bytes)).toContain('Núñez');
    const { pages } = await seen(await sheetsToPdf([fileFrom('a.csv', bytes)], o, 'es-MX', services(), tr));
    expect(pages[0]!.text).toContain('Núñez');
    expect((await sheetsToPdf([fileFrom('a.csv', strToU8('\n \n'))], o, 'es-MX', services(), tr)).ok).toBe(false);
  });
  it.each([
    [1234.5, '#,##0.00', '1,234.50'],
    [-1500.5, '#,##0.00_);(#,##0.00)', '(1,500.50)'],
    [0.153, '0.0%', '15.3%'],
    [46381, 'dd/mm/yyyy', '25/12/2026'],
    [1.75, '# ?/?', '1 3/4'],
  ])('shows %s with %s', (value, code, expected) => expect(formatNumber(value, code, 'es-MX').text.trim()).toBe(expected));
});

describe('Text, Markdown and HTML to PDF', () => {
  const o = { format: 'auto', paper: 'letter', mono: false, title: '' } as const;
  it('tells what kind of text it is', () => {
    expect(guessFormat(SAMPLE_MARKDOWN)).toBe('markdown');
    expect(guessFormat('  <!DOCTYPE html><p>x')).toBe('html');
    expect(guessFormat('Hola, ¿qué tal? 2 * 3 = 6 #1')).toBe('text');
  });
  it('writes headings, lists, check boxes and tables', async () => {
    const { pages, warnings } = await seen(await textToPdf(`${SAMPLE_MARKDOWN}\n- [x] Hecho\n- [ ] Pendiente\n`, o, services(), tr));
    for (const t of ['Minuta de la reunión', 'Entregar los planos el lunes', 'Administración', 'Pendiente']) expect(pages[0]!.text).toContain(t);
    expect(warnings).toEqual([]);
  });
  it('takes only the content of a web page and asks for nothing outside', async () => {
    const { pages, warnings } = await seen(await textToPdf('<html><head><title>Nota</title><style>p{color:red}</style></head><body><script>alert(1)</script><p>Visible</p><p hidden>Oculto</p><img src="https://example.com/a.png" alt="logo"></body></html>', o, services(), tr));
    expect(pages[0]!.text).toContain('Visible');
    expect(pages[0]!.text).not.toMatch(/alert|color|Oculto/);
    expect(warnings).toHaveLength(1);
  });
  it('refuses an empty text', async () => {
    expect(await textToPdf('  ', o, services(), tr)).toMatchObject({ ok: false, code: 'EMPTY' });
  });
});
