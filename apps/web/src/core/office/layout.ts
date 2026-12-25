import type { Chunk, FontBank } from './fonts';
import { fontInfo } from './fonts';
import type { Block, Cell, Edges, Floating, Inline, Paragraph, Position, Row, Stroke, Table, TextStyle } from './model';
import { drawnSize, measureText, type Sheet } from './sheet';

export interface Frame {
  pageWidth: number;
  pageHeight: number;
  top: number;
  bottom: number;
  left: number;
  right: number;
}
export interface Env {
  bank: FontBank;
  frame: Frame;
  defaultTab: number;
  /** Known only when headers and footers are drawn */
  page?: number | string;
  pages?: number;
}

/** A strip of content that moves as one: a line of text or a table row */
export interface Piece {
  height: number;
  before: number;
  after: number;
  keepNext?: boolean;
  start?: 'page' | 'column';
  /** Rows repeated at the top of every page the table continues on */
  repeat?: Piece[];
  /** Paragraph that starts in this piece */
  source?: Paragraph;
  draw(s: Sheet, x: number, y: number): void;
  split?(room: number): [Piece, Piece] | null;
}

interface Unit {
  kind: 'text' | 'space' | 'tab' | 'break' | 'image';
  width: number;
  style: TextStyle;
  chunks?: Chunk[];
  text?: string;
  image?: Extract<Inline, { kind: 'image' }>;
  /** The line may end after this unit */
  open?: boolean;
}
interface Placed {
  unit: Unit;
  x: number;
  width: number;
  leader?: string;
}
interface Line {
  parts: Placed[];
  width: number;
  start: number;
  room: number;
  last: boolean;
  /** First part that justification may stretch */
  stretch: number;
}

function toUnits(p: Paragraph, env: Env): Unit[] {
  const out: Unit[] = [];
  const add = (text: string, style: TextStyle) => {
    for (const piece of text.match(/ +|[^ ]+/g) ?? []) {
      const space = piece[0] === ' ';
      // Hyphens, slashes and East Asian letters allow a break without a space
      const words = space ? [piece] : (piece.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]|[^-–—/\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]*[-–—/]+|[^-–—/\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]+/g) ?? []);
      words.forEach((w, i) => {
        const m = measureText(env.bank, w, style);
        out.push({ kind: space ? 'space' : 'text', width: m.width, chunks: m.chunks, text: w, style, open: space || i < words.length - 1 });
      });
    }
  };
  for (const i of p.inlines) {
    if (i.kind === 'text') {
      i.text.split(/(\t|\n)/).forEach((t) => {
        if (t === '\t') out.push({ kind: 'tab', width: 0, style: i.style, open: true });
        else if (t === '\n') out.push({ kind: 'break', width: 0, style: i.style, open: true });
        else add(t, i.style);
      });
    } else if (i.kind === 'page-number') add(String((i.total ? env.pages : env.page) ?? i.text), i.style);
    else if (i.kind === 'image') out.push({ kind: 'image', width: i.width, style: p.base, image: i, open: true });
    else out.push({ kind: i.kind, width: 0, style: i.style, open: true });
  }
  return out;
}

/** Cuts a word that is wider than the line */
function chop(u: Unit, room: number, env: Env): [Unit, Unit] | null {
  if (u.kind !== 'text' || !u.text || u.text.length < 2) return null;
  const letters = [...u.text];
  let n = 1;
  while (n < letters.length - 1 && measureText(env.bank, letters.slice(0, n + 1).join(''), u.style).width <= room) n++;
  const make = (text: string, open: boolean): Unit => ({ ...u, text, ...measureText(env.bank, text, u.style), open });
  return [make(letters.slice(0, n).join(''), true), make(letters.slice(n).join(''), u.open === true)];
}

