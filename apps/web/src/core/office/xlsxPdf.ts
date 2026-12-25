import type { Tr } from '@/core/schema/schemaTool';
import type { SupportedLocale } from '@/core/contracts';
import { isHex, readTheme, tint, type Theme } from './color';
import { drawStack, layoutBlocks, stackHeight, type Env } from './layout';
import { paragraph, type Align, type Crop, type Edges, type Picture, type Stroke, type TextStyle } from './model';
import { builtinFormat, formatNumber, formatText } from './numberFormat';
import { attr, at, descendants, kid, kids, nameOf, num, OfficeError, OfficePackage, textOf, toggle, type Relation, type Xml } from './package';
import type { PictureStore } from './sheet';
import { PAPERS, PdfBuilder, type Paper, type PdfResult, type Services } from './toPdf';

const EMU = 1 / 12_700;
const MAX_CELLS = 400_000;

interface CellFormat {
  style: TextStyle;
  fill?: string;
  borders: Edges<Stroke>;
  format: string;
  align?: Align;
  vertical: 'top' | 'middle' | 'bottom';
  wrap: boolean;
  shrink: boolean;
  indent: number;
}
export interface GridCell {
  text: string;
  /** Rich text pieces, when a cell mixes styles */
  runs?: Array<{ text: string; style: TextStyle }>;
  numeric: boolean;
  format: CellFormat;
}
export interface Grid {
  name: string;
  /** Sizes in points; hidden rows and columns are 0 */
  columns: number[];
  rows: number[];
  cells: Map<number, GridCell>[];
  merges: Array<{ r: number; c: number; r2: number; c2: number }>;
  pictures: Array<{ picture: Picture; x: number; y: number; width: number; height: number; crop: Crop }>;
  repeat?: [number, number];
  landscape?: boolean;
  lines: boolean;
}

const INDEXED = ('000000ffffffff000000ff000000ffffff00ff00ff00ffff000000ffffffff000000ff000000ffffff00ff00ff00ffff8000000080000000808080008000800080' +
  '80c0c0c08080809999ff993366ffffccccffff660066ff80800066ccccccff000080ff00ffffff0000ffff8000808000000080800000ff00ccffccffffccffccffff9999ccffff99cccc99ffffcc99' +
  '3366ff33cccc99cc00ffcc00ff9900ff6600666699969696003366339966003300333300993300993366333399333333').match(/.{6}/g)!;

const columnOf = (ref: string): number => [...(/^[A-Z]+/i.exec(ref)?.[0] ?? '')].reduce((n, ch) => n * 26 + ch.toUpperCase().charCodeAt(0) - 64, 0) - 1;
const rowOf = (ref: string): number => Number(/\d+/.exec(ref)?.[0] ?? 0) - 1;
const range = (ref: string) => {
  const [a = '', b = a] = ref.replace(/\$/g, '').split(':');
  return { r: rowOf(a), c: columnOf(a), r2: rowOf(b), c2: columnOf(b) };
};
const BORDER: Record<string, number> = { hair: 0.25, thin: 0.6, dotted: 0.6, dashed: 0.6, dashDot: 0.6, dashDotDot: 0.6, medium: 1.4, mediumDashed: 1.4, thick: 2.2, double: 1.4 };

const PLAIN: CellFormat = { style: { font: 'Calibri', size: 11, color: '000000' }, borders: {}, format: 'General', vertical: 'bottom', wrap: false, shrink: false, indent: 0 };

export class XlsxReader {
  private readonly book: Xml;
  private readonly path: string;
  private readonly rels: Map<string, Relation>;
  private readonly theme: Theme;
  private readonly strings: Array<{ text: string; runs?: Xml[] }> = [];
  private readonly formats: CellFormat[] = [];
  private readonly base1904: boolean;
  charts = false;

