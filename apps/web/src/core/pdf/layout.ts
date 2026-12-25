import { fontInfo } from '@/core/office/fonts';
import type { Box } from '@/core/office/shapes';
import type { FillArea, Glyph, PageContent, Rule } from './content';
import { buildSegments, sameStyle, textOfSegment, turnedText, type Segment, type Span, type Style } from './lines';

export interface TextBlock {
  kind: 'text';
  spans: Span[];
  align: 'left' | 'center' | 'right' | 'justify';
  /** Distances from the edges of the region that holds it */
  left: number;
  right: number;
  first: number;
  /** Baseline to baseline */
  pitch: number;
  size: number;
  before: number;
  bullet?: string;
  tabs: Array<{ at: number; align: 'left' | 'right' }>;
  back?: string;
  /** Written over a drawing or a picture */
  over?: boolean;
  box: Box;
  ops: number[];
  lines: number;
}
export interface PictureBlock {
  kind: 'picture';
  box: Box;
  left: number;
  before: number;
  align: 'left' | 'center' | 'right';
  /** How many pixels per point the original has */
  density: number;
}
export interface TableCell {
  col: number;
  span: number;
  rows: number;
  blocks: PageBlock[];
  fill?: string;
  borders: { top?: Line; right?: Line; bottom?: Line; left?: Line };
  middle: boolean;
}
export interface Line {
  color: string;
  width: number;
}
export interface TableBlock {
  kind: 'table';
  columns: number[];
  rows: Array<{ height: number; cells: TableCell[] }>;
  box: Box;
  left: number;
  before: number;
  /** Only arranges content side by side; it is not a real table */
  layout: boolean;
  /** Space between the sides of a cell and its text */
  pad: number;
}
export interface ColumnsBlock {
  kind: 'columns';
  columns: Array<{ x: number; width: number; blocks: PageBlock[] }>;
  box: Box;
  before: number;
}
export type PageBlock = TextBlock | PictureBlock | TableBlock | ColumnsBlock;

export interface PageLayout {
  width: number;
  height: number;
  /** Where the content starts and ends */
  area: Box;
  blocks: PageBlock[];
  /** Pictures that sit behind the text */
  behind: Array<Box & { density: number }>;
  rotated: string[];
  /** Text inside a shape, which keeps its place on the page */
  floats: Array<{ box: Box; blocks: PageBlock[] }>;
  /** No usable text: a scan or a drawing */
  scanned: boolean;
  /** Drawings whose labels belong to the picture */
  charts: Box[];
  /** The text is an invisible layer over a scanned picture */
  recognized: boolean;
}
export interface PageOptions {
  /** Text to leave out, such as repeated headers */
  skip?: (s: Segment) => boolean;
  /** Pieces written separately are cells, even when they are close: better for spreadsheets */
  cells?: boolean;
  /** Side margins shared by all the pages */
  x0?: number;
  x1?: number;
}

interface TableItem {
  kind: 'table';
  x0: number;
  x1: number;
  top: number;
  bottom: number;
  table: TableBlock;
}
interface PictureItem {
  kind: 'picture';
  x0: number;
  x1: number;
  top: number;
  bottom: number;
  density: number;
}
type Item = Segment | TableItem | PictureItem;

const median = (list: number[]): number => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;
const inside = (b: Box, x: number, y: number, slack = 0) => x >= b.x - slack && x <= b.x + b.w + slack && y >= b.y - slack && y <= b.y + b.h + slack;

// ---- Tables drawn with lines ---------------------------------------------------------------------

/** Joins pieces of the same line and gives nearby lines the same position */
function mergeRules(rules: Rule[], horizontal: boolean): Rule[] {
  const list = rules.filter((r) => r.horizontal === horizontal).sort((a, b) => a.at - b.at || a.from - b.from);
  const out: Rule[] = [];
  for (const r of list) {
    const twin = out.find((o) => Math.abs(o.at - r.at) < 2 && r.from < o.to + 3 && r.to > o.from - 3);
    if (twin) {
      twin.from = Math.min(twin.from, r.from);
      twin.to = Math.max(twin.to, r.to);
      twin.width = Math.max(twin.width, r.width);
    } else out.push({ ...r });
  }
  return out;
}
const snap = (values: number[]): number[] => {
  const out: number[] = [];
  for (const v of [...values].sort((a, b) => a - b)) if (!out.length || v - out[out.length - 1]! > 3.5) out.push(v);
  return out;
};

interface Grid {
  box: Box;
  xs: number[];
  ys: number[];
  h: Rule[];
  v: Rule[];
}
function findGrids(c: PageContent): Grid[] {
  const h = mergeRules(c.rules, true);
  const v = mergeRules(c.rules, false);
  const all = [...h, ...v];
  const group = all.map((_, i) => i);
  const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i]!)));
  h.forEach((a, i) =>
    v.forEach((b, j) => {
      if (b.at > a.from - 3 && b.at < a.to + 3 && a.at > b.from - 3 && a.at < b.to + 3) group[root(i)] = root(h.length + j);
    })
  );
  const sets = new Map<number, Rule[]>();
  all.forEach((r, i) => sets.set(root(i), [...(sets.get(root(i)) ?? []), r]));
  const grids: Grid[] = [];
  for (const set of sets.values()) {
    const [hs, vs] = [set.filter((r) => r.horizontal), set.filter((r) => !r.horizontal)];
    if (hs.length < 2 || vs.length < 1) continue;
    const xs = snap([...vs.map((r) => r.at), Math.min(...hs.map((r) => r.from)), Math.max(...hs.map((r) => r.to))]);
    const ys = snap([...hs.map((r) => r.at), Math.min(...vs.map((r) => r.from)), Math.max(...vs.map((r) => r.to))]);
    if (xs.length < 2 || ys.length < 2 || (xs.length === 2 && ys.length === 2)) continue;
    const box = { x: xs[0]!, y: ys[0]!, w: xs[xs.length - 1]! - xs[0]!, h: ys[ys.length - 1]! - ys[0]! };
    if (box.w < 30 || box.h < 10) continue;
    grids.push({ box, xs, ys, h: hs, v: vs });
  }
  // A table inside a cell of another one is read as part of that cell
  return grids.sort((a, b) => b.box.w * b.box.h - a.box.w * a.box.h).filter((g, i, list) => !list.slice(0, i).some((o) => inside(o.box, g.box.x + g.box.w / 2, g.box.y + g.box.h / 2)));
}

