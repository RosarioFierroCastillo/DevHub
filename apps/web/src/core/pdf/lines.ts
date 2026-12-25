import type { Box } from '@/core/office/shapes';
import type { FillArea, Glyph, PageContent, Rule } from './content';

export interface Style {
  font: string;
  size: number;
  color: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  shift?: 'super' | 'sub';
}
export interface Span {
  text: string;
  style: Style;
}
/** Text on one baseline without wide gaps */
export interface Segment {
  kind: 'text';
  x0: number;
  x1: number;
  top: number;
  bottom: number;
  base: number;
  size: number;
  spans: Span[];
  /** Colour behind the text, when it is not white */
  back?: string;
  ops: number[];
  /** Where the second word starts: the text after a bullet or a number */
  second?: number;
}

export const textOfSegment = (s: Segment): string => s.spans.map((x) => x.text).join('');

const LIGATURES: Record<string, string> = { '\ufb00': 'ff', '\ufb01': 'fi', '\ufb02': 'fl', '\ufb03': 'ffi', '\ufb04': 'ffl', '\u00a0': ' ', '\u00ad': '-', '\uf0b7': '•', '\uf0a7': '▪' };
const isSpace = (ch: string) => /^\s+$/.test(ch) || ch === '\u00a0';

interface Piece {
  glyphs: Array<Glyph & { spaced: boolean }>;
  x0: number;
  x1: number;
  y: number;
  size: number;
}