function breakLines(p: Paragraph, width: number, env: Env, room: (y: number) => { left: number; right: number }): Line[] {
  const queue = toUnits(p, env);
  const lines: Line[] = [];
  let i = 0;
  let y = 0;
  let first = true;
  do {
    const beside = room(y);
    const start = p.left + beside.left + (first ? p.first : 0);
    let end = Math.max(start + 10, width - p.right - beside.right);
    const line: Line = { parts: [], width: 0, start, room: end - start, last: false, stretch: 0 };
    let x = start;
    const put = (unit: Unit, w = unit.width, leader?: string) => {
      line.parts.push({ unit, x, width: w, ...(leader ? { leader } : {}) });
      x += w;
    };
    if (first && p.marker) {
      const m = measureText(env.bank, p.marker.text, p.marker.style);
      put({ kind: 'text', width: m.width, chunks: m.chunks, text: p.marker.text, style: p.marker.style });
      const stop = p.first < 0 ? p.left + beside.left : (p.tabs.find((t) => t.at > x)?.at ?? x + 6);
      if (x < stop) put({ kind: 'tab', width: 0, style: p.marker.style }, stop - x);
      else put({ kind: 'space', width: 0, style: p.marker.style }, 3);
      line.stretch = line.parts.length;
    }
    let full = false;
    while (i < queue.length && !full) {
      const u = queue[i]!;
      if (u.kind === 'break') {
        i++;
        line.last = true;
        break;
      }
      if (u.kind === 'tab') {
        const origin = beside.left;
        const custom = p.tabs.find((t) => t.at + origin > x + 0.5);
        const hanging = p.first < 0 && x < p.left + origin - 0.5 ? p.left + origin : undefined;
        const stop = hanging !== undefined && (!custom || custom.at + origin > hanging) ? { at: hanging, align: 'left' as const, leader: undefined } : custom ? { ...custom, at: custom.at + origin } : { at: (Math.floor((x - origin + 0.5) / env.defaultTab) + 1) * env.defaultTab + origin, align: 'left' as const, leader: undefined };
        let target = stop.at;
        if (stop.align !== 'left') {
          let after = 0;
          for (let k = i + 1; k < queue.length && queue[k]!.kind !== 'tab' && queue[k]!.kind !== 'break'; k++) after += queue[k]!.width;
          target -= stop.align === 'right' ? after : after / 2;
        }
        if (target > end && stop.align === 'left' && x > start) {
          i++;
          break;
        }
        // A stop set beyond the margin widens the line, as headers often do
        if (custom && stop.at > end && stop.align !== 'left') end = stop.at;
        put(u, Math.max(0, Math.min(target, end) - x), stop.leader);
        line.stretch = line.parts.length;
        i++;
        continue;
      }
      let k = i;
      let w = 0;
      while (k < queue.length) {
        const q = queue[k]!;
        if (q.kind === 'tab' || q.kind === 'break') break;
        w += q.width;
        k++;
        if (q.open) break;
      }
      // Spaces may hang past the edge
      if (u.kind !== 'space' && x + w > end + 0.05) {
        if (line.parts.some((q) => q.unit.kind !== 'tab' && q.unit.kind !== 'space')) {
          full = true;
          break;
        }
        const cut = u.width > end - x ? chop(u, end - x, env) : null;
        if (cut) {
          queue.splice(i, 1, ...cut);
          put(cut[0]);
          i++;
          break;
        }
        if (u.width > end - x || k === i + 1) {
          put(u);
          i++;
          continue;
        }
        k = i + 1;
      }
      for (; i < k; i++) put(queue[i]!);
    }
    while (line.parts.length > line.stretch && line.parts[line.parts.length - 1]!.unit.kind === 'space') line.parts.pop();
    const tail = line.parts[line.parts.length - 1];
    line.width = tail ? tail.x + tail.width - start : 0;
    if (i >= queue.length) line.last = true;
    lines.push(line);
    y += metrics(p, line).height;
    first = false;
    // A forced break at the very end still leaves an empty line behind it
  } while (i < queue.length);
  return lines;
}

function metrics(p: Paragraph, line: Line): { height: number; base: number } {
  let [up, down] = [0, 0];
  const text = line.parts.filter((q) => q.unit.kind !== 'image');
  for (const s of text.length ? text.map((q) => q.unit.style) : line.parts.length ? [] : [p.base]) {
    const f = fontInfo(s.font);
    up = Math.max(up, f.ascent * s.size);
    down = Math.max(down, f.descent * s.size);
  }
  const natural = up + down;
  for (const q of line.parts) if (q.unit.image) up = Math.max(up, q.unit.image.height);
  if (p.line.rule === 'exact') return { height: p.line.value, base: up + (p.line.value - up - down) * 0.8 };
  if (p.line.rule === 'atLeast') return { height: Math.max(p.line.value, up + down), base: up + Math.max(0, p.line.value - up - down) };
  return { height: up + down + natural * (p.line.value - 1), base: up + Math.min(0, natural * (p.line.value - 1)) };
}