  constructor(private readonly pkg: OfficePackage, private readonly pictures: PictureStore, private readonly locale: SupportedLocale, private readonly tick: () => Promise<void>) {
    this.path = [...pkg.relations('').values()].find((r) => r.type === 'officeDocument')?.target ?? 'xl/workbook.xml';
    const book = pkg.xml(this.path);
    if (!book || nameOf(book) !== 'workbook') throw new OfficeError('El archivo no es un libro de Excel (.xlsx).', 'The file is not an Excel workbook (.xlsx).');
    this.book = book;
    this.rels = pkg.relations(this.path);
    const part = (type: string) => pkg.xml([...this.rels.values()].find((r) => r.type === type)?.target ?? '');
    this.theme = readTheme(part('theme'));
    this.base1904 = /^(?:1|true)$/.test(attr(kid(book, 'workbookPr'), 'date1904') ?? '');
    for (const si of kids(part('sharedStrings'), 'si')) this.strings.push(this.richText(si));
    this.readStyles(part('styles'));
  }

  private richText(si: Xml): { text: string; runs?: Xml[] } {
    const runs = kids(si, 'r');
    if (!runs.length) return { text: textOf(kid(si, 't')) };
    return { text: runs.map((r) => textOf(kid(r, 't'))).join(''), runs };
  }
  private color(e: Xml | undefined): string | undefined {
    if (!e) return undefined;
    const rgb = attr(e, 'rgb');
    const theme = num(e, 'theme');
    const index = num(e, 'indexed');
    const order = ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6', 'hlink', 'folHlink'];
    const hex = rgb ? rgb.slice(-6) : theme !== undefined ? this.theme.colors[order[theme] ?? 'dk1'] : index !== undefined ? INDEXED[index] : undefined;
    if (!isHex(hex)) return undefined;
    const t = num(e, 'tint');
    return t ? tint(hex.toLowerCase(), t) : hex.toLowerCase();
  }
  private font(f: Xml | undefined, base: TextStyle): TextStyle {
    if (!f) return base;
    const out: TextStyle = { font: attr(kid(f, 'name') ?? kid(f, 'rFont'), 'val') ?? base.font, size: num(kid(f, 'sz'), 'val') ?? base.size, color: this.color(kid(f, 'color')) ?? '000000' };
    if (toggle(f, 'b')) out.bold = true;
    if (toggle(f, 'i')) out.italic = true;
    if (toggle(f, 'strike')) out.strike = true;
    if (kid(f, 'u') && attr(kid(f, 'u'), 'val') !== 'none') out.underline = true;
    const v = attr(kid(f, 'vertAlign'), 'val');
    if (v === 'superscript' || v === 'subscript') out.shift = v === 'superscript' ? 'super' : 'sub';
    return out;
  }
  private readStyles(root: Xml | undefined): void {
    const codes = new Map(kids(kid(root, 'numFmts'), 'numFmt').map((n) => [num(n, 'numFmtId') ?? 0, attr(n, 'formatCode') ?? 'General']));
    const fonts = kids(kid(root, 'fonts'), 'font').map((f) => this.font(f, PLAIN.style));
    const fills = kids(kid(root, 'fills'), 'fill').map((f) => {
      const p = kid(f, 'patternFill');
      const type = attr(p, 'patternType');
      const stop = kids(kid(f, 'gradientFill'), 'stop')[0];
      return p ? (type && type !== 'none' ? (this.color(kid(p, 'fgColor')) ?? (type === 'solid' ? undefined : 'd9d9d9')) : undefined) : this.color(kid(stop, 'color'));
    });
    const borders = kids(kid(root, 'borders'), 'border').map((b) => {
      const out: Edges<Stroke> = {};
      for (const [tag, side] of [['left', 'left'], ['start', 'left'], ['right', 'right'], ['end', 'right'], ['top', 'top'], ['bottom', 'bottom']] as const) {
        const e = kid(b, tag);
        const style = attr(e, 'style');
        if (style && style !== 'none') out[side] = { color: this.color(kid(e, 'color')) ?? '000000', width: BORDER[style] ?? 0.6, ...(/dash|dot/i.test(style) ? { dash: true } : {}) };
      }
      return out;
    });
    for (const x of kids(kid(root, 'cellXfs'), 'xf')) {
      const a = kid(x, 'alignment');
      const id = num(x, 'numFmtId') ?? 0;
      const h = attr(a, 'horizontal');
      const v = attr(a, 'vertical');
      const fill = fills[num(x, 'fillId') ?? 0];
      this.formats.push({
        style: fonts[num(x, 'fontId') ?? 0] ?? PLAIN.style, borders: borders[num(x, 'borderId') ?? 0] ?? {}, format: codes.get(id) ?? builtinFormat(id, this.locale), ...(fill ? { fill } : {}),
        ...(h && h !== 'general' ? { align: h === 'right' ? ('right' as const) : /center/i.test(h) ? ('center' as const) : h === 'justify' || h === 'distributed' ? ('justify' as const) : ('left' as const) } : {}),
        vertical: v === 'top' || v === 'justify' ? 'top' : v === 'center' || v === 'distributed' ? 'middle' : 'bottom', wrap: /^(?:1|true)$/.test(attr(a, 'wrapText') ?? '') || h === 'justify', shrink: /^(?:1|true)$/.test(attr(a, 'shrinkToFit') ?? ''), indent: (num(a, 'indent') ?? 0) * 6.75,
      });
    }
  }