function readGrid(g: Grid, c: PageContent, glyphs: Glyph[], pictures: PictureItem[]): TableBlock | null {
  const [cols, rows] = [g.xs.length - 1, g.ys.length - 1];
  const vertical = (x: number, y: number) => g.v.find((r) => Math.abs(r.at - x) < 3.5 && r.from < y && r.to > y);
  const horizontal = (y: number, x: number) => g.h.find((r) => Math.abs(r.at - y) < 3.5 && r.from < x && r.to > x);
  const midX = (i: number) => (g.xs[i]! + g.xs[i + 1]!) / 2;
  const midY = (j: number) => (g.ys[j]! + g.ys[j + 1]!) / 2;
  const owner = Array.from({ length: rows }, () => Array<number>(cols).fill(-1));
  const cells: Array<{ c0: number; c1: number; r0: number; r1: number }> = [];
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      if (owner[r]![k]! >= 0) continue;
      let [c1, r1] = [k, r];
      while (c1 + 1 < cols && owner[r]![c1 + 1]! < 0 && !vertical(g.xs[c1 + 1]!, midY(r))) c1++;
      const open = (row: number) => Array.from({ length: c1 - k + 1 }, (_, i) => k + i).every((i) => owner[row]![i]! < 0 && !horizontal(g.ys[row]!, midX(i)) && (i === c1 || !vertical(g.xs[i + 1]!, midY(row))));
      while (r1 + 1 < rows && open(r1 + 1)) r1++;
      for (let y = r; y <= r1; y++) for (let x = k; x <= c1; x++) owner[y]![x] = cells.length;
      cells.push({ c0: k, c1, r0: r, r1 });
    }
  }
  if (cells.length < 2) return null;
  const line = (r: Rule | undefined): Line | undefined => (r ? { color: r.color, width: Math.min(3, Math.max(0.5, r.width)) } : undefined);
  const boxes = cells.map((q): Box => ({ x: g.xs[q.c0]!, y: g.ys[q.r0]!, w: g.xs[q.c1 + 1]! - g.xs[q.c0]!, h: g.ys[q.r1 + 1]! - g.ys[q.r0]! }));
  const inner = boxes.map((box) => {
    const own = glyphs.filter((x) => inside(box, (x.x0 + x.x1) / 2, x.y - x.size * 0.3));
    return buildSegments(own, c.rules, []);
  });
  const sides = inner.flatMap((list, i) => list.flatMap((s) => [s.x0 - boxes[i]!.x, boxes[i]!.x + boxes[i]!.w - s.x1]));
  const pad = Math.min(5.4, Math.max(0, Math.min(...sides)));
  const out: TableBlock = { kind: 'table', pad, columns: g.xs.slice(1).map((x, i) => x - g.xs[i]!), rows: g.ys.slice(1).map((y, i) => ({ height: y - g.ys[i]!, cells: [] })), box: g.box, left: 0, before: 0, layout: false };
  for (const [n, q] of cells.entries()) {
    const box = boxes[n]!;
    const fill = backgroundOf(box, c.fills);
    const items: Item[] = [...inner[n]!, ...pictures.filter((p) => inside(box, (p.x0 + p.x1) / 2, (p.top + p.bottom) / 2))];
    const blocks = arrange(items, { x0: box.x + pad, x1: box.x + box.w - pad, top: box.y }, c.rules, 1);
    for (const b of blocks) {
      if (b.kind !== 'text' || b.lines > 1 || b.align !== 'left' || b.tabs.length || b.bullet) continue;
      const [before, after] = [b.box.x - box.x, box.x + box.w - b.box.x - b.box.w];
      if (after < 7 && before > after + 7) Object.assign(b, { align: 'right', left: 0, first: 0 });
      if (q.r0 === q.r1 && blocks.length === 1) b.pitch = Math.min(b.pitch, box.h - 0.8);
    }
    const [top, bottom] = items.length ? [Math.min(...items.map((i) => i.top)) - box.y, box.y + box.h - Math.max(...items.map((i) => i.bottom))] : [0, 0];
    const borders = { top: line(horizontal(g.ys[q.r0]!, midX(q.c0))), bottom: line(horizontal(g.ys[q.r1 + 1]!, midX(q.c0))), left: line(vertical(g.xs[q.c0]!, midY(q.r0))), right: line(vertical(g.xs[q.c1 + 1]!, midY(q.r0))) };
    if (blocks[0]) blocks[0].before = 0;
    out.rows[q.r0]!.cells.push({ col: q.c0, span: q.c1 - q.c0 + 1, rows: q.r1 - q.r0 + 1, blocks, borders, middle: top > 4 && Math.abs(top - bottom) < Math.max(4, box.h * 0.15), ...(fill ? { fill } : {}) });
  }
  return out;
}
function backgroundOf(box: Box, fills: FillArea[]): string | undefined {
  const [cx, cy] = [box.x + box.w / 2, box.y + box.h / 2];
  const hit = fills.filter((f) => inside(f, cx, cy) && f.w > box.w * 0.6 && f.h > box.h * 0.5).pop();
  return hit && hit.color !== 'ffffff' ? hit.color : undefined;
}

// ---- Tables with bands or lines between rows, without vertical lines ------------------------------