function drawLine(s: Sheet, p: Paragraph, line: Line, x: number, y: number, base: number, height: number): void {
  const slack = line.room - line.width;
  let shift = p.align === 'right' ? slack : p.align === 'center' ? slack / 2 : 0;
  if (line.width > line.room) shift = Math.min(0, shift);
  const gaps = line.parts.filter((q, i) => i >= line.stretch && q.unit.kind === 'space').reduce((n, q) => n + q.unit.text!.length, 0);
  const stretch = p.align === 'justify' && !line.last && gaps > 0 && slack > 0 ? slack / gaps : 0;
  let moved = 0;
  let k = 0;
  while (k < line.parts.length) {
    const q = line.parts[k]!;
    const at = x + q.x + shift + moved;
    if (q.unit.image) {
      s.image(q.unit.image.picture, at, y + base - q.unit.image.height, q.unit.image.width, q.unit.image.height, q.unit.image.crop);
      k++;
      continue;
    }
    if (q.unit.kind === 'tab') {
      if (q.leader) {
        const dot = s.measure(q.leader, q.unit.style);
        const n = Math.floor(q.width / dot.width) - 1;
        if (n > 0) s.text(s.measure(q.leader.repeat(n), q.unit.style).chunks, at + q.width - n * dot.width, y + base, q.unit.style, q.unit.style.size);
      }
      k++;
      continue;
    }
    // Neighbours with the same style are written together, so copied text keeps its spaces
    const group: Placed[] = [];
    while (k < line.parts.length && line.parts[k]!.unit.style === q.unit.style && line.parts[k]!.unit.chunks) group.push(line.parts[k++]!);
    if (group.length === 0) {
      k++;
      continue;
    }
    const style = q.unit.style;
    const text = group.map((g) => g.unit.text!).join('');
    const spaces = stretch ? group.filter((g) => g.unit.kind === 'space').reduce((n, g) => n + g.unit.text!.length, 0) : 0;
    const width = group.reduce((n, g) => n + g.width, 0) + spaces * stretch;
    const size = drawnSize(style);
    const baseline = y + base + (style.shift === 'super' ? -style.size * 0.33 : style.shift === 'sub' ? style.size * 0.14 : 0);
    if (style.highlight) s.rect(at, y + base - fontInfo(style.font).ascent * style.size, width, style.size * (fontInfo(style.font).ascent + fontInfo(style.font).descent), style.highlight);
    s.text(s.measure(text, style).chunks, at, baseline, style, size, stretch);
    const rule = { color: style.color, width: Math.max(0.5, size * 0.05) };
    if (style.underline) s.line(at, baseline + size * 0.12, at + width, baseline + size * 0.12, rule);
    if (style.strike) s.line(at, baseline - size * 0.27, at + width, baseline - size * 0.27, rule);
    if (style.link) s.link(at, y, width, height, style.link);
    moved += spaces * stretch;
  }
}

function place(pos: Position, size: number, start: number, end: number, page: number, text: number): number {
  const [a, b] = pos.from === 'page' ? [0, page] : pos.from === 'margin' ? [start, end] : [text, end];
  if (pos.align === 'center') return (a + b - size) / 2;
  if (pos.align === 'right' || pos.align === 'bottom') return b - size;
  return a + (pos.offset ?? 0);
}
function drawFloating(s: Sheet, f: Floating, x: number, y: number, env: Env): void {
  const { frame } = env;
  const left = place(f.x, f.width, frame.left, frame.pageWidth - frame.right, frame.pageWidth, x);
  const top = place(f.y, f.height, frame.top, frame.pageHeight - frame.bottom, frame.pageHeight, y);
  const draw = () => {
    if (f.fill) s.rect(left, top, f.width, f.height, f.fill);
    if (f.picture) s.image(f.picture, left, top, f.width, f.height, f.crop);
    if (f.stroke) box(s, left, top, f.width, f.height, { top: f.stroke, right: f.stroke, bottom: f.stroke, left: f.stroke });
    if (f.blocks) {
      const inset = f.inset ?? 5;
      drawStack(s, layoutBlocks(f.blocks, f.width - inset * 2, env), left + inset, top + inset / 2);
    }
  };
  if (f.behind) s.behind(draw);
  else draw();
}

