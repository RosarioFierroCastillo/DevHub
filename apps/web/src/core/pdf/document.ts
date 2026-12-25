import type { Box } from '@/core/office/shapes';
import type { PageContent } from './content';
import { layoutPage, type PageBlock, type PageLayout, type TextBlock } from './layout';
import { buildSegments, textOfSegment, type Segment } from './lines';

/** Marks where Word should write the number of the page */
export const PAGE_MARK = '\u0001';

export interface PdfDocumentLayout {
  pages: PageLayout[];
  header: PageBlock[];
  footer: PageBlock[];
  /** The first page does not show the header and footer */
  plainFirst: boolean;
}

/** The size of most of the text */
export function bodySize(pages: PageLayout[]): number {
  const sizes = new Map<number, number>();
  for (const p of pages) for (const b of p.blocks) if (b.kind === 'text') sizes.set(b.size, (sizes.get(b.size) ?? 0) + b.spans.reduce((n, s) => n + s.text.length, 0));
  return [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 11;
}
/** 1 to 3 for headings, 0 for ordinary text */
export function headingLevel(b: TextBlock, body: number): number {
  const ratio = b.size / body;
  const chars = b.spans.reduce((n, s) => n + s.text.length, 0);
  if (chars > 160 || b.lines > 3 || chars < 2 || b.bullet) return 0;
  if (ratio >= 1.6) return 1;
  if (ratio >= 1.25) return 2;
  return ratio >= 1.1 && b.spans.every((s) => s.style.bold || !s.text.trim()) ? 3 : 0;
}

interface Repeated {
  /** The same line on every page, by page number */
  pages: Map<number, Segment>;
  top: boolean;
}
/** The same words at the same distance from the edge */
const keyOf = (s: Segment, height: number) => `${textOfSegment(s).replace(/\d+/g, '#').trim()}|${Math.round((s.base < height / 2 ? s.base : s.base - height) / 4)}`;

/** Finds the lines that repeat at the top and the bottom of the pages */
function findRepeated(pages: PageContent[]): Repeated[] {
  if (pages.length < 2) return [];
  const found = new Map<string, Repeated>();
  pages.forEach((c, n) => {
    const edge = (y: number) => y < c.height * 0.11 || y > c.height * 0.89;
    const near = c.glyphs.filter((g) => !g.angle && edge(g.y));
    for (const s of buildSegments(near, [], [])) {
      const key = keyOf(s, c.height);
      const r = found.get(key) ?? { pages: new Map(), top: s.base < c.height / 2 };
      r.pages.set(n, s);
      found.set(key, r);
    }
  });
  const least = Math.max(2, Math.ceil((pages.length - 1) * 0.6));
  return [...found.values()].filter((r) => r.pages.size >= least);
}

/** Replaces the number that grows with the page */
function withPageMark(r: Repeated): Segment {
  const [first, sample] = [...r.pages][0]!;
  const numbers = (s: Segment) => (textOfSegment(s).match(/\d+/g) ?? []).map(Number);
  const start = numbers(sample);
  const moving = start.findIndex((v, i) => [...r.pages].every(([n, s]) => numbers(s)[i] === v + n - first));
  if (moving < 0 || r.pages.size < 2) return sample;
  let seen = -1;
  return { ...sample, spans: sample.spans.map((x) => ({ ...x, text: x.text.replace(/\d+/g, (d) => (++seen === moving ? PAGE_MARK : d)) })) };
}

export async function layoutDocument(pages: PageContent[], o: { headers: boolean; cells?: boolean; tick: () => Promise<void> }): Promise<PdfDocumentLayout> {
  const repeated = o.headers ? findRepeated(pages) : [];
  const keys = new Set(repeated.flatMap((r) => [...r.pages].slice(0, 1).map(([n, s]) => keyOf(s, pages[n]!.height))));
  // Pages of the same width share their side margins, so paragraphs line up through the document
  const sides = new Map<number, { x0: number; x1: number }>();
  for (const c of pages) {
    const flat = c.glyphs.filter((g) => !g.angle && g.ch.trim());
    if (!flat.length) continue;
    const key = Math.round(c.width);
    const s = sides.get(key) ?? { x0: Infinity, x1: 0 };
    sides.set(key, { x0: Math.max(0, Math.min(s.x0, ...minmax(flat.map((g) => g.x0)))), x1: Math.min(c.width, Math.max(s.x1, ...minmax(flat.map((g) => g.x1)))) });
  }
  const out: PageLayout[] = [];
  for (const c of pages) {
    await o.tick();
    out.push(layoutPage(c, { skip: (s) => keys.has(keyOf(s, c.height)), cells: o.cells ?? false, ...sides.get(Math.round(c.width)) }));
  }
  const part = (top: boolean): PageBlock[] => {
    const list = repeated.filter((r) => r.top === top).map(withPageMark);
    if (!list.length) return [];
    const c = pages[[...repeated.find((r) => r.top === top)!.pages.keys()][0]!]!;
    return layoutSegments(list, c, sides.get(Math.round(c.width)));
  };
  return { pages: out, header: part(true), footer: part(false), plainFirst: repeated.length > 0 && repeated.every((r) => !r.pages.has(0)) };
}
const minmax = (v: number[]): [number, number] => v.reduce<[number, number]>((a, x) => [Math.min(a[0], x), Math.max(a[1], x)], [Infinity, -Infinity]);

function layoutSegments(list: Segment[], c: PageContent, sides?: { x0: number; x1: number }): PageBlock[] {
  return layoutPage({ ...c, glyphs: list.flatMap((s) => fakeGlyphs(s)), rules: [], fills: [], images: [], strokes: [], background: false, unreadable: 0 }, sides).blocks;
}
/** One wide letter per span is enough to lay out a line that is already known */
function fakeGlyphs(s: Segment): PageContent['glyphs'] {
  const total = Math.max(1, textOfSegment(s).length);
  const step = (s.x1 - s.x0) / total;
  let at = s.x0;
  return s.spans.flatMap((x) => [...x.text].map((ch) => {
    const g = { ch, x0: at, x1: at + step, y: s.base, size: s.size, font: { name: x.style.font, bold: x.style.bold, italic: x.style.italic }, color: x.style.color, op: 0, angle: 0 };
    at += step;
    return g;
  }));
}

/** Which text operations must disappear so a picture of the page shows no loose text */
export function hiddenText(c: PageContent, layout: PageLayout, keepTurned = false): Set<number> {
  const kept = (b: Box, x: number, y: number) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  const order = new Map(c.textOps.map((op, i) => [op, i]));
  const out = new Set(c.textOps.map((_, i) => i));
  // What stays in a picture: the labels of a chart and the text at an angle
  for (const g of c.glyphs) if (g.angle % 90 !== 0 || (keepTurned && g.angle) || layout.charts.some((d) => kept(d, (g.x0 + g.x1) / 2, g.y - g.size * 0.3))) out.delete(order.get(g.op) ?? -1);
  return out;
}
