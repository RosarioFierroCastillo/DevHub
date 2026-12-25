import { encodeXmlAttr } from '@/core/xml/strictXml';
import { brightness } from '@/core/office/color';
import { columnLetters } from '@/core/tabular/xlsxWriter';
import { PackageWriter } from '@/core/office/package';
import { detectStyle, readCell, type CellValue } from './cellValue';
import { readingOrder, blockTexts, type Line, type PageBlock, type PageLayout, type TableCell, type TextBlock } from './layout';
import type { Style } from './lines';
import { xmlSafe, type Cutter } from './toWord';

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

interface Cell {
  value: CellValue;
  style?: Style;
  fill?: string;
  borders?: TableCell['borders'];
  align: 'left' | 'center' | 'right';
  wrap: boolean;
  /** Size of a text outside the tables, which can take several columns */
  extent?: { w: number; h: number; lines: number };
}
interface Picture {
  row: number;
  col: number;
  w: number;
  h: number;
  page: number;
  box: { x: number; y: number; w: number; h: number; density: number };
}
interface SheetData {
  name: string;
  cells: Map<string, Cell>;
  widths: number[];
  heights: number[];
  merges: string[];
  pictures: Picture[];
  rows: number;
}

export const plainText = (b: TextBlock): string => b.spans.map((s) => s.text).join('');
const spanText = (blocks: TextBlock[]) => blocks.map((b) => (b.bullet ? `${b.bullet} ` : '') + plainText(b).replace(/\t/g, ' ')).join('\n');
const mainStyle = (b: TextBlock | undefined): Style | undefined => (b ? [...b.spans].sort((x, y) => y.text.length - x.text.length)[0]?.style : undefined);

export interface ExcelOptions {
  oneSheet: boolean;
  /** Only the tables, without the text around them */
  tablesOnly: boolean;
  numbers: boolean;
  pageName: string;
  /** Name of the only sheet */
  dataName: string;
}
export interface ExcelResult {
  bytes: Uint8Array;
  tables: number;
  numbers: number;
}