export function box(s: Sheet, x: number, y: number, w: number, h: number, b: Edges<Stroke>): void {
  if (b.top) s.line(x, y, x + w, y, b.top);
  if (b.bottom) s.line(x, y + h, x + w, y + h, b.bottom);
  if (b.left) s.line(x, y, x, y + h, b.left);
  if (b.right) s.line(x + w, y, x + w, y + h, b.right);
}

interface Beside {
  side: 'left' | 'right';
  width: number;
  /** Distance to the first line it touches */
  from: number;
  /** What is left of its height, measured from the next line */
  height: number;
}

function layoutParagraph(p: Paragraph, width: number, env: Env, beside: Beside[]): Piece[] {
  const { frame } = env;
  let lead = 0;
  const pass = (h: number) => {
    for (const b of beside) {
      b.height -= h;
      b.from -= h;
    }
  };
  pass(p.before);
  for (const f of p.floating ?? []) {
    if (f.wrap === 'none') continue;
    const drop = f.y.from === 'text' ? Math.max(0, f.y.offset ?? 0) : 0;
    if (f.wrap === 'block' || f.width > width * 0.8) {
      if (f.y.from === 'text') lead = Math.max(lead, drop + f.height + 4);
      continue;
    }
    const x = place(f.x, f.width, 0, width, frame.pageWidth, 0) - (f.x.from === 'page' ? frame.left : 0);
    const side = x + f.width / 2 < width / 2 ? 'left' : 'right';
    beside.push({ side, width: (side === 'left' ? x + f.width : width - x) + 9, from: drop, height: drop + f.height });
  }
  const room = (y: number) => {
    const active = beside.filter((b) => b.height > y + 1 && b.from < y + p.base.size);
    return { left: Math.max(0, ...active.filter((b) => b.side === 'left').map((b) => b.width)), right: Math.max(0, ...active.filter((b) => b.side === 'right').map((b) => b.width)) };
  };
  const lines = breakLines(p, width, env, room);
  const edges = { top: p.borders?.top ? 1 : 0, bottom: p.borders?.bottom ? 1 : 0 };
  const pieces = lines.map((line, i): Piece => {
    const m = metrics(p, line);
    const [isFirst, isLast] = [i === 0, i === lines.length - 1];
    const extra = isFirst ? lead : 0;
    const height = m.height + extra;
    return {
      height,
      ...(isFirst ? { source: p } : {}),
      before: isFirst ? p.before : 0,
      after: isLast ? p.after : 0,
      // No line is left alone at the end or the start of a page
      keepNext: isLast ? p.keepNext === true : p.keepLines === true || isFirst || i === lines.length - 2,
      ...(isFirst && p.pageBreak ? { start: 'page' as const } : isFirst && p.columnBreak ? { start: 'column' as const } : {}),
      draw(s, x, y) {
        if (isFirst) for (const f of p.floating ?? []) drawFloating(s, f, x, y, env);
        const left = x + Math.min(p.left, p.left + p.first);
        const w = width - Math.min(p.left, p.left + p.first) - p.right;
        if (p.fill) s.rect(left, y + extra, w, m.height + 0.3, p.fill);
        if (p.borders) {
          const { top, bottom, ...sides } = p.borders;
          box(s, left, y - (isFirst ? edges.top : 0), w, m.height + (isLast ? edges.bottom : 0), { ...sides, ...(isFirst && top ? { top } : {}), ...(isLast && bottom ? { bottom } : {}) });
        }
        drawLine(s, p, line, x, y + extra, m.base, m.height);
      },
    };
  });
  pass(pieces.reduce((n, q) => n + q.height, p.after));
  beside.splice(0, beside.length, ...beside.filter((b) => b.height > 0));
  return pieces;
}

const total = (list: Piece[]): number => list.reduce((n, p, i) => n + p.height + (i ? p.before : 0) + (i < list.length - 1 ? p.after : 0), 0);
export const stackHeight = total;