interface Bands {
  x0: number;
  x1: number;
  ys: number[];
}
/** Stacked lines and coloured strips of the same width: they say where each row starts and ends */
function findBands(c: PageContent): Bands[] {
  const strips: Array<{ from: number; to: number; at: number; end: number; color: string }> = [];
  for (const f of [...c.fills].sort((a, b) => a.y - b.y || a.x - b.x)) {
    if (f.h < 6 || f.h > 120) continue;
    const near = strips.find((s) => Math.abs(s.at - f.y) < 1 && Math.abs(s.end - f.y - f.h) < 1 && s.color === f.color && f.x < s.to + 2 && f.x + f.w > s.from - 2);
    if (near) [near.from, near.to] = [Math.min(near.from, f.x), Math.max(near.to, f.x + f.w)];
    else strips.push({ from: f.x, to: f.x + f.w, at: f.y, end: f.y + f.h, color: f.color });
  }
  const edges = [...mergeRules(c.rules, true).map((r) => ({ from: r.from, to: r.to, at: r.at })), ...strips.flatMap((s) => [{ from: s.from, to: s.to, at: s.at }, { from: s.from, to: s.to, at: s.end }])];
  const out: Bands[] = [];
  for (const e of edges) {
    if (e.to - e.from < 80) continue;
    const same = out.find((b) => Math.abs(b.x0 - e.from) < 3 && Math.abs(b.x1 - e.to) < 3);
    if (same) same.ys.push(e.at);
    else out.push({ x0: e.from, x1: e.to, ys: [e.at] });
  }
  return out.map((b) => ({ ...b, ys: snap(b.ys) })).filter((b) => b.ys.length >= 3);
}
function readBands(b: Bands, list: Segment[], region: Region, rules: Rule[]): Array<{ table: TableBlock; used: Segment[] }> {
  const own = list.filter((s) => s.x0 > b.x0 - 3 && s.x1 < b.x1 + 3);
  const parts = b.ys.slice(1).map((end, i) => ({ top: b.ys[i]!, bottom: end, items: own.filter((s) => (s.top + s.bottom) / 2 > b.ys[i]! && (s.top + s.bottom) / 2 < end) }));
  const out: Array<{ table: TableBlock; used: Segment[] }> = [];
  let run: typeof parts = [];
  const flush = () => {
    const all = run.flatMap((p) => p.items);
    const em = median(all.map((s) => s.size));
    const least = em * (region.cells ? 0.12 : 0.38);
    const gaps = run.reduce<Gap[]>((g, p) => crossGaps(g, freeSpace(p.items), least), [[-Infinity, Infinity]]).filter((g) => Number.isFinite(g[0]) && Number.isFinite(g[1]));
    const done = run;
    run = [];
    if (done.length < 2 || !gaps.length) return;
    const edges = [-Infinity, ...gaps.map((g) => (g[0] + g[1]) / 2), Infinity];
    const column = (s: Segment) => edges.findIndex((e, k) => k > 0 && (s.x0 + s.x1) / 2 < e) - 1;
    const filled = done.map((p) => new Set(p.items.map(column)).size);
    if (filled.filter((n) => n >= 2).length < Math.max(2, done.length * 0.6)) return;
    // Several complete rows between two lines: the lines only frame the table
    if (done.some((p) => toRows(p.items).filter((r) => new Set((r.items as Segment[]).map(column)).size > gaps.length / 2 && (r.items as Segment[]).some((s) => column(s) === 0)).length > 1)) return;
    const rows = done.flatMap((p) => toRows(p.items));
    const columns = edges.slice(1).map((_, k) => rows.map((r) => (r.items as Segment[]).filter((s) => column(s) === k)));
    let at = 0;
    const groups = done.map((p) => toRows(p.items).map(() => at++));
    const starts = [b.x0, ...gaps.map((g) => g[1] - Math.min(5, (g[1] - g[0]) / 2))];
    const widths = starts.map((s, k) => (starts[k + 1] ?? b.x1) - s);
    const ys = [...done.map((p) => p.top), done[done.length - 1]!.bottom];
    const table = alignedTable(rows, columns, widths, { x: b.x0, y: ys[0]!, w: b.x1 - b.x0, h: ys[ys.length - 1]! - ys[0]! }, region, rules, { groups, ys });
    out.push({ table, used: all });
  };
  for (const p of parts) {
    if (!p.items.length && p.bottom - p.top < 8) continue;
    if (!p.items.length || p.bottom - p.top > 130) flush();
    else run.push(p);
  }
  flush();
  return out;
}

// ---- Reading order -------------------------------------------------------------------------------

interface Region {
  /** For spreadsheets: narrower gaps separate columns */
  cells?: boolean;
  /** One of several things side by side */
  narrow?: boolean;
  x0: number;
  x1: number;
  top: number;
}
interface Row {
  items: Item[];
  top: number;
  bottom: number;
}
const core = (i: Item): [number, number] => (i.kind === 'text' ? [i.base - i.size * 0.62, i.base] : [i.top, i.bottom]);

function toRows(items: Item[]): Row[] {
  const rows: Array<Row & { core: [number, number] }> = [];
  for (const i of [...items].sort((a, b) => core(a)[0] - core(b)[0])) {
    const [a, b] = core(i);
    const row = rows.slice(-3).find((r) => Math.min(r.core[1], b) - Math.max(r.core[0], a) > 0.35 * Math.min(r.core[1] - r.core[0], b - a));
    if (row) {
      row.items.push(i);
      row.core = [Math.min(row.core[0], a), Math.max(row.core[1], b)];
      row.top = Math.min(row.top, i.top);
      row.bottom = Math.max(row.bottom, i.bottom);
    } else rows.push({ items: [i], core: [a, b], top: i.top, bottom: i.bottom });
  }
  for (const r of rows) r.items.sort((a, b) => a.x0 - b.x0);
  return rows.sort((a, b) => a.core[0] - b.core[0]);
}

type Gap = [number, number];
/** White space of a row, with everything beyond its ends */
function freeSpace(items: Item[]): Gap[] {
  const out: Gap[] = [];
  let at = -Infinity;
  for (const i of [...items].sort((a, b) => a.x0 - b.x0)) {
    if (i.x0 > at) out.push([at, i.x0]);
    at = Math.max(at, i.x1);
  }
  return [...out, [at, Infinity]];
}
const crossGaps = (a: Gap[], b: Gap[], least: number): Gap[] =>
  a.flatMap((x) => b.flatMap((y): Gap[] => {
    const g: Gap = [Math.max(x[0], y[0]), Math.min(x[1], y[1])];
    return g[1] - g[0] >= least ? [g] : [];
  }));

