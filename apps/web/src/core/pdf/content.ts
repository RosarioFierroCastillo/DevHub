import type { PDFPageProxy } from 'pdfjs-dist';
import type { Box } from '@/core/office/shapes';

/** Everything is measured in points from the top-left corner of the page as it is shown */
export interface PdfFontRef {
  name: string;
  bold: boolean;
  italic: boolean;
}
export interface Glyph {
  ch: string;
  x0: number;
  x1: number;
  /** Baseline */
  y: number;
  size: number;
  font: PdfFontRef;
  color: string;
  /** Position in the page's drawing order; negative when the letter is there but not visible */
  op: number;
  /** 0 for normal text, otherwise clockwise degrees */
  angle: number;
}
export interface Rule {
  /** Runs along x when horizontal, along y otherwise */
  horizontal: boolean;
  at: number;
  from: number;
  to: number;
  width: number;
  color: string;
}
export interface FillArea extends Box {
  color: string;
  op: number;
}
export interface PageContent {
  width: number;
  height: number;
  glyphs: Glyph[];
  rules: Rule[];
  fills: FillArea[];
  images: Array<Box & { op: number; pixels: number }>;
  /** Curves and diagonals: parts of logos and charts */
  strokes: Box[];
  /** Something other than white covers the whole page */
  background: boolean;
  /** Which operations write text, in order */
  textOps: number[];
  /** Letters whose code has no known character */
  unreadable: number;
}