export function drawStack(s: Sheet, list: Piece[], x: number, y: number): void {
  let at = y;
  list.forEach((p, i) => {
    if (i) at += p.before;
    p.draw(s, x, at);
    at += p.height + p.after;
  });
}

/** Separates what fits in a height; null when nothing does */
function splitStack(list: Piece[], room: number): [Piece[], Piece[]] | null {
  let used = 0;
  for (let i = 0; i < list.length; i++) {
    const p = list[i]!;
    const lead = i ? p.before : 0;
    if (used + lead + p.height <= room + 0.1) {
      used += lead + p.height + p.after;
      continue;
    }
    const parts = p.split?.(room - used - lead);
    if (parts) return [[...list.slice(0, i), parts[0]], [parts[1], ...list.slice(i + 1)]];
    return i ? [list.slice(0, i), list.slice(i)] : null;
  }
  return [list, []];
}

interface LaidCell {
  cell: Cell;
  x: number;
  width: number;
  content: Piece[];
  /** Height when the cell covers several rows */
  tall?: number;
}

function rowPiece(row: Row, cells: LaidCell[], height: number, offset: number, edge: { before: number; after: number }): Piece {
  const pad = (c: LaidCell) => c.cell.padding.top + c.cell.padding.bottom;
  return {
    height,
    ...edge,
    draw(s, x, y) {
      for (const c of cells) if (c.cell.fill && c.cell.merge !== 'continue') s.rect(x + offset + c.x, y, c.width, c.tall ?? height, c.cell.fill);
      for (const c of cells) {
        if (c.cell.merge === 'continue') continue;
        const h = c.tall ?? height;
        const free = h - pad(c) - total(c.content);
        const down = c.cell.vertical === 'middle' ? Math.max(0, free / 2) : c.cell.vertical === 'bottom' ? Math.max(0, free) : 0;
        if (row.exact) {
          s.save();
          s.clipRect(x + offset + c.x, y, c.width, h);
        }
        drawStack(s, c.content, x + offset + c.x + c.cell.padding.left, y + c.cell.padding.top + down);
        if (row.exact) s.restore();
      }
      for (const c of cells) if (c.cell.merge !== 'continue') box(s, x + offset + c.x, y, c.width, c.tall ?? height, c.cell.borders);
    },
    split(room) {
      if (row.whole || row.exact || row.header || cells.some((c) => c.cell.merge)) return null;
      const halves = cells.map((c) => splitStack(c.content, room - pad(c)));
      // Every cell with content needs at least one line on this page
      if (halves.some((h, i) => !h && cells[i]!.content.length > 0) || halves.every((h) => !h || h[1].length === 0)) return null;
      const side = (k: 0 | 1): Piece => {
        const list = cells.map((c, i) => ({ ...c, content: halves[i]?.[k] ?? [], cell: { ...c.cell, vertical: 'top' as const } }));
        return rowPiece({ ...row, height: 0 }, list, Math.max(...list.map((c) => pad(c) + total(c.content))), offset, k === 0 ? { before: edge.before, after: 0 } : { before: 0, after: edge.after });
      };
      return [side(0), side(1)];
    },
  };
}