function arrange(items: Item[], region: Region, rules: Rule[], depth: number): PageBlock[] {
  if (!items.length) return [];
  const rows = toRows(items);
  const out: PageBlock[] = [];
  let bottom = region.top;
  let waiting: Row[] = [];
  const flush = () => {
    if (!waiting.length) return;
    out.push(...stack(waiting, region, bottom));
    bottom = waiting[waiting.length - 1]!.bottom;
    waiting = [];
  };
  const em = median(items.flatMap((i) => (i.kind === 'text' ? [i.size] : []))) || 10;
  for (let i = 0; i < rows.length; ) {
    const row = rows[i]!;
    const [x0, x1] = [Math.min(...row.items.map((q) => q.x0)), Math.max(...row.items.map((q) => q.x1))];
    let gaps = freeSpace(row.items).filter((g) => g[0] >= x0 && g[1] <= x1 && g[1] - g[0] > em * (region.cells ? 0.12 : 0.38));
    if (!gaps.length || depth > 5) {
      waiting.push(row);
      i++;
      continue;
    }
    let end = i + 1;
    while (end < rows.length) {
      const next = rows[end]!;
      const shared = crossGaps(gaps, freeSpace(next.items), em * (region.cells ? 0.1 : 0.36));
      const apart = next.top - rows[end - 1]!.bottom;
      const both = next.items.some((q) => q.x0 >= (shared[0]?.[1] ?? 0) - 1);
      // The left column of a text can go on after the right one ends
      const prose = !both && end - i >= 4 && next.items.every((q) => q.kind === 'text' && Math.abs(q.x0 - x0) < em * 2 && q.x1 - q.x0 > (shared[0]![0] - x0) * 0.6 && textOfSegment(q).split(/\s+/).length > 3);
      if (!shared.length || apart > em * (both ? 3.2 : prose ? 2.6 : 1.1)) break;
      // Text on one side only, that is not aligned with a column, belongs to what follows
      if (!both && next.items[0]!.x1 > shared[0]![0] + 0.5) break;
      gaps = shared;
      end++;
    }
    const oneSided = (r: Row) => r.items.every((q) => q.x1 <= gaps[0]![0] + 1);
    const leftTops = rows.slice(i, end).flatMap((r) => (r.items[0]!.x1 <= gaps[0]![0] + 1 ? [r.items[0]!.top] : []));
    const pitch = median(leftTops.slice(1).map((t, k) => t - leftTops[k]!)) || em * 1.2;
    while (end < rows.length && end > i + 1 && oneSided(rows[end - 1]!) && rows[end - 1]!.top - rows[end - 2]!.top > pitch * 1.35) end--;
    const group = rows.slice(i, end);
    const made = side(group, gaps, region, rules, depth, bottom);
    if (made) {
      // A heading can be glued to the first row of a table only by position
      flush();
      made.before = Math.max(0, group[0]!.top - bottom);
      out.push(made);
      bottom = Math.max(...group.map((r) => r.bottom));
    } else waiting.push(...group);
    i = end;
  }
  flush();
  return out;
}

/** Decides what a group of rows with a shared gutter is: a table, newspaper columns or things side by side */
function side(rows: Row[], gaps: Gap[], region: Region, rules: Rule[], depth: number, above: number): PageBlock | null {
  const edges = [-Infinity, ...gaps.map((g) => (g[0] + g[1]) / 2), Infinity];
  const columns = edges.slice(1).map((e, k) => rows.map((r) => r.items.filter((q) => (q.x0 + q.x1) / 2 >= edges[k]! && (q.x0 + q.x1) / 2 < e)));
  const all = rows.flatMap((r) => r.items);
  const text = all.every((q) => q.kind === 'text');
  if (rows.length === 1 && text && all.length === columns.length) return tabbed(rows[0]!, region, above);
  const [x0, x1] = [Math.min(...all.map((q) => q.x0)), Math.max(...all.map((q) => q.x1))];
  const bounds = columns.map((_, k) => ({ x0: k === 0 ? x0 : gaps[k - 1]![1], x1: k === columns.length - 1 ? Math.max(x1, Math.min(region.x1, x1)) : gaps[k]![0] }));
  const box: Box = { x: x0, y: rows[0]!.top, w: x1 - x0, h: Math.max(...rows.map((r) => r.bottom)) - rows[0]!.top };
  const lines = columns.map((c) => c.flat().filter((q): q is Segment => q.kind === 'text'));
  const words = (s: Segment) => textOfSegment(s).split(/\s+/).length;
  const prose = columns.length <= 3 && lines.every((l, k) => l.length >= 4 && median(l.map(words)) >= 4 && median(l.map((s) => s.x1 - s.x0)) > (bounds[k]!.x1 - bounds[k]!.x0) * 0.72);
  const inner = (k: number, list: Item[]) => {
    const blocks = arrange(list, { ...bounds[k]!, top: box.y, cells: region.cells ?? false, narrow: !prose }, rules, depth + 1);
    if (blocks[0] && depth > 0) blocks[0].before = Math.max(0, blocks[0].before);
    return blocks;
  };
  if (prose && depth === 0) return { kind: 'columns', box, before: 0, columns: columns.map((c, k) => ({ x: bounds[k]!.x0, width: bounds[k]!.x1 - bounds[k]!.x0, blocks: inner(k, c.flat()) })) };
  const starts = [region.x0, ...gaps.map((g) => g[1] - Math.min(5, (g[1] - g[0]) / 2))];
  const widths = starts.map((s, k) => (starts[k + 1] ?? Math.max(region.x1, x1 + 3)) - s);
  const shared = rows.filter((_, i) => columns.filter((c) => c[i]!.length > 0).length >= 2).length;
  const tidy = columns.every((c) => c.every((q) => q.length <= 1 && q.every((z) => z.kind === 'text')));
  if (!prose && tidy && rows.length >= 2 && shared >= Math.max(2, rows.length * 0.4)) {
    // The space on its left is not part of the table
    const left = x0 - region.x0 > 12 ? x0 - region.x0 : 0;
    return { ...alignedTable(rows, columns as Segment[][][], [widths[0]! - left, ...widths.slice(1)], box, region, rules), left };
  }
  // Different things next to each other: a borderless table with one row
  return {
    kind: 'table', layout: true, pad: 0, columns: widths, box, left: 0, before: 0,
    rows: [{ height: 0, cells: columns.map((c, k) => ({ col: k, span: 1, rows: 1, blocks: inner(k, c.flat()), borders: {}, middle: false })) }],
  };
}