export async function writeXlsx(pages: PageLayout[], numbersOfPages: number[], cut: Cutter, o: ExcelOptions, tick: () => Promise<void>): Promise<ExcelResult> {
  const known = detectStyle(pages.flatMap((p) => blockTexts(p.blocks).flatMap((b) => plainText(b).split('\t'))));
  const valueOf = (t: string): CellValue => (o.numbers ? readCell(t, known) : { kind: 'text', text: t.trim() });
  let tables = 0;
  const sheets: SheetData[] = [];
  const open = (name: string): SheetData => {
    const s: SheetData = { name, cells: new Map(), widths: [], heights: [], merges: [], pictures: [], rows: 0 };
    sheets.push(s);
    return s;
  };
  let lastHeader = '';
  const rowKey = (cells: TableCell[]) => cells.map((c) => spanText(blockTexts(c.blocks))).join('|');

  /** Writes the blocks from a position on and returns the first free row and column */
  const place = (s: SheetData, page: number, blocks: PageBlock[], row: number, col: number): { row: number; col: number } => {
    let [at, right] = [row, col + 1];
    let previous: { last: number; end: number; col: number; count: number } | null = null;
    const put = (r: number, c: number, cell: Cell) => s.cells.set(`${r}:${c}`, cell);
    for (const b of blocks) {
      if (b.kind === 'text') {
        if (o.tablesOnly) continue;
        const full = plainText(b);
        const parts = b.first < 0 ? [full.replace(/\t/g, ' ')] : full.split('\t').filter((t, i) => t.trim() || i > 0);
        const style = mainStyle(b);
        parts.forEach((t, i) => put(at, col + i, { value: valueOf((i === 0 && b.bullet ? `${b.bullet} ` : '') + t), align: 'left', wrap: parts.length === 1 && b.lines > 1, ...(parts.length === 1 ? { extent: { w: b.box.w + 6, h: b.lines * b.pitch, lines: b.lines } } : {}), ...(style ? { style } : {}), ...(b.back ? { fill: b.back } : {}) }));
        right = Math.max(right, col + parts.length);
        at++;
      } else if (b.kind === 'picture') {
        if (o.tablesOnly) continue;
        s.pictures.push({ row: at, col, w: b.box.w, h: b.box.h, page, box: { ...b.box, density: b.density } });
        at += Math.ceil(b.box.h / 15) + 1;
      } else if (b.kind === 'columns') {
        for (const c of b.columns) at = place(s, page, c.blocks, at, col).row;
      } else if (b.layout) {
        let [low, c] = [at, col];
        for (const cell of b.rows[0]!.cells) {
          const end = place(s, page, cell.blocks, at, c);
          low = Math.max(low, end.row);
          c = end.col;
        }
        at = low;
        right = Math.max(right, c);
      } else {
        tables++;
        let rows = b.rows;
        // A table that goes on in the next page repeats its heading
        const header = `${b.columns.length}#${rowKey(rows[0]!.cells)}`;
        if (o.oneSheet && header === lastHeader && rows.length > 1 && !rows[0]!.cells.some((c) => c.rows > 1)) rows = rows.slice(1);
        lastHeader = header;
        // Totals under the last columns of a table stay under them
        const end = b.box.x + b.box.w;
        const last = b.box.x + b.columns.slice(0, -1).reduce((n, x) => n + x, 0);
        const under = previous !== null && (Math.abs(previous.end - end) < 9 || (last > previous.last - 9 && end < previous.end));
        const start: number = previous && under && previous.count > b.columns.length ? previous.col + previous.count - b.columns.length : col;
        if (start === col) previous = { last, end, col, count: b.columns.length };
        b.columns.forEach((w, k) => (s.widths[start + k] = Math.max(s.widths[start + k] ?? 0, w)));
        rows.forEach((r, i) => {
          s.heights[at + i] = r.height;
          for (const c of r.cells) {
            const texts = blockTexts(c.blocks);
            const whole = spanText(texts);
            const single = texts.length === 1 && texts[0]!.lines === 1;
            const style = mainStyle(texts[0]);
            const cell: Cell = { value: single ? valueOf(whole) : { kind: 'text', text: whole }, align: texts[0]?.align === 'center' ? 'center' : texts[0]?.align === 'right' ? 'right' : 'left', wrap: !single && whole !== '', borders: c.borders, ...(style ? { style } : {}), ...(c.fill ? { fill: c.fill } : {}) };
            put(at + i, start + c.col, cell);
            for (let y = 0; y < c.rows; y++) for (let x = 0; x < c.span; x++) if (x || y) put(at + i + y, start + c.col + x, { value: { kind: 'text', text: '' }, align: 'left', wrap: false, borders: c.borders, ...(c.fill ? { fill: c.fill } : {}) });
            if (c.span > 1 || c.rows > 1) s.merges.push(`${columnLetters(start + c.col)}${at + i + 1}:${columnLetters(start + c.col + c.span - 1)}${at + i + c.rows}`);
          }
        });
        at += rows.length;
        right = Math.max(right, start + b.columns.length);
      }
    }
    return { row: at, col: right };
  };
  let all: SheetData | null = null;
  for (const [i, p] of pages.entries()) {
    await tick();
    const blocks = readingOrder(p);
    if (o.oneSheet) {
      all ??= open(o.dataName);
      all.rows = place(all, i, blocks, all.rows, 0).row;
    } else {
      const s = open(`${o.pageName} ${numbersOfPages[i]! + 1}`);
      lastHeader = '';
      s.rows = place(s, i, blocks, 0, 0).row;
    }
  }

  // Styles: each combination is written once
  const table = <T,>(first: T[], write: (x: T) => string) => {
    const list = first.map(write);
    return { list, id: (x: T) => { const k = write(x); const i = list.indexOf(k); return i >= 0 ? i : list.push(k) - 1; } };
  };
  const fonts = table<{ s?: Style; fill?: string }>([{}], ({ s, fill }) => {
    if (!s) return '<font><sz val="11"/><name val="Calibri"/></font>';
    const color = !fill && brightness(s.color) > 0.87 ? '404040' : s.color;
    return `<font>${s.bold ? '<b/>' : ''}${s.italic ? '<i/>' : ''}${s.strike ? '<strike/>' : ''}${s.underline ? '<u/>' : ''}<sz val="${Math.min(409, Math.max(1, s.size))}"/><color rgb="FF${color.toUpperCase()}"/><name val="${encodeXmlAttr(s.font)}"/></font>`;
  });
  const fills = table<string | undefined>([undefined, 'gray125'], (f) => (f === 'gray125' ? '<fill><patternFill patternType="gray125"/></fill>' : f ? `<fill><patternFill patternType="solid"><fgColor rgb="FF${f.toUpperCase()}"/><bgColor indexed="64"/></patternFill></fill>` : '<fill><patternFill patternType="none"/></fill>'));
  const side = (n: string, l: Line | undefined) => (l ? `<${n} style="${l.width > 2 ? 'thick' : l.width > 1.2 ? 'medium' : 'thin'}"><color rgb="FF${l.color.toUpperCase()}"/></${n}>` : `<${n}/>`);
  const borders = table<TableCell['borders'] | undefined>([undefined], (b) => `<border>${side('left', b?.left)}${side('right', b?.right)}${side('top', b?.top)}${side('bottom', b?.bottom)}<diagonal/></border>`);
  const formats: string[] = [];
  const xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  const styleOf = (c: Cell): number => {
    let format = 0;
    if (c.value.kind === 'number' && c.value.format !== 'General') {
      const i = formats.indexOf(c.value.format);
      format = 164 + (i >= 0 ? i : formats.push(c.value.format) - 1);
    } else if (c.value.kind === 'text' && c.value.text) format = 49;
    const xf = `<xf numFmtId="${format}" fontId="${fonts.id({ ...(c.style ? { s: c.style } : {}), ...(c.fill ? { fill: c.fill } : {}) })}" fillId="${fills.id(c.fill)}" borderId="${borders.id(c.borders)}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment${c.value.kind === 'number' && c.align === 'left' ? '' : ` horizontal="${c.align}"`} vertical="${c.wrap ? 'top' : 'center'}"${c.wrap ? ' wrapText="1"' : ''}/></xf>`;
    const i = xfs.indexOf(xf);
    return i >= 0 ? i : xfs.push(xf) - 1;
  };

  const w = new PackageWriter();
  const book = 'xl/workbook.xml';
  w.relate('', 'officeDocument', book);
  let count = 0;
  let media = 0;
  const entries: string[] = [];
  for (const [n, s] of sheets.entries()) {
    await tick();
    // Numbers outside the tables also need room
    for (const [key, cell] of s.cells) {
      const c = Number(key.split(':')[1]);
      if (cell.value.kind === 'number') s.widths[c] = Math.max(s.widths[c] ?? 0, (String(cell.value.value.toFixed(2)).length + 3) * ((cell.style?.size ?? 11) * 0.5));
    }
    for (const [key, cell] of [...s.cells]) {
      if (!cell.extent || (cell.extent.lines < 2 && !cell.fill)) continue;
      const [r, c] = key.split(':').map(Number) as [number, number];
      let [last, width] = [c, s.widths[c] ?? 48];
      while (width < cell.extent.w && last < c + 30 && !s.cells.has(`${r}:${last + 1}`)) width += s.widths[++last] ?? 48;
      for (let k = c + 1; k <= last; k++) s.cells.set(`${r}:${k}`, { value: { kind: 'text', text: '' }, align: 'left', wrap: false, ...(cell.fill ? { fill: cell.fill } : {}) });
      if (last > c) s.merges.push(`${columnLetters(c)}${r + 1}:${columnLetters(last)}${r + 1}`);
      if (cell.wrap) s.heights[r] = cell.extent.h * Math.max(1, cell.extent.w / width);
    }
    const rows = new Map<number, Array<[number, Cell]>>();
    for (const [key, cell] of s.cells) {
      const [r, c] = key.split(':').map(Number) as [number, number];
      if (!rows.has(r)) rows.set(r, []);
      rows.get(r)!.push([c, cell]);
    }
    const data = [...rows].sort((a, b) => a[0] - b[0]).map(([r, list]) => {
      const cells = list.sort((a, b) => a[0] - b[0]).map(([c, cell]) => {
        const ref = `${columnLetters(c)}${r + 1}`;
        const style = styleOf(cell);
        if (cell.value.kind === 'number') {
          count++;
          return `<c r="${ref}" s="${style}"><v>${cell.value.value}</v></c>`;
        }
        return cell.value.text ? `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xmlSafe(cell.value.text.slice(0, 32_767))}</t></is></c>` : `<c r="${ref}" s="${style}"/>`;
      });
      const wraps = list.some(([, c]) => c.wrap);
      return `<row r="${r + 1}"${s.heights[r] && wraps ? ` ht="${Math.min(409, Math.max(15, s.heights[r]! + 2)).toFixed(1)}" customHeight="1"` : ''}>${cells.join('')}</row>`;
    });
    const path = `xl/worksheets/sheet${n + 1}.xml`;
    const cols = s.widths.length ? `<cols>${Array.from({ length: s.widths.length }, (_, i) => (s.widths[i] ? `<col min="${i + 1}" max="${i + 1}" width="${Math.min(255, Math.max(3, s.widths[i]! / 5.25 + 1.2)).toFixed(2)}" customWidth="1"/>` : '')).join('')}</cols>` : '';
    let drawing = '';
    if (s.pictures.length) {
      const draw = `xl/drawings/drawing${n + 1}.xml`;
      const emu = (pt: number) => Math.round(pt * 12_700);
      let anchors = '';
      for (const p of s.pictures) {
        const [f] = await cut(p.page, [p.box]);
        if (!f) continue;
        const name = `image${++media}.${f.mime === 'image/png' ? 'png' : 'jpg'}`;
        w.media(`xl/media/${name}`, f.bytes);
        anchors += `<xdr:oneCellAnchor><xdr:from><xdr:col>${p.col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${p.row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="${emu(p.w)}" cy="${emu(p.h)}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${media + 1}" name="${name}"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="${w.relate(draw, 'image', `../media/${name}`)}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu(p.w)}" cy="${emu(p.h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`;
      }
      w.part(draw, 'application/vnd.openxmlformats-officedocument.drawing+xml', `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${R}">${anchors}</xdr:wsDr>`);
      drawing = `<drawing r:id="${w.relate(path, 'drawing', `../drawings/drawing${n + 1}.xml`)}"/>`;
    }
    const merges = s.merges.length ? `<mergeCells count="${s.merges.length}">${s.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '';
    w.part(path, `${CT}.worksheet+xml`, `<worksheet xmlns="${MAIN}" xmlns:r="${R}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetFormatPr defaultRowHeight="15"/>${cols}<sheetData>${data.join('')}</sheetData>${merges}<pageMargins left="0.5" right="0.5" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup fitToHeight="0"/>${drawing}</worksheet>`);
    entries.push(`<sheet name="${encodeXmlAttr(s.name)}" sheetId="${n + 1}" r:id="${w.relate(book, 'worksheet', `worksheets/sheet${n + 1}.xml`)}"/>`);
  }
  w.part(book, `${CT}.sheet.main+xml`, `<workbook xmlns="${MAIN}" xmlns:r="${R}"><sheets>${entries.join('')}</sheets></workbook>`);
  const numFmts = formats.length ? `<numFmts count="${formats.length}">${formats.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${encodeXmlAttr(f)}"/>`).join('')}</numFmts>` : '';
  const group = (tag: string, list: string[]) => `<${tag} count="${list.length}">${list.join('')}</${tag}>`;
  w.part('xl/styles.xml', `${CT}.styles+xml`, `<styleSheet xmlns="${MAIN}">${numFmts}${group('fonts', fonts.list)}${group('fills', fills.list)}${group('borders', borders.list)}<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>${group('cellXfs', xfs)}<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  w.relate(book, 'styles', 'styles.xml');
  return { bytes: w.build(), tables, numbers: count };
}