function layoutTable(t: Table, width: number, env: Env): Piece[] {
  const wide = t.columns.reduce((n, c) => n + c, 0) || 1;
  const limit = width - Math.max(0, t.indent) + 12;
  const k = wide > limit ? (width - Math.max(0, t.indent)) / wide : 1;
  const columns = t.columns.map((c) => c * k);
  const size = wide * k;
  const offset = t.align === 'center' ? (width - size) / 2 : t.align === 'right' ? width - size : t.indent;
  const starts = columns.reduce<number[]>((a, c) => [...a, a[a.length - 1]! + c], [0]);
  const laid = t.rows.map((row) => {
    let col = row.skip ?? 0;
    return row.cells.map((cell): LaidCell & { col: number } => {
      const from = Math.min(col, columns.length);
      col += cell.span;
      const [x, end] = [starts[from]!, starts[Math.min(col, columns.length)]!];
      const inner = Math.max(4, end - x - cell.padding.left - cell.padding.right);
      return { cell, x, width: end - x, content: cell.merge === 'continue' ? [] : layoutBlocks(cell.blocks, inner, env), col: from };
    });
  });
  const need = (c: LaidCell) => total(c.content) + c.cell.padding.top + c.cell.padding.bottom;
  const heights = t.rows.map((row, r) => {
    const content = Math.max(0, ...laid[r]!.filter((c) => !c.cell.merge).map(need));
    const least = Math.max(0, ...laid[r]!.filter((c) => c.cell.merge).map((c) => c.cell.padding.top + c.cell.padding.bottom + 4));
    return row.exact && row.height ? row.height : Math.max(row.height ?? 0, content, least);
  });
  laid.forEach((row, r) =>
    row.forEach((c) => {
      if (c.cell.merge !== 'start') return;
      let end = r + 1;
      while (end < laid.length && laid[end]!.some((o) => o.col === c.col && o.cell.merge === 'continue')) end++;
      const have = heights.slice(r, end).reduce((n, h) => n + h, 0);
      if (need(c) > have) heights[end - 1]! += need(c) - have;
      c.tall = heights.slice(r, end).reduce((n, h) => n + h, 0);
    })
  );
  const pieces = laid.map((cells, r) => rowPiece(t.rows[r]!, cells, heights[r]!, offset, { before: 0, after: 0 }));
  let heads = 0;
  while (heads < t.rows.length - 1 && t.rows[heads]!.header) heads++;
  const repeat = pieces.slice(0, heads);
  pieces.forEach((p, r) => {
    if (r < heads) p.keepNext = true;
    else if (heads) p.repeat = repeat;
    // Rows joined by a merged cell stay on the same page
    if (laid[r + 1]?.some((c) => c.cell.merge === 'continue')) p.keepNext = true;
  });
  return pieces;
}

export function layoutBlocks(blocks: Block[], width: number, env: Env): Piece[] {
  const beside: Beside[] = [];
  return blocks.flatMap((b) => (b.kind === 'table' ? layoutTable(b, width, env) : layoutParagraph(b, width, env, beside)));
}

export interface Section {
  frame: Frame;
  columns: number;
  gap: number;
  /** Continues on the same page as the previous section */
  joined: boolean;
  blocks: Block[];
}
/** A new page and the space its header and footer leave free */
export interface PageTarget {
  sheet: Sheet;
  top: number;
  bottom: number;
}