function alignedTable(rows: Row[], columns: Segment[][][], widths: number[], box: Box, region: Region, rules: Rule[], bands?: { groups: number[][]; ys: number[] }): TableBlock {
  const lines = rules.filter((r) => r.horizontal && r.at > box.y - 8 && r.at < box.y + box.h + 8 && r.to - r.from > box.w * 0.6);
  const between = (i: number) => lines.find((l) => l.at > rows[i - 1]!.bottom - 3 && l.at < rows[i]!.top + 4);
  const steps = rows.slice(1).map((r, i) => r.top - rows[i]!.top);
  const usual = median(steps);
  const ruled = rows.length > 2 && steps.filter((_, i) => between(i + 1)).length >= steps.length * 0.4;
  const groups: number[][] = bands?.groups ?? [];
  if (!bands) rows.forEach((_, i) => {
    const filled = columns.flatMap((c, k) => (c[i]!.length ? [k] : []));
    const last = groups[groups.length - 1];
    // A wrapped cell continues below: fewer columns, and closer than a new row
    const above = last ? columns.flatMap((c, k) => (last.some((j) => c[j]!.length) ? [k] : [])) : [];
    const wraps = last !== undefined && !between(i) && (ruled || (filled.length < above.length && !filled.includes(0) && filled.every((k) => above.includes(k)) && steps[i - 1]! <= usual * 1.05 && steps[i - 1]! < (rows[i]!.bottom - rows[i]!.top) * 1.5));
    if (wraps) last.push(i);
    else groups.push([i]);
  });
  const right = columns.map((c) => {
    const s = c.flat();
    const spread = (v: number[]) => Math.max(...v) - Math.min(...v);
    const [a, b, m] = [spread(s.map((q) => q.x0)), spread(s.map((q) => q.x1)), spread(s.map((q) => (q.x0 + q.x1) / 2))];
    return s.length > 1 && b < 2.5 && a > 4 ? ('right' as const) : s.length > 1 && m < 2.5 && a > 4 && b > 4 ? ('center' as const) : s.length > 2 && b < a * 0.4 && a > 6 ? ('right' as const) : ('left' as const);
  });
  const ys = bands?.ys.slice(0, -1) ?? groups.map((g, i) => (i === 0 ? rows[g[0]!]!.top - 2 : (rows[g[0]! - 1]!.bottom + rows[g[0]!]!.top) / 2));
  const ends = [...ys.slice(1), bands ? bands.ys[bands.ys.length - 1]! : box.y + box.h + 2];
  const ruleAt = (y: number) => line(lines.find((l) => Math.abs(l.at - y) < 3.5));
  const line = (r: Rule | undefined): Line | undefined => (r ? { color: r.color, width: Math.min(3, Math.max(0.5, r.width)) } : undefined);
  return {
    kind: 'table', layout: false, pad: 0, columns: widths, box, left: 0, before: 0,
    rows: groups.map((g, i) => {
      const top = bands ? ruleAt(ys[i]!) : i === 0 ? line(lines.find((l) => l.at < rows[g[0]!]!.top + 4)) : line(between(g[0]!));
      const bottom = bands ? ruleAt(ends[i]!) : i === groups.length - 1 ? line(lines.find((l) => l.at > rows[g[g.length - 1]!]!.bottom - 3)) : line(between(groups[i + 1]![0]!));
      return {
        height: ends[i]! - ys[i]!,
        cells: columns.map((c, k): TableCell => {
          const own = g.flatMap((j) => c[j]!).sort((p, q) => (Math.abs(p.base - q.base) < 1 ? p.x0 - q.x0 : p.base - q.base));
          const back = own.find((s) => s.back)?.back ?? columns.flatMap((q) => g.flatMap((j) => q[j]!)).find((s) => s.back)?.back;
          const blocks = own.length ? paragraphs(own.map((s) => ({ ...s, back: undefined })), { x0: region.x0, x1: region.x1, top: own[0]!.top }, own[0]!.top) : [];
          for (const b of blocks) Object.assign(b, { align: right[k], left: 0, right: 0, first: 0 });
          if (blocks[0]) blocks[0].before = 0;
          const room = bands && own.length ? [Math.min(...own.map((s) => s.top)) - ys[i]!, ends[i]! - Math.max(...own.map((s) => s.bottom))] : [0, 9];
          const middle = room[0]! > 1.5 && Math.abs(room[0]! - room[1]!) < Math.max(4, (ends[i]! - ys[i]!) * 0.15);
          return { col: k, span: 1, rows: 1, blocks, borders: { ...(top ? { top } : {}), ...(bottom ? { bottom } : {}) }, middle, ...(back ? { fill: back } : {}) };
        }),
      };
    }),
  };
}

/** One line with parts far apart: keeps them in place with tab stops */
function tabbed(row: Row, region: Region, above: number): TextBlock {
  const parts = row.items as Segment[];
  const [block] = paragraphs([parts[0]!], region, above);
  const b = block!;
  Object.assign(b, { align: 'left', left: 0, right: 0, first: Math.max(0, parts[0]!.x0 - region.x0) });
  for (const p of parts.slice(1)) {
    const right = region.x1 - p.x1 < 6;
    b.tabs.push(right ? { at: region.x1 - region.x0, align: 'right' } : { at: p.x0 - region.x0, align: 'left' });
    const lead = p.spans[0]!;
    b.spans.push({ ...lead, text: `\t${lead.text}` }, ...p.spans.slice(1));
    b.ops.push(...p.ops);
  }
  b.box = { x: parts[0]!.x0, y: row.top, w: parts[parts.length - 1]!.x1 - parts[0]!.x0, h: row.bottom - row.top };
  return b;
}

/** Content one below the other */
function stack(rows: Row[], region: Region, above: number): PageBlock[] {
  const out: PageBlock[] = [];
  let bottom = above;
  let text: Segment[] = [];
  const flush = () => {
    if (!text.length) return;
    out.push(...paragraphs(text, region, bottom));
    bottom = text[text.length - 1]!.bottom;
    text = [];
  };
  for (const r of rows) {
    const segments = r.items.filter((i): i is Segment => i.kind === 'text');
    const others = r.items.filter((i): i is TableItem | PictureItem => i.kind !== 'text');
    if (segments.length) text.push(join(segments));
    for (const o of others) {
      flush();
      const before = Math.max(0, o.top - bottom);
      if (o.kind === 'table') out.push({ ...o.table, left: o.x0 - region.x0, before });
      else {
        const [l, w] = [o.x0 - region.x0, region.x1 - o.x1];
        out.push({ kind: 'picture', box: { x: o.x0, y: o.top, w: o.x1 - o.x0, h: o.bottom - o.top }, left: Math.max(0, l), before, align: l > 12 && Math.abs(l - w) < 12 ? 'center' : l > 40 && w < 6 ? 'right' : 'left', density: o.density });
      }
      bottom = o.bottom;
    }
  }
  flush();
  return out;
}
/** Parts of a justified line whose spaces are very wide */
function join(list: Segment[]): Segment {
  if (list.length === 1) return list[0]!;
  const spans = list.flatMap((s, i) => (i ? [{ ...s.spans[0]!, text: ` ${s.spans[0]!.text}` }, ...s.spans.slice(1)] : s.spans));
  return { ...list[0]!, spans, x1: Math.max(...list.map((s) => s.x1)), top: Math.min(...list.map((s) => s.top)), bottom: Math.max(...list.map((s) => s.bottom)), size: Math.max(...list.map((s) => s.size)), ops: list.flatMap((s) => s.ops) };
}