const NUMERIC_END = /[\d%)]/;
const NUMERIC_START = /[\d$€£(+.-]/;
/** The gap from which two pieces are apart: cells with numbers can be very close to each other */
function limit(a: Glyph, b: Glyph, spaced: boolean, wide: number, cells: boolean): number {
  if (spaced) return cells ? wide * 0.7 : wide;
  if (cells && a.op !== b.op) return 0.35;
  if (NUMERIC_END.test(a.ch) && NUMERIC_START.test(b.ch)) return 0.4;
  // Programs that write whole lines at once leave no such gaps between separate pieces
  return a.op === b.op ? wide * 0.75 : wide * 0.5;
}

/** Joins letters into pieces of a line, by their position rather than their order in the file */
export function buildSegments(glyphs: Glyph[], rules: Rule[], fills: FillArea[], cells = false, wide = 1.15): Segment[] {
  const pieces: Piece[] = [];
  let now: Piece | null = null;
  let space = false;
  for (const g of glyphs) {
    if (isSpace(g.ch)) {
      space = true;
      continue;
    }
    const gap: number = now ? g.x0 - now.x1 : 0;
    // The same letter twice in the same place is a trick to look bold
    if (now?.glyphs.slice(-40).some((p) => p.ch === g.ch && Math.abs(p.x0 - g.x0) < g.size * 0.08 && Math.abs(p.y - g.y) < g.size * 0.08)) {
      const twin = now.glyphs.find((p) => p.ch === g.ch && Math.abs(p.x0 - g.x0) < g.size * 0.08);
      if (twin && (twin.x0 !== g.x0 || twin.y !== g.y)) twin.font = { ...twin.font, bold: true };
      continue;
    }
    if (now && Math.abs(g.y - now.y) < 0.5 && Math.abs(g.size - now.size) < now.size * 0.15 && gap > -g.size * 0.6 && gap < g.size * limit(now.glyphs[now.glyphs.length - 1]!, g, space, wide, cells)) {
      now.glyphs.push({ ...g, spaced: space });
      now.x1 = Math.max(now.x1, g.x1);
    } else {
      now = { glyphs: [{ ...g, spaced: space }], x0: g.x0, x1: g.x1, y: g.y, size: g.size };
      pieces.push(now);
    }
    space = false;
  }
  // Pieces on the same line, whatever order they were written in
  pieces.sort((a, b) => a.y - b.y || a.x0 - b.x0);
  const rows: Piece[][] = [];
  for (const p of pieces) {
    const row = rows.slice(-6).reverse().find((r) => Math.abs(r[0]!.y - p.y) < Math.min(r[0]!.size, p.size) * 0.18);
    if (row) row.push(p);
    else rows.push([p]);
  }
  const verticals = rules.filter((r) => !r.horizontal);
  const split = (x0: number, x1: number, y: number) => verticals.some((r) => r.at > x0 - 0.5 && r.at < x1 + 0.5 && r.from < y - 1 && r.to > y - 4);
  const joined: Piece[] = [];
  for (const row of rows) {
    row.sort((a, b) => a.x0 - b.x0);
    let last: Piece | null = null;
    for (const p of row) {
      const gap = last ? p.x0 - last.x1 : 0;
      if (last && gap < Math.min(last.size, p.size) * limit(last.glyphs[last.glyphs.length - 1]!, p.glyphs[0]!, p.glyphs[0]!.spaced, wide, cells) && gap > -p.size * 0.8 && !split(last.x1, p.x0, p.y)) {
        const spaced = p.glyphs[0]!.spaced || gap > p.size * 0.15;
        last.glyphs.push({ ...p.glyphs[0]!, spaced }, ...p.glyphs.slice(1));
        last.x1 = Math.max(last.x1, p.x1);
        if (p.glyphs.length > last.glyphs.length / 2) last.size = Math.max(last.size, p.size);
      } else {
        last = { ...p, glyphs: [...p.glyphs] };
        joined.push(last);
      }
    }
  }
  const segments = joined.flatMap((p) => toSegment(p, rules, fills));
  return attachMarks(attachScripts(segments)).sort((a, b) => a.base - b.base || a.x0 - b.x0);
}

function toSegment(p: Piece, rules: Rule[], fills: FillArea[]): Segment[] {
  const spans: Span[] = [];
  // Widely tracked titles have even gaps between letters that are not spaces
  const gaps = p.glyphs.slice(1).map((g, i) => (g.x0 - p.glyphs[i]!.x1) / g.size).sort((a, b) => a - b);
  const usual = Math.max(0, gaps[Math.floor(gaps.length / 2)] ?? 0);
  const tracked = usual > 0.12 && p.glyphs.length > 3;
  const near = rules.filter((r) => r.horizontal && r.at > p.y - p.size && r.at < p.y + p.size * 0.4 && r.from < p.x1 && r.to > p.x0 && r.width < p.size * 0.2 && r.to - r.from < (p.x1 - p.x0) * 1.15 + 4);
  let second: number | undefined;
  p.glyphs.forEach((g, i) => {
    const before = p.glyphs[i - 1];
    const gap = before ? (g.x0 - before.x1) / g.size : 0;
    const space = before !== undefined && ((g.spaced && gap > (tracked ? usual + 0.1 : -0.05)) || gap > (tracked ? usual + 0.22 : 0.22));
    if (space) second ??= g.x0;
    const mid = (g.x0 + g.x1) / 2;
    const line = near.find((r) => r.from <= mid && r.to >= mid);
    const strike = line !== undefined && line.at < g.y - g.size * 0.12 && line.at > g.y - g.size * 0.5;
    // Small and off the line: an exponent or an index
    const shift = g.size < p.size * 0.82 && Math.abs(g.y - p.y) > p.size * 0.04 ? (g.y < p.y ? 'super' : 'sub') : undefined;
    const style: Style = { ...(shift ? { shift } : {}), font: g.font.name, size: Math.round((shift ? p.size : g.size) * 2) / 2, color: g.color, bold: g.font.bold, italic: g.font.italic, underline: line !== undefined && line.at >= g.y - g.size * 0.05, strike };
    const text = (space ? ' ' : '') + (LIGATURES[g.ch] ?? g.ch);
    const last = spans[spans.length - 1];
    if (last && sameStyle(last.style, style)) last.text += text;
    else spans.push({ text, style });
  });
  if (!spans.some((s) => s.text.trim())) return [];
  const [cx, cy] = [(p.x0 + p.x1) / 2, p.y - p.size * 0.3];
  const op = Math.max(...p.glyphs.map((g) => (g.op < 0 ? -1 - g.op : g.op)));
  const back = fills.filter((f) => f.op < op && f.x <= cx && f.x + f.w >= cx && f.y <= cy && f.y + f.h >= cy).pop()?.color;
  return [{ kind: 'text', x0: p.x0, x1: p.x1, top: p.y - p.size * 0.78, bottom: p.y + p.size * 0.22, base: p.y, size: p.size, spans, ops: [...new Set(p.glyphs.map((g) => g.op).filter((o) => o >= 0))], ...(back && back !== 'ffffff' ? { back } : {}), ...(second !== undefined ? { second } : {}) }];
}

export const sameStyle = (a: Style, b: Style): boolean =>
  a.font === b.font && Math.abs(a.size - b.size) < 0.6 && a.color === b.color && a.bold === b.bold && a.italic === b.italic && a.underline === b.underline && a.strike === b.strike && a.shift === b.shift;

const LONE_MARK = /^(?:[•●○◦▪■□▫◆◇➢➔→✓✔❖*–—-]|\d{1,3}[.)]|[a-zA-Z][.)]|[ivxIVX]{1,5}[.)])$/;
/** A bullet far from its text still belongs to that line */
function attachMarks(list: Segment[]): Segment[] {
  const gone = new Set<Segment>();
  for (const s of list) {
    if (!LONE_MARK.test(textOfSegment(s).trim())) continue;
    const next = list.filter((n) => n !== s && !gone.has(n) && Math.abs(n.base - s.base) < s.size * 0.25 && n.x0 >= s.x1).sort((a, b) => a.x0 - b.x0)[0];
    if (!next || next.x0 - s.x1 > Math.max(next.size, s.size) * 4 || LONE_MARK.test(textOfSegment(next).trim())) continue;
    next.second = next.x0;
    next.spans = [...s.spans, { ...next.spans[0]!, text: ` ${next.spans[0]!.text}` }, ...next.spans.slice(1)];
    next.x0 = s.x0;
    next.ops.push(...s.ops);
    gone.add(s);
  }
  return list.filter((s) => !gone.has(s));
}