  async read(): Promise<{ grids: Grid[]; hidden: number }> {
    const grids: Grid[] = [];
    let hidden = 0;
    const names = kids(kid(this.book, 'definedNames'), 'definedName');
    for (const [i, s] of kids(kid(this.book, 'sheets'), 'sheet').entries()) {
      if ((attr(s, 'state') ?? 'visible') !== 'visible') {
        hidden++;
        continue;
      }
      const path = this.rels.get(attr(s, 'r:id') ?? '')?.target ?? '';
      const root = this.pkg.xml(path);
      if (!root || nameOf(root) !== 'worksheet') {
        this.charts = true;
        continue;
      }
      const defined = (name: string) => textOf(names.find((n) => attr(n, 'name') === `_xlnm.${name}` && num(n, 'localSheetId') === i)).split(/,(?=(?:[^']*'[^']*')*[^']*$)/).map((x) => x.slice(x.lastIndexOf('!') + 1));
      const grid = await this.sheet(root, path, attr(s, 'name') ?? '', defined('Print_Area').filter(Boolean)[0]);
      const titles = defined('Print_Titles').find((t) => /^\$?\d+:\$?\d+$/.test(t));
      if (titles) grid.repeat = titles.replace(/\$/g, '').split(':').map((n) => Number(n) - 1) as [number, number];
      if (grid.cells.length || grid.pictures.length) grids.push(grid);
    }
    return { grids, hidden };
  }

  private async sheet(root: Xml, path: string, name: string, area: string | undefined): Promise<Grid> {
    const rels = this.pkg.relations(path);
    const links = new Map(kids(kid(root, 'hyperlinks'), 'hyperlink').flatMap((h) => {
      const r = rels.get(attr(h, 'r:id') ?? '');
      return r?.external ? [[attr(h, 'ref') ?? '', r.target] as const] : [];
    }));
    const shape = kid(root, 'sheetFormatPr');
    const width = (chars: number) => ((Math.trunc(chars * 7 + 5) || 0) * 72) / 96;
    const usual = num(shape, 'defaultColWidth') !== undefined ? width(num(shape, 'defaultColWidth')! - 5 / 7) : 48;
    const usualRow = num(shape, 'defaultRowHeight') ?? 15;
    const cells: Grid['cells'] = [];
    const rows: number[] = [];
    let last = -1;
    let r = -1;
    let count = 0;
    for (const row of kids(kid(root, 'sheetData'), 'row')) {
      r = num(row, 'r') !== undefined ? num(row, 'r')! - 1 : r + 1;
      if (r > 1_048_575) break;
      rows[r] = /^(?:1|true)$/.test(attr(row, 'hidden') ?? '') ? 0 : (num(row, 'ht') ?? usualRow);
      const line = new Map<number, GridCell>();
      let c = -1;
      for (const cell of kids(row, 'c')) {
        c = attr(cell, 'r') ? columnOf(attr(cell, 'r')!) : c + 1;
        const got = this.cell(cell, links.get(attr(cell, 'r') ?? ''));
        if (!got) continue;
        if (++count > MAX_CELLS) throw new OfficeError(`La hoja '${name}' tiene demasiadas celdas para convertirla.`, `Sheet '${name}' has too many cells to convert.`);
        if (count % 5000 === 0) await this.tick();
        line.set(c, got);
        last = Math.max(last, c);
      }
      if (line.size) cells[r] = line;
    }
    const merges = kids(kid(root, 'mergeCells'), 'mergeCell').map((m) => range(attr(m, 'ref') ?? '')).filter((m) => m.r >= 0 && m.c >= 0);
    for (const m of merges) if (cells[m.r]?.has(m.c)) last = Math.max(last, Math.min(m.c2, m.c + 200));
    const pictures = await this.drawing(rels);
    last = Math.max(last, ...pictures.map((p) => p.to.c));
    const height = Math.max(cells.length, ...pictures.map((p) => p.to.r + 1), ...merges.filter((m) => cells[m.r]?.has(m.c)).map((m) => Math.min(m.r2 + 1, m.r + 1000)));
    const columns = Array.from({ length: last + 1 }, () => usual);
    for (const col of kids(kid(root, 'cols'), 'col')) {
      const w = /^(?:1|true)$/.test(attr(col, 'hidden') ?? '') ? 0 : width((num(col, 'width') ?? 9.14) - 5 / 7);
      for (let i = (num(col, 'min') ?? 1) - 1; i < Math.min(num(col, 'max') ?? 0, columns.length); i++) columns[i] = w;
    }
    for (let i = 0; i < height; i++) rows[i] ??= usualRow;
    if (area) {
      // Everything outside the print area is hidden
      const a = range(area);
      if (a.c >= 0) columns.forEach((_, i) => (i < a.c || i > a.c2) && (columns[i] = 0));
      if (a.r >= 0) rows.forEach((_, i) => (i < a.r || i > a.r2) && (rows[i] = 0));
    }
    const before = (list: number[], n: number) => list.slice(0, n).reduce((x, y) => x + y, 0);
    const setup = kid(root, 'pageSetup');
    const orientation = attr(setup, 'orientation');
    return {
      name, columns, rows, cells, merges, lines: /^(?:1|true)$/.test(attr(kid(root, 'printOptions'), 'gridLines') ?? ''), ...(orientation === 'landscape' ? { landscape: true } : {}),
      pictures: pictures.map((p) => {
        const [x, y] = [before(columns, p.from.c) + p.from.dx, before(rows, p.from.r) + p.from.dy];
        return { picture: p.picture, crop: p.crop, x, y, width: p.size?.w ?? before(columns, p.to.c) + p.to.dx - x, height: p.size?.h ?? before(rows, p.to.r) + p.to.dy - y };
      }),
    };
  }

  private cell(c: Xml, link: string | undefined): GridCell | null {
    const format = this.formats[num(c, 's') ?? 0] ?? PLAIN;
    const type = attr(c, 't') ?? 'n';
    const raw = textOf(kid(c, 'v'));
    const lined = Object.keys(format.borders).length > 0 || format.fill !== undefined;
    let text = '';
    let runs: Xml[] | undefined;
    let numeric = false;
    let color: string | undefined;
    if (type === 's' || type === 'inlineStr') {
      const s = type === 's' ? this.strings[Number(raw)] : kid(c, 'is') && this.richText(kid(c, 'is')!);
      text = s ? formatText(s.text, format.format) : '';
      runs = s?.runs;
    } else if (type === 'b') text = raw === '1' ? (this.locale === 'en' ? 'TRUE' : 'VERDADERO') : this.locale === 'en' ? 'FALSE' : 'FALSO';
    else if (type === 'str' || type === 'e' || type === 'd') text = type === 'str' ? formatText(raw, format.format) : raw;
    else if (raw !== '') {
      const f = formatNumber(Number(raw), format.format, this.locale, this.base1904);
      [text, color, numeric] = [f.text, f.color, true];
    }
    if (!text && !lined) return null;
    const style = { ...format.style, ...(color ? { color } : {}), ...(link ? { link } : {}) };
    const centred = type === 'b' || type === 'e';
    return {
      text, numeric, format: { ...format, style, ...(centred && !format.align ? { align: 'center' as const } : {}) },
      ...(runs ? { runs: runs.map((r) => ({ text: textOf(kid(r, 't')), style: { ...(kid(r, 'rPr') ? this.font(kid(r, 'rPr'), style) : style), ...(link ? { link } : {}) } })) } : {}),
    };
  }

  private async drawing(rels: Map<string, Relation>) {
    const out: Array<{ picture: Picture; crop: Crop; from: { r: number; c: number; dx: number; dy: number }; to: { r: number; c: number; dx: number; dy: number }; size?: { w: number; h: number } }> = [];
    const path = [...rels.values()].find((r) => r.type === 'drawing')?.target;
    const root = path ? this.pkg.xml(path) : undefined;
    if (!root || !path) return out;
    const own = this.pkg.relations(path);
    for (const a of kids(root)) {
      if (descendants(a, 'chart').length) this.charts = true;
      const pic = descendants(a, 'pic')[0];
      if (!pic) continue;
      const target = own.get(attr(at(pic, 'blipFill', 'blip'), 'r:embed') ?? '')?.target;
      const picture = await this.pictures.load(this.pkg.bytes(target ?? ''), target);
      if (!picture) continue;
      const point = (e: Xml | undefined) => ({ r: Number(textOf(kid(e, 'row')) || 0), c: Number(textOf(kid(e, 'col')) || 0), dx: Number(textOf(kid(e, 'colOff')) || 0) * EMU, dy: Number(textOf(kid(e, 'rowOff')) || 0) * EMU });
      const from = point(kid(a, 'from'));
      const ext = kid(a, 'ext');
      const src = at(pic, 'blipFill', 'srcRect');
      if (nameOf(a) === 'absoluteAnchor') [from.dx, from.dy] = [(num(kid(a, 'pos'), 'x') ?? 0) * EMU, (num(kid(a, 'pos'), 'y') ?? 0) * EMU];
      out.push({
        picture, crop: ['l', 't', 'r', 'b'].map((k) => (num(src, k) ?? 0) / 100_000) as Crop, from,
        ...(kid(a, 'to') ? { to: point(kid(a, 'to')) } : { to: from, size: { w: (num(ext, 'cx') ?? 0) * EMU, h: (num(ext, 'cy') ?? 0) * EMU } }),
      });
    }
    return out;
  }
}

export interface SheetOptions {
  paper: Paper;
  orientation: 'auto' | 'portrait' | 'landscape';
  /** Shrinks the sheet so all its columns fit across one page */
  fit: boolean;
  lines: boolean;
  titles: boolean;
}

const MARGIN = 36;
const PAD = 2.2;

/** Draws sheets over as many pages as they need */
export async function drawGrids(b: PdfBuilder, grids: Grid[], o: SheetOptions): Promise<{ tiny: boolean }> {
  let tiny = false;
  const env: Env = { bank: b.bank, frame: { pageWidth: 612, pageHeight: 792, top: 0, bottom: 0, left: 0, right: 0 }, defaultTab: 36 };
  await b.bank.prepare(grids.flatMap((g) => [g.name, ...g.cells.flatMap((row) => (row ? [...row.values()].map((c) => c.text) : []))]));
  for (const g of grids) {
    const sum = (list: number[]) => list.reduce((x, y) => x + y, 0);
    const wide = sum(g.columns);
    const [short, long] = PAPERS[o.paper];
    const turn = o.orientation === 'landscape' || (o.orientation === 'auto' && (g.landscape || wide > short - MARGIN * 2 + 40));
    const [pw, ph] = turn ? [long, short] : [short, long];
    const [roomW, headRoom] = [pw - MARGIN * 2, o.titles ? 22 : 0];
    const roomH = ph - MARGIN * 2 - headRoom - 8;
    const k = o.fit ? Math.max(0.2, Math.min(1, roomW / Math.max(1, wide))) : 1;
    if (k < 0.45) tiny = true;
    growRows(g, env);
    const heads = g.repeat ? g.rows.map((h, i) => ({ h, i })).filter((x) => x.i >= g.repeat![0] && x.i <= g.repeat![1] && x.h > 0).map((x) => x.i) : [];
    const headHeight = sum(heads.map((i) => g.rows[i]!));
    const strips = cut(g.columns, roomW / k);
    const bands = cut(g.rows, roomH / k, (i) => (heads.length && i > heads[heads.length - 1]! ? headHeight : 0));
    const xs = offsets(g.columns);
    const ys = offsets(g.rows);
    const cover = new Map<string, { r: number; c: number; r2: number; c2: number }>();
    for (const m of g.merges) for (let r = m.r; r <= Math.min(m.r2, g.rows.length - 1); r++) for (let c = m.c; c <= Math.min(m.c2, g.columns.length - 1); c++) cover.set(`${r},${c}`, m);
    for (const [c0, c1] of strips) {
      for (const [r0, r1] of bands) {
        await b.services.tick();
        const page = b.addSheet(pw, ph);
        if (o.titles) {
          const t = { font: 'Arial', size: 11, color: '444444', bold: true };
          page.text(page.measure(g.name, t).chunks, MARGIN, MARGIN + 8, t, 11);
        }
        const top = MARGIN + headRoom;
        const repeats = heads.length > 0 && r0 > heads[heads.length - 1]!;
        const paint = (from: number, to: number, y: number) => {
          page.save();
          page.clipRect(MARGIN - 1, y - 1, (xs[c1 + 1]! - xs[c0]!) * k + 2, (ys[to + 1]! - ys[from]!) * k + 2);
          page.zoom(k, MARGIN - xs[c0]! * k, y - ys[from]! * k);
          paintCells(page, g, { r0: from, r1: to, c0, c1 }, xs, ys, cover, env, o.lines || g.lines);
          for (const p of g.pictures) if (p.y < ys[to + 1]! && p.y + p.height > ys[from]!) page.image(p.picture, p.x, p.y, p.width, p.height, p.crop);
          page.restore();
        };
        if (repeats) paint(heads[0]!, heads[heads.length - 1]!, top);
        paint(r0, r1, top + (repeats ? headHeight * k : 0));
      }
    }
  }
  return { tiny };
}

/** Rows whose wrapped text needs more room than the file says */
function growRows(g: Grid, env: Env): void {
  const merged = new Set(g.merges.flatMap((m) => Array.from({ length: Math.min(m.c2 - m.c + 1, 500) }, (_, i) => `${m.r},${m.c + i}`)));
  g.cells.forEach((row, r) => {
    if (!row || g.rows[r] === 0) return;
    for (const [c, cell] of row) {
      if (!cell.format.wrap || !cell.text || merged.has(`${r},${c}`) || !g.columns[c]) continue;
      const need = stackHeight(layoutBlocks(cellBlocks(cell), g.columns[c]! - PAD * 2 - cell.format.indent, env));
      if (need > g.rows[r]! + 2) g.rows[r] = Math.min(need, 700);
    }
  });
}
function offsets(list: number[]): number[] {
  const out = [0];
  for (const w of list) out.push(out[out.length - 1]! + w);
  return out;
}

/** Groups visible rows or columns that fit together on a page */
function cut(sizes: number[], room: number, taken: (first: number) => number = () => 0): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let first = -1;
  let used = 0;
  let last = -1;
  sizes.forEach((s, i) => {
    if (s <= 0) return;
    if (first >= 0 && used + s > room - taken(first) + 0.5) {
      out.push([first, last]);
      first = -1;
    }
    if (first < 0) [first, used] = [i, 0];
    used += s;
    last = i;
  });
  if (first >= 0) out.push([first, last]);
  return out;
}

const cellBlocks = (cell: GridCell) => [
  paragraph((cell.runs ?? [{ text: cell.text, style: cell.format.style }]).map((r) => ({ kind: 'text' as const, ...r })), { base: cell.format.style, align: cell.format.align ?? (cell.numeric ? 'right' : 'left') }),
];

function paintCells(page: ReturnType<PdfBuilder['addSheet']>, g: Grid, v: { r0: number; r1: number; c0: number; c1: number }, xs: number[], ys: number[], cover: Map<string, { r: number; c: number; r2: number; c2: number }>, env: Env, lines: boolean): void {
  const clampX = (c: number) => xs[Math.min(c, xs.length - 1)]!;
  const clampY = (r: number) => ys[Math.min(r, ys.length - 1)]!;
  const seen = new Set<object>();
  const jobs: Array<{ cell: GridCell; r: number; c: number; x: number; y: number; w: number; h: number; merged: boolean }> = [];
  for (let r = v.r0; r <= v.r1; r++) {
    if (!g.rows[r]) continue;
    for (let c = v.c0; c <= v.c1; c++) {
      if (!g.columns[c]) continue;
      const m = cover.get(`${r},${c}`);
      if (m) {
        if (seen.has(m)) continue;
        seen.add(m);
      }
      const cell = g.cells[m?.r ?? r]?.get(m?.c ?? c);
      const [x, y] = [xs[m?.c ?? c]!, ys[m?.r ?? r]!];
      const [w, h] = [clampX((m?.c2 ?? c) + 1) - x, clampY((m?.r2 ?? r) + 1) - y];
      if (cell) jobs.push({ cell, r: m?.r ?? r, c: m?.c ?? c, x, y, w, h, merged: Boolean(m) });
      if (cell?.format.fill) page.rect(x, y, w, h, cell.format.fill);
    }
  }
  if (lines) {
    const s = { color: 'c8c8c8', width: 0.4 };
    for (let r = v.r0; r <= v.r1; r++) for (let c = v.c0; c <= v.c1; c++) {
      if (!g.rows[r] || !g.columns[c]) continue;
      const m = cover.get(`${r},${c}`);
      if (!m || m.c === c) page.line(xs[c]!, ys[r]!, xs[c]!, ys[r + 1]!, s);
      if (!m || m.r === r) page.line(xs[c]!, ys[r]!, xs[c + 1]!, ys[r]!, s);
      if (c === v.c1) page.line(xs[c + 1]!, ys[r]!, xs[c + 1]!, ys[r + 1]!, s);
      if (r === v.r1) page.line(xs[c]!, ys[r + 1]!, xs[c + 1]!, ys[r + 1]!, s);
    }
  }
  for (const j of jobs) {
    const { cell } = j;
    if (!cell.text) continue;
    const f = cell.format;
    const align = f.align ?? (cell.numeric ? 'right' : 'left');
    let blocks = cellBlocks(cell);
    let width = j.w - PAD * 2 - f.indent;
    let x = j.x + PAD + (align === 'right' ? 0 : f.indent);
    let clip = false;
    if (!f.wrap && !cell.text.includes('\n')) {
      const natural = blocks[0]!.inlines.reduce((n, i) => n + (i.kind === 'text' ? page.measure(i.text, i.style).width : 0), 0);
      if (natural > width) {
        if (cell.numeric || f.shrink || j.merged) {
          // A number is never cut: it becomes smaller instead
          const k = Math.max(0.3, width / natural) * 0.995;
          if (cell.numeric || f.shrink) blocks = cellBlocks({ ...cell, format: { ...f, style: { ...f.style, size: f.style.size * k } }, ...(cell.runs ? { runs: cell.runs.map((r) => ({ ...r, style: { ...r.style, size: r.style.size * k } })) } : {}) });
          else clip = true;
        } else {
          // Long text runs over the empty cells beside it, like on screen
          const free = (c: number) => c >= v.c0 && c <= v.c1 && !g.cells[j.r]?.get(c)?.text && !cover.has(`${j.r},${c}`);
          let [a, b] = [j.c, j.c];
          if (align !== 'right') while (free(b + 1) && xs[b + 1]! - j.x < natural + PAD * 2) b++;
          if (align === 'right' || align === 'center') while (free(a - 1) && j.x + j.w - xs[a]! < natural + PAD * 2) a--;
          const [left, right] = [xs[a]!, xs[b + 1]!];
          if (align === 'left' || align === 'justify') width = right - x - PAD;
          else if (align === 'right') [x, width] = [left + PAD, j.x + j.w - left - PAD * 2 - f.indent];
          else {
            const half = Math.min(j.x + j.w / 2 - left, right - j.x - j.w / 2);
            [x, width] = [j.x + j.w / 2 - half, half * 2];
          }
          clip = natural > width;
        }
        if (clip) {
          page.save();
          page.clipRect(x - 1, j.y, width + 2, j.h);
          [x, width] = align === 'right' ? [x + width - natural - 2, natural + 2] : align === 'center' ? [x + width / 2 - natural / 2 - 1, natural + 2] : [x, natural + 2];
        }
      }
    }
    const list = layoutBlocks(blocks, Math.max(4, width), env);
    const h = stackHeight(list);
    const y = f.vertical === 'top' ? j.y + 1 : f.vertical === 'middle' ? j.y + (j.h - h) / 2 : j.y + j.h - h - 0.5;
    drawStack(page, list, x, h > j.h && f.wrap ? j.y : y);
    if (clip) page.restore();
  }
  for (const j of jobs) {
    const b = j.cell.format.borders;
    // The far borders of a merged area are stored in its last cells
    const right = j.merged ? (g.cells[j.r]?.get(cover.get(`${j.r},${j.c}`)!.c2)?.format.borders.right ?? b.right) : b.right;
    const bottom = j.merged ? (g.cells[cover.get(`${j.r},${j.c}`)!.r2]?.get(j.c)?.format.borders.bottom ?? b.bottom) : b.bottom;
    if (b.top) page.line(j.x, j.y, j.x + j.w, j.y, b.top);
    if (bottom) page.line(j.x, j.y + j.h, j.x + j.w, j.y + j.h, bottom);
    if (b.left) page.line(j.x, j.y, j.x, j.y + j.h, b.left);
    if (right) page.line(j.x + j.w, j.y, j.x + j.w, j.y + j.h, right);
  }
}

/** Numbers the pages when there is more than one */
export function numberPages(b: PdfBuilder): void {
  if (b.sheets.length < 2) return;
  const style = { font: 'Arial', size: 8, color: '666666' };
  b.sheets.forEach((s, i) => {
    const m = s.measure(`${i + 1} / ${b.sheets.length}`, style);
    s.text(m.chunks, (s.width - m.width) / 2, s.height - 20, style, 8);
  });
}

export async function xlsxToPdf(bytes: Uint8Array, name: string, o: SheetOptions, locale: SupportedLocale, services: Services, tr: Tr): Promise<PdfResult & { sheets: number }> {
  const b = await PdfBuilder.create(services, '');
  const reader = new XlsxReader(OfficePackage.open(bytes, name), b.pictures, locale, services.tick);
  const { grids, hidden } = await reader.read();
  if (grids.length === 0) throw new OfficeError('El libro no tiene hojas con datos.', 'The workbook has no sheets with data.');
  const { tiny } = await drawGrids(b, grids, o);
  numberPages(b);
  const warnings: string[] = [];
  if (reader.charts) warnings.push(tr('Los gráficos no se convierten.', 'Charts are not converted.'));
  if (hidden) warnings.push(tr(`Se omitieron ${hidden} hoja(s) ocultas.`, `${hidden} hidden sheet(s) were left out.`));
  if (tiny) warnings.push(tr('Hay hojas muy anchas y su letra sale pequeña. Desactiva "Ajustar al ancho" para repartirlas en varias páginas.', 'Some sheets are very wide and their text is small. Turn off "Fit to width" to spread them over several pages.'));
  return { ...(await b.finish(tr, warnings)), sheets: grids.length };
}

/** A plain table (CSV) as a sheet with a repeated heading */
export function tableGrid(name: string, table: string[][], measure: (text: string, bold: boolean) => number): Grid {
  const count = Math.max(...table.map((r) => r.length), 1);
  const style: TextStyle = { font: 'Arial', size: 9, color: '000000' };
  const numberLike = (t: string) => /^\s*-?[$€]?\s?-?[\d.,]+\s?%?\s*$/.test(t) && /\d/.test(t);
  const columns = Array.from({ length: count }, (_, c) => Math.min(220, Math.max(28, ...table.slice(0, 500).map((r, i) => measure(r[c] ?? '', i === 0) + 9))));
  const format = (head: boolean): CellFormat => ({ style: head ? { ...style, bold: true } : style, ...(head ? { fill: 'e8edf5' } : {}), borders: {}, format: 'General', vertical: 'middle', wrap: true, shrink: false, indent: 0 });
  const cells = table.map((row, r) => new Map(row.flatMap((text, c) => (text ? [[c, { text, numeric: r > 0 && numberLike(text), format: format(r === 0) }] as const] : r === 0 ? [[c, { text, numeric: false, format: format(true) }] as const] : []))));
  return { name, columns, rows: table.map(() => 15), cells, merges: [], pictures: [], lines: true, repeat: [0, 0] };
}