/** Spreads sections over pages, moving whole lines and rows, and splitting only what cannot fit */
export function flow(sections: Section[], env: Env, newPage: (section: number) => PageTarget, stop: () => void, trace?: (p: Piece, page: number, y: number, lead: number) => void): void {
  let sheet: Sheet | null = null;
  let count = 0;
  let blank = true;
  const put = (p: Piece, x: number, at: number, lead: number) => {
    blank = false;
    if (trace) trace(p, count, at, lead);
    else p.draw(sheet!, x, at);
  };
  let y = 0;
  let start = 0;
  let limit = 0;
  const open = (index: number) => {
    const page = newPage(index);
    sheet = page.sheet;
    count++;
    y = start = page.top;
    limit = page.bottom;
  };
  sections.forEach((sec, index) => {
    const { frame } = sec;
    const width = (frame.pageWidth - frame.left - frame.right - sec.gap * (sec.columns - 1)) / sec.columns;
    const queue = layoutBlocks(sec.blocks, width, { ...env, frame });
    const continues = sec.joined && sheet !== null && y < limit - 20;
    if (!continues) {
      open(index);
    }
    let top = y;
    let column = 0;
    let lowest = y;
    let fresh = true;
    let floor = limit;
    const balance = () => {
      floor = limit;
      if (sec.columns === 1 || queue.some((p) => p.start) || !sections[index + 1]?.joined) return;
      const all = total(queue);
      if (all > (limit - top) * sec.columns) return;
      const fits = (h: number) => {
        let [n, used] = [1, 0];
        for (const p of queue) {
          if (used + p.height > h) [n, used] = [n + 1, 0];
          used += p.before + p.height + p.after;
        }
        return n <= sec.columns;
      };
      for (let h = all / sec.columns; h < limit - top; h += 4) {
        if (!fits(h)) continue;
        floor = top + h + 1;
        return;
      }
    };
    balance();
    const next = (page: boolean) => {
      lowest = Math.max(lowest, y);
      if (!page && column < sec.columns - 1) column++;
      else {
        open(index);
        column = 0;
        top = start;
        lowest = top;
        balance();
      }
      y = top;
      fresh = true;
    };
    let guard = 0;
    while (queue.length) {
      if (++guard % 200 === 0) stop();
      const p = queue.shift()!;
      if (p.start && !(fresh && y === start && p.start === 'page')) next(p.start === 'page');
      // A chain that must stay together moves as a whole, unless it is taller than the page
      let chain = p.height;
      for (let i = 0, prev = p; prev.keepNext && queue[i]; i++) {
        chain += prev.after + queue[i]!.before + queue[i]!.height;
        prev = queue[i]!;
      }
      // The space above a paragraph is lost at the top of a page, except in the first one
      const lead = fresh && !p.start && !blank ? 0 : p.before;
      const room = floor - y - lead;
      const allowed = chain <= limit - start ? chain : p.height;
      if (allowed > room + 0.1) {
        const parts = p.height > room ? p.split?.(room) : null;
        if (parts && (room > 60 || fresh) && parts[0].height <= room + 0.1) {
          const [head, rest] = parts;
          rest.repeat = p.repeat;
          put(head, frame.left + column * (width + sec.gap), y + lead, lead);
          y += lead + head.height;
          queue.unshift(rest);
          next(false);
          if (!trace) y = repeatHeader(rest, sheet!, frame.left + column * (width + sec.gap), y);
          continue;
        } else if (!fresh) {
          queue.unshift(p);
          next(false);
          if (!trace) y = repeatHeader(p, sheet!, frame.left + column * (width + sec.gap), y);
          delete p.start;
          continue;
        }
      }
      put(p, frame.left + column * (width + sec.gap), y + lead, lead);
      y += lead + p.height + p.after;
      fresh = false;
    }
    y = Math.max(lowest, y);
  });
}

/**
 * Pictures and boxes placed at a point of the page can fall beside paragraphs written before their
 * own. They are handed to the paragraph they really touch, so its text goes around them.
 */
export function settleFloating(sections: Section[], env: Env, stop: () => void): void {
  const all = sections.flatMap((s) => s.blocks.flatMap((b) => (b.kind === 'paragraph' ? [b] : [])));
  if (!all.some((p) => p.floating?.length)) return;
  const spots: Array<{ p: Paragraph; page: number; y: number; lead: number; frame: Frame }> = [];
  let frame = env.frame;
  const owned = new Set(all);
  flow(sections, env, (i) => {
    frame = sections[i]!.frame;
    // Nothing is drawn in this first pass
    return { sheet: {} as Sheet, top: frame.top, bottom: frame.pageHeight - frame.bottom };
  }, stop, (piece, page, y, lead) => {
    if (piece.source && owned.has(piece.source)) spots.push({ p: piece.source, page, y, lead, frame });
  });
  const lists = spots.map((s) => s.p.floating ?? []);
  for (const s of spots) if (s.p.floating) s.p.floating = [];
  for (const [i, own] of spots.entries()) {
    for (const raw of lists[i]!) {
      // Word measures from above the space that precedes the paragraph
      const f: Floating = raw.y.from === 'text' ? { ...raw, y: { ...raw.y, offset: (raw.y.offset ?? 0) - own.lead } } : raw;
      if (f.wrap === 'none' || (f.y.from === 'text' && (f.y.offset ?? 0) >= 0)) {
        own.p.floating!.push(f);
        continue;
      }
      const top = place(f.y, f.height, own.frame.top, own.frame.pageHeight - own.frame.bottom, own.frame.pageHeight, own.y);
      const target = spots.filter((s) => s.page === own.page && s.y <= top + 1).pop() ?? spots.find((s) => s.page === own.page)!;
      target.p.floating = [...(target.p.floating ?? []), { ...f, y: { from: 'text', offset: top - target.y } }];
    }
  }
}

function repeatHeader(p: Piece, s: Sheet, x: number, y: number): number {
  let at = y;
  for (const h of p.repeat ?? []) {
    h.draw(s, x, at);
    at += h.height;
  }
  return at;
}