/** Small raised or lowered text becomes part of the line it touches */
function attachScripts(list: Segment[]): Segment[] {
  const out = [...list];
  for (const s of list) {
    if (textOfSegment(s).length > 12 || !out.includes(s)) continue;
    const host = out.find((h) => h !== s && s.size < h.size * 0.82 && Math.abs(s.base - h.base) < h.size * 0.6 && Math.abs(s.base - h.base) > h.size * 0.08 && s.x0 >= h.x0 && s.x0 - h.x1 < h.size * 0.3 && s.x0 - h.x1 > -h.size * 0.2);
    if (!host) continue;
    const next = out.find((h) => h !== s && h !== host && Math.abs(h.base - host.base) < 0.5 && h.x0 >= s.x1 - 1 && h.x0 - s.x1 < h.size * 0.8);
    const shift = s.base < host.base ? 'super' : 'sub';
    host.spans.push(...s.spans.map((y) => ({ text: y.text, style: { ...y.style, size: Math.round(host.size * 2) / 2, shift: shift as 'super' | 'sub' } })));
    host.x1 = s.x1;
    host.ops.push(...s.ops);
    out.splice(out.indexOf(s), 1);
    if (next) {
      if (next.x0 - s.x1 > next.size * 0.15 && next.spans[0]) next.spans[0].text = ` ${next.spans[0].text}`;
      host.spans.push(...next.spans);
      host.x1 = next.x1;
      host.ops.push(...next.ops);
      out.splice(out.indexOf(next), 1);
    }
  }
  return out;
}

export interface TurnedText extends Box {
  text: string;
  angle: number;
}
/** Text at an angle, kept apart from the reading flow */
export function turnedText(c: PageContent): TurnedText[] {
  const out: Array<TurnedText & { endX: number; endY: number }> = [];
  for (const g of c.glyphs) {
    if (!g.angle) continue;
    const [x, y, w, h] = [Math.min(g.x0, g.x1) - g.size * 0.8, g.y - g.size, Math.abs(g.x1 - g.x0) + g.size * 1.6, g.size * 2];
    const last = out[out.length - 1];
    if (last && last.angle === g.angle && Math.hypot(g.x0 - last.endX, g.y - last.endY) < g.size * 2) {
      const [x1, y1] = [Math.max(last.x + last.w, x + w), Math.max(last.y + last.h, y + h)];
      last.text += g.ch;
      last.x = Math.min(last.x, x);
      last.y = Math.min(last.y, y);
      last.w = x1 - last.x;
      last.h = y1 - last.y;
      Object.assign(last, { endX: g.x1, endY: g.y });
    } else out.push({ text: g.ch, angle: g.angle, x, y, w, h, endX: g.x1, endY: g.y });
  }
  return out.filter((t) => t.text.trim()).map(({ text, angle, x, y, w, h }) => ({ text: text.trim(), angle, x, y, w, h }));
}