const lineHeight = (font: string): number => fontInfo(font).ascent + fontInfo(font).descent;
const AMOUNT = /^[$€£(+-]*\s?\d[\d.,]*\s?[%)]?$/;
const BULLET = /^\s*([•●○◦▪■□▫◆◇➢➔→✓✔❖*–—-])\s+(?=\S)/;
const NUMBER = /^\s*((?:\d{1,3}(?:\.\d{1,3})*[.)]?|[a-zA-Z][.)]|[ivxIVX]{1,5}[.)])(?:-)?)\s+(?=\S)/;

export function paragraphs(lines: Segment[], region: Region, above: number): TextBlock[] {
  const groups: Segment[][] = [];
  const width = region.x1 - region.x0;
  const right = Math.max(...lines.map((l) => l.x1));
  const centred = (l: Segment) => Math.abs((l.x0 + l.x1) / 2 - (region.x0 + region.x1) / 2) < Math.max(2.5, width * 0.012) && l.x0 - region.x0 > l.size;
  lines.forEach((line, i) => {
    const prev = lines[i - 1];
    const group = groups[groups.length - 1];
    if (!prev || !group) {
      groups.push([line]);
      return;
    }
    const step = line.base - prev.base;
    const word = /^\S+/.exec(textOfSegment(line).trim())?.[0] ?? '';
    const room = (word.length / Math.max(1, textOfSegment(line).trim().length)) * (line.x1 - line.x0) + line.size * 0.35;
    const both = centred(prev) && centred(line);
    const flushRight = Math.abs(prev.x1 - line.x1) < 1.5 && Math.abs(prev.x0 - line.x0) > 3 && line.x0 - region.x0 > width * 0.3;
    const ended = !both && !flushRight && prev.x1 + room < Math.min(right, region.x1) - 1;
    // With double spacing the lines are as far apart as two paragraphs: only the wording tells
    const after = lines[i + 1];
    const even = after !== undefined && Math.abs(after.base - line.base - step) < 0.6;
    const capital = /^\s*[\p{Lu}¿¡"“«]/u.test(textOfSegment(line));
    const flows = !ended && !(!even && /[.:;!?]["”»)]?\s*$/.test(textOfSegment(prev)) && capital);
    // Short lines of an address or a list of data were separated on purpose
    const [wordsBefore, wordsHere] = [prev, line].map((s) => textOfSegment(s).trim().split(/\s+/).length);
    const data = /^\s*\p{Lu}[\p{L}. ]{0,22}:(\s|$)/u.test(textOfSegment(line)) || (region.narrow === true && capital && line.size < 13 && wordsBefore! <= 5 && wordsHere! <= 5 && /^\s*[\p{Lu}\d]/u.test(textOfSegment(prev)));
    const isAmount = [prev, line].map((s) => AMOUNT.test(textOfSegment(s).trim()));
    const amounts = region.cells ? isAmount[0] || isAmount[1] : isAmount[0] && isAmount[1];
    const usual = group.length > 1 ? group[1]!.base - group[0]!.base : Math.max(prev.size, line.size) * (capital && !even ? 1.2 : flows ? 2.3 : 1.75);
    const marked = BULLET.test(textOfSegment(line)) || (NUMBER.test(textOfSegment(line)) && (ended || line.x0 <= group[0]!.x0 + 1));
    const look = (s: Segment) => s.spans.every((x) => x.style.bold || !x.text.trim());
    const indented = group.length > 1 && line.x0 > group[group.length - 1]!.x0 + line.size * 0.7;
    const fresh = Math.abs(line.size - prev.size) > prev.size * 0.12 || step > usual * 1.22 || step < 0 || amounts || data || ended || marked || (indented && !both && !flushRight) || (look(prev) !== look(line) && (look(prev) ? ended || centred(prev) || group.length === 1 : false)) || prev.back !== line.back;
    if (fresh) groups.push([line]);
    else group.push(line);
  });
  let last = above;
  let previous: { base: number; bottom: number } | null = null;
  return groups.map((g): TextBlock => {
    const head = g[0]!;
    const size = median(g.map((l) => l.size));
    const pitch = g.length > 1 ? median(g.slice(1).map((l, i) => l.base - g[i]!.base)) : size * lineHeight(head.spans[0]!.style.font);
    const spans: Span[] = [];
    g.forEach((l, i) => {
      l.spans.forEach((s, k) => {
        let text = s.text;
        if (i && k === 0) {
          const tail = spans[spans.length - 1]!;
          // A word cut at the end of the line is put back together
          if (/\p{L}-$/u.test(tail.text) && /^\p{Ll}/u.test(text)) tail.text = tail.text.slice(0, -1);
          else if (!/\s$/.test(tail.text)) text = ` ${text}`;
        }
        const prev = spans[spans.length - 1];
        if (prev && sameStyle(prev.style, s.style)) prev.text += text;
        else spans.push({ text, style: s.style });
      });
    });
    spans[0]!.text = spans[0]!.text.trimStart();
    const [x0, x1] = [Math.min(...g.map((l) => l.x0)), Math.max(...g.map((l) => l.x1))];
    const body = g.length > 1 ? median(g.slice(1).map((l) => l.x0)) : head.x0;
    let align: TextBlock['align'] = 'left';
    const near = (v: number[]) => Math.max(...v) - Math.min(...v) < 1.8;
    const middle = g.every((l) => Math.abs((l.x0 + l.x1) / 2 - (region.x0 + region.x1) / 2) < Math.max(3, width * 0.015));
    if (middle && (g.length === 1 ? head.x0 - region.x0 > size * 1.5 : !near(g.map((l) => l.x0)))) align = 'center';
    else if (region.x1 - x1 < 3 && (g.length === 1 ? head.x0 - region.x0 > width * 0.35 : near(g.map((l) => l.x1)) && !near(g.map((l) => l.x0)) && head.x0 - region.x0 > width * 0.2)) align = 'right';
    else if (g.length > 2 && near(g.slice(0, -1).map((l) => l.x1))) align = 'justify';
    const text = textOfSegment(head);
    const bullet = BULLET.exec(text);
    const number = bullet ? null : NUMBER.exec(text);
    const out: TextBlock = {
      kind: 'text', spans, align, left: Math.max(0, (align === 'left' || align === 'justify' ? body : region.x0) - region.x0), right: align === 'justify' ? Math.max(0, region.x1 - x1) : 0,
      first: align === 'left' || align === 'justify' ? head.x0 - body : 0, pitch, size, tabs: [], lines: g.length,
      before: Math.max(0, previous ? head.base - previous.base - pitch : head.top - last), box: { x: x0, y: head.top, w: x1 - x0, h: g[g.length - 1]!.bottom - head.top }, ops: g.flatMap((l) => l.ops), ...(head.back ? { back: head.back } : {}),
    };
    if ((bullet || number) && (align === 'left' || align === 'justify')) {
      const mark = (bullet ?? number)!;
      // The text after the mark hangs from its own position
      const hang = g.length > 1 && body > head.x0 + 3 ? body - head.x0 : Math.max(size * 0.6, Math.min((head.second ?? head.x0 + size * 1.5) - head.x0, 72));
      out.left = head.x0 - region.x0 + hang;
      out.first = -hang;
      stripStart(spans, mark[0].length);
      if (bullet) out.bullet = mark[1]!;
      else {
        const lead = spans[0]!;
        spans.unshift({ text: `${mark[1]}\t`, style: { ...lead.style, underline: false } });
        out.tabs = [{ at: out.left, align: 'left' }];
      }
    }
    last = out.box.y + out.box.h;
    previous = { base: g[g.length - 1]!.base, bottom: last };
    return out;
  });
}
function stripStart(spans: Span[], count: number): void {
  let left = count;
  while (left > 0 && spans.length) {
    const s = spans[0]!;
    if (s.text.length > left || spans.length === 1) {
      s.text = s.text.slice(left);
      return;
    }
    left -= s.text.length;
    spans.shift();
  }
}

// ---- Whole page ----------------------------------------------------------------------------------

/** Curves and diagonals that are close together form one drawing */
function drawings(c: PageContent): Array<Box & { parts: number }> {
  const out: Array<Box & { parts: number }> = [];
  const list = c.strokes.filter((s) => s.w < c.width * 0.95 || s.h < c.height * 0.95);
  if (list.length > 6000) return out;
  for (const s of list) {
    let box = { ...s, parts: 1 };
    for (let i = out.length - 1; i >= 0; i--) {
      const o = out[i]!;
      if (o.x > box.x + box.w + 6 || o.x + o.w < box.x - 6 || o.y > box.y + box.h + 6 || o.y + o.h < box.y - 6) continue;
      const [x, y] = [Math.min(o.x, box.x), Math.min(o.y, box.y)];
      box = { x, y, w: Math.max(o.x + o.w, box.x + box.w) - x, h: Math.max(o.y + o.h, box.y + box.h) - y, parts: o.parts + box.parts };
      out.splice(i, 1);
    }
    out.push(box);
  }
  return joinSeries(out);
}
/** Bars that stand on the same line are one chart */
function joinSeries(list: Array<Box & { parts: number }>): Array<Box & { parts: number }> {
  const out: Array<Box & { parts: number }> = [];
  const left = list.sort((a, b) => a.x - b.x);
  while (left.length) {
    const head = left.shift()!;
    const set = [head];
    for (let i = 0; i < left.length; i++) {
      const [b, last] = [left[i]!, set[set.length - 1]!];
      if (head.w < 5 || Math.abs(b.y + b.h - head.y - head.h) > 1.5 || Math.abs(b.w - head.w) > 1.5 || b.x - last.x - last.w > head.w * 2.5) continue;
      set.push(...left.splice(i--, 1));
    }
    if (set.length < 3) {
      out.push(head);
      left.unshift(...set.slice(1));
      continue;
    }
    const [x, y] = [head.x, Math.min(...set.map((b) => b.y))];
    out.push({ x, y, w: Math.max(...set.map((b) => b.x + b.w)) - x, h: head.y + head.h - y, parts: set.reduce((n, b) => n + b.parts, 0) });
  }
  return out;
}
/** Programs such as browsers draw the marks of a list instead of writing them */
function drawnBullets(list: Segment[], c: PageContent): void {
  const dots = [...c.strokes, ...c.fills].filter((s) => s.w > 1.5 && s.w < 7 && Math.abs(s.w - s.h) < 1);
  if (!dots.length || dots.length > 3000) return;
  for (const s of list) {
    const dot = dots.find((d) => d.x + d.w < s.x0 && s.x0 - d.x - d.w < s.size * 1.6 && d.y + d.h / 2 > s.base - s.size * 0.75 && d.y + d.h / 2 < s.base + 0.5);
    if (!dot || BULLET.test(textOfSegment(s))) continue;
    if (list.some((o) => o !== s && o.x1 <= dot.x + 1 && Math.abs(o.base - s.base) < s.size * 0.5 && dot.x - o.x1 < s.size * 3)) continue;
    s.spans.unshift({ text: '• ', style: { ...s.spans[0]!.style, bold: false, italic: false, underline: false } });
    s.second = s.x0;
    s.x0 = dot.x;
  }
}

export function layoutPage(c: PageContent, o: PageOptions = {}): PageLayout {
  const flat = c.glyphs.filter((g) => !g.angle);
  const readable = flat.length;
  const floats: PageLayout['floats'] = [];
  const background = c.background || c.images.some((i) => i.w * i.h > c.width * c.height * 0.85 && i.pixels > 0);
  const base = { width: c.width, height: c.height, rotated: [] as string[], floats, behind: [], charts: [], recognized: flat.filter((g) => g.op < 0).length > readable / 2 };
  const full = { x: 0, y: 0, w: c.width, h: c.height };
  if (readable < 3 || c.unreadable > (readable + c.unreadable) * 0.3) {
    const empty = readable === 0 && c.unreadable === 0 && !c.images.length && !c.strokes.length && !c.fills.length && !c.rules.length;
    return { ...base, area: full, blocks: [], scanned: !empty };
  }
  const area = (b: Box) => b.w * b.h;
  const covered = (b: Box) => flat.filter((g) => inside(b, (g.x0 + g.x1) / 2, g.y - g.size * 0.3)).length;
  // Drawings: charts keep their labels, logos are plain pictures, and frames around text are ignored
  const grids = findGrids(c);
  const charts: Box[] = [];
  const pictures: PictureItem[] = [];
  const behind: PageLayout['behind'] = [];
  // Over a full background the pictures are already part of it
  const shapes: Box[] = [];
  const whole = background && !base.recognized;
  if (whole) behind.push({ ...full, density: 2 });
  const item = (b: Box, density: number): PictureItem => ({ kind: 'picture', x0: b.x, x1: b.x + b.w, top: b.y, bottom: b.y + b.h, density });
  for (const d of drawings(c)) {
    if (base.recognized || whole || d.w < 8 || d.h < 8 || area(d) > area(full) * 0.7) continue;
    if (grids.some((g) => inside(g.box, d.x + d.w / 2, d.y + d.h / 2) && area(d) > area(g.box) * 0.5)) continue;
    const letters = covered(d);
    if (letters === 0) pictures.push(item(d, 3));
    else if (d.parts >= 6 && letters < 400 && area(d) > 4000 && letters / area(d) < 0.006) {
      charts.push(d);
      pictures.push(item(d, 3));
    } else if (letters / area(d) < 0.02) {
      behind.push({ x: d.x, y: d.y, w: d.w, h: d.h, density: 3 });
      shapes.push(d);
    }
  }
  for (const i of whole ? [] : c.images) {
    const b = { x: Math.max(0, i.x), y: Math.max(0, i.y), w: Math.min(c.width, i.x + i.w) - Math.max(0, i.x), h: Math.min(c.height, i.y + i.h) - Math.max(0, i.y) };
    if (b.w < 6 || b.h < 6) continue;
    if (charts.some((d) => inside(d, b.x + b.w / 2, b.y + b.h / 2))) continue;
    if (covered(b) > 2) {
      // Under a layer of recognized text the picture would show every word twice
      if (!base.recognized) behind.push({ ...b, density: i.pixels });
    }
    else {
      // Pictures cut into strips are put back together
      const near = pictures.find((p) => Math.abs(p.x0 - b.x) < 1 && Math.abs(p.x1 - b.x - b.w) < 1 && Math.abs(p.bottom - b.y) < 1.5);
      if (near) near.bottom = b.y + b.h;
      else if (!pictures.some((p) => p.x0 <= b.x + 1 && p.x1 >= b.x + b.w - 1 && p.top <= b.y + 1 && p.bottom >= b.y + b.h - 1)) pictures.push(item(b, i.pixels));
    }
  }
  const glyphs = flat.filter((g) => !charts.some((d) => inside(d, (g.x0 + g.x1) / 2, g.y - g.size * 0.3)));
  // Text at an angle stays as a picture, except the vertical one, which is written out
  for (const t of turnedText(c)) {
    const [mx, my] = [t.x + t.w / 2, t.y + t.h / 2];
    if (charts.some((b) => inside(b, mx, my))) continue;
    if (t.angle % 90 === 0) {
      base.rotated.push(t.text);
      continue;
    }
    if ([...pictures.map((p) => ({ x: p.x0, y: p.top, w: p.x1 - p.x0, h: p.bottom - p.top })), ...behind].some((b) => inside(b, mx, my))) continue;
    const [x, y] = [Math.max(0, t.x), Math.max(0, t.y)];
    behind.push({ x, y, w: Math.min(c.width, t.x + t.w) - x, h: Math.min(c.height, t.y + t.h) - y, density: 2 });
  }
  const tables: TableItem[] = [];
  let rest = glyphs;
  for (const box of shapes) {
    const own = rest.filter((g) => inside(box, (g.x0 + g.x1) / 2, g.y - g.size * 0.3));
    const list = buildSegments(own, c.rules, []);
    if (!list.length) continue;
    const blocks = arrange(list, { x0: box.x + 2, x1: box.x + box.w - 2, top: box.y }, c.rules, 1);
    for (const t of blockTexts(blocks)) {
      t.over = true;
      const [before, after] = [t.box.x - box.x, box.x + box.w - t.box.x - t.box.w];
      if (Math.abs(before - after) < 4) Object.assign(t, { align: 'center', left: 0, right: 0, first: 0 });
    }
    floats.push({ box, blocks });
    rest = rest.filter((g) => !own.includes(g));
  }
  let loose = pictures;
  for (const g of grids) {
    if (charts.some((d) => inside(d, g.box.x + g.box.w / 2, g.box.y + g.box.h / 2))) continue;
    const own = rest.filter((x) => inside(g.box, (x.x0 + x.x1) / 2, x.y - x.size * 0.3));
    if (!own.length) continue;
    const table = readGrid(g, c, own, loose);
    if (!table) continue;
    rest = rest.filter((x) => !own.includes(x));
    loose = loose.filter((p) => !inside(g.box, (p.x0 + p.x1) / 2, (p.top + p.bottom) / 2));
    tables.push({ kind: 'table', x0: g.box.x, x1: g.box.x + g.box.w, top: g.box.y, bottom: g.box.y + g.box.h, table });
  }
  let segments = buildSegments(rest, c.rules, c.fills, o.cells).filter((s) => !o.skip?.(s));
  drawnBullets(segments, c);
  for (const b of findBands(c)) {
    for (const { table, used } of readBands(b, segments, { x0: b.x0, x1: b.x1, top: b.ys[0]!, cells: o.cells ?? false }, c.rules)) {
      segments = segments.filter((s) => !used.includes(s));
      const t = table.box;
      tables.push({ kind: 'table', x0: t.x, x1: t.x + t.w, top: t.y, bottom: t.y + t.h, table });
    }
  }
  const items: Item[] = [...segments, ...tables, ...loose];
  if (!items.length) return { ...base, area: full, blocks: [], scanned: false, behind, charts };
  const [x0, x1] = [Math.max(0, Math.min(o.x0 ?? Infinity, ...items.map((i) => i.x0))), Math.min(c.width, Math.max(o.x1 ?? 0, ...items.map((i) => i.x1)))];
  const [top, bottom] = [Math.max(0, Math.min(...items.map((i) => i.top))), Math.min(c.height, Math.max(...items.map((i) => i.bottom)))];
  const blocks = arrange(items, { x0, x1, top, cells: o.cells ?? false }, c.rules, 0);
  for (const t of blockTexts(blocks)) if (behind.some((b) => inside(b, t.box.x + t.box.w / 2, t.box.y + t.box.h / 2))) t.over = true;
  return { ...base, area: { x: x0, y: top, w: x1 - x0, h: bottom - top }, blocks, scanned: false, behind, charts };
}

/** Everything on the page from top to bottom, with the boxes in their place */
export function readingOrder(p: PageLayout): PageBlock[] {
  const out = [...p.blocks];
  for (const f of p.floats) {
    const at = out.findIndex((b) => b.box.y >= f.box.y);
    out.splice(at < 0 ? out.length : at, 0, ...f.blocks);
  }
  return out;
}

export const blockTexts = (blocks: PageBlock[]): TextBlock[] =>
  blocks.flatMap((b) => (b.kind === 'text' ? [b] : b.kind === 'table' ? b.rows.flatMap((r) => r.cells.flatMap((x) => blockTexts(x.blocks))) : b.kind === 'columns' ? b.columns.flatMap((x) => blockTexts(x.blocks)) : []));

export type { Style };