/** The numbers pdf.js gives to the operations used here */
export interface OpCodes {
  [name: string]: number;
}
type Matrix = [number, number, number, number, number, number];
const times = (m: Matrix, n: Matrix): Matrix => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const apply = (m: Matrix, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

interface FontObject {
  name?: string;
  bold?: boolean;
  black?: boolean;
  italic?: boolean;
  isMonospace?: boolean;
  isSerifFont?: boolean;
  isType3Font?: boolean;
  vertical?: boolean;
  fontMatrix?: number[];
}
interface PdfGlyph {
  unicode?: string;
  width: number;
  isSpace?: boolean;
  vmetric?: number[];
}
interface State {
  ctm: Matrix;
  /** Visible part of the page */
  clip: Box;
  /** The fill is a gradient or a texture, not a colour */
  pattern: boolean;
  fill: string;
  stroke: string;
  lineWidth: number;
  alpha: number;
  font: PdfFontRef;
  matrix0: number;
  size: number;
  direction: number;
  vertical: boolean;
  charSpace: number;
  wordSpace: number;
  scale: number;
  leading: number;
  rise: number;
  mode: number;
  tm: Matrix;
  x: number;
  y: number;
  lineX: number;
  lineY: number;
}

/** Turns a PostScript name such as ABCDEF+TimesNewRomanPS-BoldMT into the name of an installed font */
export function familyName(raw: string, serif = false, mono = false): string {
  const name = raw.replace(/^[A-Z]{6}\+/, '').replace(/,.*$/, '');
  const key = name.toLowerCase().replace(/[\s_-]/g, '');
  const known: Array<[RegExp, string]> = [
    [/^(?:timesnewroman|times|tinos|liberationserif|nimbusrom|nimbusroman|stixgeneral|cmr|lmroman|sfrm)/, 'Times New Roman'], [/^(?:arialnarrow|helveticanarrow|liberationsansnarrow)/, 'Arial Narrow'],
    [/^(?:arial|helvetica|liberationsans|nimbussans|arimo|freesans)/, 'Arial'], [/^(?:couriernew|courier|liberationmono|nimbusmono|cousine|cmtt)/, 'Courier New'], [/^(?:calibri|carlito)/, 'Calibri'], [/^(?:cambria|caladea)/, 'Cambria'],
    [/^segoeui/, 'Segoe UI'], [/^verdana/, 'Verdana'], [/^tahoma/, 'Tahoma'], [/^georgia/, 'Georgia'], [/^trebuchet/, 'Trebuchet MS'], [/^consolas/, 'Consolas'], [/^garamond/, 'Garamond'], [/^centurygothic/, 'Century Gothic'],
    [/^(?:palatino|bookantiqua)/, 'Palatino Linotype'], [/^candara/, 'Candara'], [/^corbel/, 'Corbel'], [/^constantia/, 'Constantia'], [/^comicsans/, 'Comic Sans MS'], [/^aptosdisplay/, 'Aptos Display'], [/^aptosnarrow/, 'Aptos Narrow'], [/^aptos/, 'Aptos'], [/^franklin/, 'Franklin Gothic Book'],
  ];
  const hit = known.find(([re]) => re.test(key));
  if (hit) return hit[1];
  const clean = name.replace(/[-_](?:bold|italic|oblique|regular|medium|light|semi|black|thin|roman|book|demi|extra|cond|mt|ps|w\d).*$/i, '').replace(/(?:PS)?MT$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').trim();
  // Names made up by the program that wrote the PDF say nothing
  if (!clean || /^(?:g_|font|f\d|ttf?\d|cid|t\d|type3)/i.test(clean) || !/^[\w .-]{3,40}$/.test(clean)) return mono ? 'Courier New' : serif ? 'Times New Roman' : 'Arial';
  return clean;
}

const hexOf = (v: unknown): string | null => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.slice(1).toLowerCase() : null);

/** Replays the page's drawing operations and notes what each one leaves on the page */
export async function readPage(page: PDFPageProxy, OPS: OpCodes): Promise<PageContent> {
  const view = page.getViewport({ scale: 1 });
  const list = await page.getOperatorList();
  const layers = (await (page as unknown as { _transport?: { getOptionalContentConfig?: (o: object) => Promise<{ isVisible(g: unknown): boolean }> } })._transport?.getOptionalContentConfig?.({ renderingIntent: 2 }).catch(() => null)) ?? null;
  const out: PageContent = { width: view.width, height: view.height, glyphs: [], rules: [], fills: [], images: [], strokes: [], textOps: [], background: false, unreadable: 0 };
  const fonts = new Map<string, { ref: PdfFontRef; matrix0: number; vertical: boolean }>();
  const font = async (id: string) => {
    let f = fonts.get(id);
    if (!f) {
      const o = await new Promise<FontObject>((resolve) => {
        const timer = setTimeout(() => resolve({}), 4000);
        page.commonObjs.get(id, (x: FontObject | null) => {
          clearTimeout(timer);
          resolve(x ?? {});
        });
      });
      const name = o.name ?? '';
      f = {
        ref: { name: familyName(name, o.isSerifFont, o.isMonospace), bold: o.bold === true || o.black === true || /bold|black|heavy|demi/i.test(name), italic: o.italic === true || /italic|oblique/i.test(name) },
        matrix0: o.fontMatrix?.[0] || 0.001, vertical: o.vertical === true,
      };
      fonts.set(id, f);
    }
    return f;
  };
  const plain: PdfFontRef = { name: 'Arial', bold: false, italic: false };
  const base = view.transform as Matrix;
  let s: State = {
    ctm: base, clip: { x: 0, y: 0, w: view.width, h: view.height }, pattern: false, fill: '000000', stroke: '000000', lineWidth: 1, alpha: 1, font: plain, matrix0: 0.001, size: 0, direction: 1, vertical: false, charSpace: 0, wordSpace: 0, scale: 1, leading: 0, rise: 0, mode: 0, tm: [1, 0, 0, 1, 0, 0], x: 0, y: 0, lineX: 0, lineY: 0,
  };
  const stack: State[] = [];
  const marks: boolean[] = [];
  const clips: number[] = [];
  let hidden = 0;
  const inPage = (b: Box) => b.x + b.w > 0 && b.y + b.h > 0 && b.x < out.width && b.y < out.height;
  const bounds = (m: Matrix, x0: number, y0: number, x1: number, y1: number): Box => {
    const p = [apply(m, x0, y0), apply(m, x1, y0), apply(m, x0, y1), apply(m, x1, y1)];
    const [xs, ys] = [p.map((q) => q[0]), p.map((q) => q[1])];
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  };
  const cut = (a: Box, b: Box): Box => {
    const [x, y] = [Math.max(a.x, b.x), Math.max(a.y, b.y)];
    return { x, y, w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x), h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y) };
  };
  const clipTo = (box: ArrayLike<number> | null | undefined) => {
    if (box) s.clip = cut(s.clip, bounds(s.ctm, box[0]!, box[1]!, box[2]!, box[3]!));
  };
  const covers = (b: Box) => b.w * b.h > out.width * out.height * 0.85;
  /** A gradient or a texture: only a picture can keep it */
  const textured = (b: Box) => {
    if (covers(b)) out.background = true;
    else if (b.w > 3 && b.h > 3) out.strokes.push(b);
  };
  let clipping = false;
  const image = (op: number, w = 1, h = 1, m = s.ctm) => {
    const whole = bounds(m, 0, 0, 1, 1);
    const b = cut(whole, s.clip);
    if (hidden === 0 && b.w > 3 && b.h > 3) out.images.push({ ...b, op, pixels: Math.max(w / whole.w, h / whole.h) });
  };

  const path = (op: number, kind: number, data: ArrayLike<number>) => {
    if (hidden || s.alpha < 0.05) return;
    const filled = [OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke].includes(kind);
    const stroked = [OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke].includes(kind);
    if (!filled && !stroked) return;
    const lineWidth = Math.max(0.25, s.lineWidth * Math.sqrt(Math.abs(s.ctm[0] * s.ctm[3] - s.ctm[1] * s.ctm[2])));
    type Pt = [number, number];
    let points: Pt[] = [];
    let curved = false;
    const finish = () => {
      if (points.length < 2) {
        points = [];
        curved = false;
        return;
      }
      const xs = points.map((p) => p[0]);
      const ys = points.map((p) => p[1]);
      const whole: Box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
      const b = cut(whole, s.clip);
      const seen = whole.x <= s.clip.x + s.clip.w && whole.x + whole.w >= s.clip.x && whole.y <= s.clip.y + s.clip.h && whole.y + whole.h >= s.clip.y;
      const straight = !curved && points.every((p, i) => i === 0 || Math.abs(p[0] - points[i - 1]![0]) < 0.4 || Math.abs(p[1] - points[i - 1]![1]) < 0.4);
      if (seen && inPage(whole)) {
        if (filled && s.pattern) textured(b);
        else if (!straight) {
          if (b.w + b.h > 2) out.strokes.push(b);
        } else {
          if (filled && b.w > 0 && b.h > 0) {
            if (b.h <= 3 && b.w > 4) out.rules.push({ horizontal: true, at: b.y + b.h / 2, from: b.x, to: b.x + b.w, width: b.h, color: s.fill });
            else if (b.w <= 3 && b.h > 4) out.rules.push({ horizontal: false, at: b.x + b.w / 2, from: b.y, to: b.y + b.h, width: b.w, color: s.fill });
            else if (b.w > 3 && b.h > 3) {
              if (covers(b)) out.background = s.fill !== 'ffffff';
              else out.fills.push({ ...b, color: s.fill, op });
            }
          }
          if (stroked) {
            for (let i = 1; i < points.length; i++) {
              const [p, q] = [points[i - 1]!, points[i]!];
              const horizontal = Math.abs(p[1] - q[1]) < 0.4;
              const [from, to] = horizontal ? [Math.min(p[0], q[0]), Math.max(p[0], q[0])] : [Math.min(p[1], q[1]), Math.max(p[1], q[1])];
              const at = horizontal ? (p[1] + q[1]) / 2 : (p[0] + q[0]) / 2;
              const [k, along, across] = horizontal ? [s.clip.y, s.clip.x, s.clip.h] : [s.clip.x, s.clip.y, s.clip.w];
              const [lo, hi] = [Math.max(from, along), Math.min(to, along + (horizontal ? s.clip.w : s.clip.h))];
              if (hi - lo > 3 && at > k - 1 && at < k + across + 1) out.rules.push({ horizontal, at, from: lo, to: hi, width: lineWidth, color: s.stroke });
            }
          }
        }
      }
      points = [];
      curved = false;
    };
    let start: Pt = [0, 0];
    for (let i = 0; i < data.length; ) {
      const c = data[i++]!;
      const next = (): Pt => apply(s.ctm, data[i++]!, data[i++]!);
      if (c === 0) {
        finish();
        start = next();
        points.push(start);
      } else if (c === 1) points.push(next());
      else if (c === 2 || c === 3) {
        curved = true;
        if (c === 2) points.push(next());
        points.push(next(), next());
      } else if (c === 4) points.push(start);
      else break;
    }
    finish();
  };

  const show = (op: number, glyphs: Array<PdfGlyph | number | null>) => {
    if (s.size === 0) return;
    const advance = s.size * s.matrix0;
    const h = s.scale * s.direction;
    const m = times(s.ctm, s.tm);
    const angle = (Math.atan2(m[1] * s.direction, m[0] * s.direction) * 180) / Math.PI;
    const flipped = m[0] * m[3] - m[1] * m[2] > 0;
    const size = s.size * Math.hypot(m[2], m[3]);
    let x = 0;
    for (const g of glyphs) {
      if (g === null) continue;
      if (typeof g === 'number') {
        x += ((s.vertical ? 1 : -1) * g * s.size) / 1000;
        continue;
      }
      const spacing = (g.isSpace ? s.wordSpace : 0) + s.charSpace;
      const w = s.vertical ? (g.vmetric ? -g.vmetric[0]! * advance : -s.size) : g.width * advance;
      const ch = g.unicode ?? '';
      if (hidden === 0 && s.alpha > 0.05) {
        const [ax, ay] = s.vertical ? apply(m, s.x - (g.width * advance) / 2, s.y - x - s.size * 0.88) : apply(m, s.x + x * h, s.y + s.rise);
        const [bx, by] = s.vertical ? [ax + g.width * advance * Math.hypot(m[0], m[1]), ay] : apply(m, s.x + (x + w) * h, s.y + s.rise);
        const bad = /^[\u0000-\u001f\ue000-\uf8ff\ufffd]?$/.test(ch); // eslint-disable-line no-control-regex
        if (bad) out.unreadable++;
        else if (size > 0.5 && (ax + bx) / 2 >= s.clip.x - 1 && (ax + bx) / 2 <= s.clip.x + s.clip.w + 1 && ay - size * 0.3 >= s.clip.y - 1 && ay - size * 0.3 <= s.clip.y + s.clip.h + 1) {
          const tilt = Math.abs(angle) < 2 || s.vertical ? 0 : (Math.round(angle) + 360) % 360;
          out.glyphs.push({ ch, x0: tilt ? ax : Math.min(ax, bx), x1: tilt ? bx : Math.max(ax, bx), y: tilt ? (ay + by) / 2 : ay, size, font: s.font, color: s.mode === 1 || s.mode === 5 ? s.stroke : s.fill, op: s.mode === 3 || flipped ? -1 - op : op, angle: tilt });
        }
      }
      x += w + (s.vertical ? -1 : 1) * spacing * (s.vertical ? 1 : s.direction);
    }
    if (s.vertical) s.y -= x;
    else s.x += x * h;
  };

  for (let i = 0; i < list.fnArray.length; i++) {
    const fn = list.fnArray[i]!;
    const a = (list.argsArray[i] ?? []) as unknown[];
    const n = a as number[];
    switch (fn) {
      case OPS.save: stack.push({ ...s }); break;
      case OPS.restore: s = stack.pop() ?? s; break;
      case OPS.transform: s = { ...s, ctm: times(s.ctm, n as unknown as Matrix) }; break;
      case OPS.paintFormXObjectBegin:
        stack.push({ ...s });
        if (a[0]) s = { ...s, ctm: times(s.ctm, Array.from(a[0] as ArrayLike<number>) as Matrix) };
        clipTo(a[1] as ArrayLike<number> | null);
        break;
      case OPS.clip: case OPS.eoClip: clipping = true; break;
      case OPS.shadingFill: if (!hidden) textured(s.clip); break;
      case OPS.paintFormXObjectEnd: s = stack.pop() ?? s; break;
      // Its matrix comes again in the form that always follows
      case OPS.beginGroup: stack.push({ ...s }); break;
      case OPS.endGroup: s = stack.pop() ?? s; break;
      case OPS.beginAnnotation: {
        clips.push(stack.length);
        stack.push({ ...s });
        s = { ...s, ctm: base, fill: '000000', stroke: '000000', alpha: 1, tm: [1, 0, 0, 1, 0, 0] };
        for (const m of [a[2], a[3]]) if (m) s.ctm = times(s.ctm, Array.from(m as ArrayLike<number>) as Matrix);
        break;
      }
      case OPS.endAnnotation: {
        const depth = clips.pop() ?? 0;
        s = stack[depth] ?? s;
        stack.length = depth;
        break;
      }
      case OPS.beginMarkedContentProps: {
        const off = a[0] === 'OC' && layers !== null && !layers.isVisible(a[1]);
        marks.push(off);
        if (off) hidden++;
        break;
      }
      case OPS.beginMarkedContent: marks.push(false); break;
      case OPS.endMarkedContent: if (marks.pop()) hidden--; break;
      case OPS.setLineWidth: s.lineWidth = n[0]!; break;
      case OPS.setGState:
        for (const [key, value] of (a[0] as Array<[string, unknown]>) ?? []) {
          if (key === 'ca') s.alpha = Number(value);
          else if (key === 'LW') s.lineWidth = Number(value);
          else if (key === 'Font') {
            const [id, size] = value as [string, number];
            const f = await font(id);
            Object.assign(s, { font: f.ref, matrix0: f.matrix0, vertical: f.vertical, size: Math.abs(size), direction: size < 0 ? -1 : 1 });
          }
        }
        break;
      case OPS.setFillRGBColor: s.fill = hexOf(a[0]) ?? s.fill; s.pattern = false; break;
      case OPS.setStrokeRGBColor: s.stroke = hexOf(a[0]) ?? s.stroke; break;
      case OPS.setFillColorN: {
        const colour = hexOf(a[0]);
        s.fill = colour ?? hexOf(a[1]) ?? '808080';
        s.pattern = colour === null;
        break;
      }
      case OPS.setStrokeColorN: s.stroke = hexOf(a[0]) ?? '808080'; break;
      case OPS.beginText: Object.assign(s, { tm: [1, 0, 0, 1, 0, 0], x: 0, y: 0, lineX: 0, lineY: 0 }); break;
      case OPS.setCharSpacing: s.charSpace = n[0]!; break;
      case OPS.setWordSpacing: s.wordSpace = n[0]!; break;
      case OPS.setHScale: s.scale = n[0]! / 100; break;
      case OPS.setLeading: s.leading = -n[0]!; break;
      case OPS.setTextRise: s.rise = n[0]!; break;
      case OPS.setTextRenderingMode: s.mode = n[0]!; break;
      case OPS.setFont: {
        const f = await font(a[0] as string);
        Object.assign(s, { font: f.ref, matrix0: f.matrix0, vertical: f.vertical, size: Math.abs(n[1]!), direction: n[1]! < 0 ? -1 : 1 });
        break;
      }
      case OPS.setTextMatrix: Object.assign(s, { tm: Array.from((a.length === 1 ? a[0] : a) as ArrayLike<number>), x: 0, y: 0, lineX: 0, lineY: 0 }); break;
      case OPS.moveText: case OPS.setLeadingMoveText:
        if (fn === OPS.setLeadingMoveText) s.leading = n[1]!;
        s.x = s.lineX += n[0]!;
        s.y = s.lineY += n[1]!;
        break;
      case OPS.nextLine:
        s.x = s.lineX;
        s.y = s.lineY += s.leading;
        break;
      case OPS.showText:
        out.textOps.push(i);
        show(i, a[0] as Array<PdfGlyph | number>);
        break;
      case OPS.constructPath: {
        const data = (a[1] as Array<ArrayLike<number> | null> | null)?.[0];
        if (data && 'length' in data) path(i, n[0]!, data);
        if (clipping) clipTo(a[2] as ArrayLike<number> | null);
        clipping = false;
        break;
      }
      case OPS.paintImageXObject: image(i, n[1], n[2]); break;
      case OPS.paintImageMaskXObject: case OPS.paintInlineImageXObject: {
        const d = a[0] as { width?: number; height?: number };
        image(i, d?.width, d?.height);
        break;
      }
      case OPS.paintImageXObjectRepeat: {
        const spots = a[3] as ArrayLike<number>;
        for (let k = 0; k < spots.length; k += 2) image(i, 1, 1, times(s.ctm, [n[1]!, 0, 0, n[2]!, spots[k]!, spots[k + 1]!]));
        break;
      }
    }
  }
  return out;
}
