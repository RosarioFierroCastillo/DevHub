import {
  appendBezierCurve, beginText, clip, closePath, concatTransformationMatrix, drawObject, endPath, endText, fill, lineTo, moveTo, PDFDict, PDFDocument, PDFName, PDFOperator, PDFOperatorNames,
  PDFString, popGraphicsState, pushGraphicsState, rectangle, setCharacterSqueeze, setDashPattern, setFillingRgbColor, setFontAndSize, setGraphicsState, setLineWidth, setStrokingRgbColor,
  setTextMatrix, setWordSpacing, showText, stroke, type PDFImage, type PDFPage, type PDFRef,
} from 'pdf-lib';
import { imageSize, sniffType } from '@/core/files/binary';
import { toRgb } from './color';
import { fontInfo, fontKey, type Chunk, type FontBank } from './fonts';
import type { Crop, Picture, Stroke, TextStyle } from './model';

export type Outline = Array<['M' | 'L', number, number] | ['C', number, number, number, number, number, number] | ['Z']>;

/** Turns a format that PDF cannot hold (GIF, WebP, BMP, SVG…) into PNG; null when it is not possible */
export type ImageConverter = (bytes: Uint8Array, type: string) => Promise<Uint8Array | null>;

export class PictureStore {
  private readonly cache = new Map<Uint8Array, Promise<Picture | null>>();
  /** How many pictures could not be read */
  failed = 0;
  constructor(private readonly pdf: PDFDocument, private readonly convert?: ImageConverter) {}

  load(bytes: Uint8Array | undefined, type = ''): Promise<Picture | null> {
    if (!bytes) return Promise.resolve(null);
    let p = this.cache.get(bytes);
    if (!p) {
      p = this.embed(bytes, type).then((r) => {
        if (!r) this.failed++;
        return r;
      });
      this.cache.set(bytes, p);
    }
    return p;
  }
  private async embed(bytes: Uint8Array, type: string): Promise<Picture | null> {
    try {
      const kind = sniffType(bytes);
      if (kind !== 'png' && kind !== 'jpeg') {
        const png = await this.convert?.(bytes, type);
        return png ? await this.embed(png, 'image/png') : null;
      }
      const size = imageSize(bytes);
      if (size && size.width * size.height > 60_000_000) return null;
      const image: PDFImage = kind === 'png' ? await this.pdf.embedPng(bytes) : await this.pdf.embedJpg(bytes);
      return { image, width: image.width, height: image.height };
    } catch {
      return null;
    }
  }
}

/** Draws on a page with the origin at the top-left corner, like a screen */
export class Sheet {
  private readonly front: PDFOperator[] = [];
  private readonly back: PDFOperator[] = [];
  private ops = this.front;
  private readonly names = new Set<string>();
  private readonly drawn = new Set<string>();
  private depth = 0;
  private view = { k: 1, x: 0, y: 0 };

  constructor(readonly page: PDFPage, private readonly bank: FontBank) {}
  get width() {
    return this.page.getWidth();
  }
  get height() {
    return this.page.getHeight();
  }
  /** Runs a drawing underneath everything else on the page */
  behind(draw: () => void): void {
    const before = this.ops;
    this.ops = this.back;
    draw();
    this.ops = before;
  }
  private y(v: number): number {
    return this.height - v;
  }
  private fillColor(hex: string): void {
    const [r, g, b] = toRgb(hex);
    this.ops.push(setFillingRgbColor(r / 255, g / 255, b / 255));
  }
  private strokeWith(s: Stroke): void {
    const [r, g, b] = toRgb(s.color);
    this.ops.push(setStrokingRgbColor(r / 255, g / 255, b / 255), setLineWidth(s.width), setDashPattern(s.dash ? [s.width * 3, s.width * 2] : [], 0));
  }
  private resource(key: PDFName, add: () => void): void {
    if (this.names.has(key.toString())) return;
    this.names.add(key.toString());
    add();
  }
  private opacity(value: number): void {
    if (value >= 1) return;
    const key = PDFName.of(`O_${Math.round(value * 100)}`);
    this.resource(key, () => this.page.node.setExtGState(key, this.page.doc.context.obj({ Type: 'ExtGState', ca: value, CA: value })));
    this.ops.push(setGraphicsState(key));
  }
  save(): void {
    this.depth++;
    this.ops.push(pushGraphicsState());
  }
  restore(): void {
    this.ops.push(popGraphicsState());
    if (--this.depth === 0) this.view = { k: 1, x: 0, y: 0 };
  }
  /** Turns (clockwise degrees) and mirrors what follows around a point */
  turn(cx: number, cy: number, angle: number, flipX = false, flipY = false): void {
    const a = (-angle * Math.PI) / 180;
    const [sx, sy] = [flipX ? -1 : 1, flipY ? -1 : 1];
    const m = [Math.cos(a) * sx, Math.sin(a) * sx, -Math.sin(a) * sy, Math.cos(a) * sy] as const;
    const [x, y] = [cx, this.y(cy)];
    this.ops.push(concatTransformationMatrix(m[0], m[1], m[2], m[3], x - m[0] * x - m[2] * y, y - m[1] * x - m[3] * y));
  }
  /** Shows what follows at another size, with its corner at a point of the page. Use it inside save and restore. */
  zoom(k: number, x: number, y: number): void {
    this.view = { k, x, y };
    this.drawn.clear();
    this.ops.push(concatTransformationMatrix(k, 0, 0, k, x, this.height - y - k * this.height));
  }
  clipPath(path: Outline): void {
    this.trace(path);
    this.ops.push(clip(), endPath());
  }
  /** A colour change along a direction (degrees, clockwise from left to right) inside an outline */
  gradient(path: Outline, r: { x: number; y: number; w: number; h: number }, angle: number, stops: Array<{ at: number; color: string }>): void {
    const { context } = this.page.doc;
    const rgb = (hex: string) => toRgb(hex).map((v) => v / 255);
    const list = [...stops].sort((a, b) => a.at - b.at);
    if (list[0]!.at > 0) list.unshift({ ...list[0]!, at: 0 });
    if (list[list.length - 1]!.at < 1) list.push({ ...list[list.length - 1]!, at: 1 });
    const parts = list.slice(1).map((s, i) => context.obj({ FunctionType: 2, Domain: [0, 1], C0: rgb(list[i]!.color), C1: rgb(s.color), N: 1 }));
    const fn = parts.length === 1 ? parts[0]! : context.obj({ FunctionType: 3, Domain: [0, 1], Functions: parts, Bounds: list.slice(1, -1).map((s) => s.at), Encode: parts.flatMap(() => [0, 1]) });
    const a = (angle * Math.PI) / 180;
    const [dx, dy] = [Math.cos(a), Math.sin(a)];
    const reach = (Math.abs(r.w * dx) + Math.abs(r.h * dy)) / 2;
    const [cx, cy] = [r.x + r.w / 2, r.y + r.h / 2];
    const ref = context.register(context.obj({ ShadingType: 2, ColorSpace: 'DeviceRGB', Coords: [cx - dx * reach, this.y(cy - dy * reach), cx + dx * reach, this.y(cy + dy * reach)], Function: fn, Extend: [true, true] }));
    const key = PDFName.of(`S_${ref.objectNumber}`);
    const res = this.page.node.Resources()!;
    if (!res.has(PDFName.of('Shading'))) res.set(PDFName.of('Shading'), context.obj({}));
    res.lookup(PDFName.of('Shading'), PDFDict).set(key, ref);
    this.save();
    this.clipPath(path);
    this.ops.push(PDFOperator.of('sh' as PDFOperatorNames, [key]));
    this.restore();
  }
  clipRect(x: number, y: number, w: number, h: number): void {
    this.ops.push(rectangle(x, this.y(y + h), w, h), clip(), endPath());
  }
  rect(x: number, y: number, w: number, h: number, color: string, opacity = 1): void {
    if (w <= 0 || h <= 0) return;
    if (opacity < 1) this.save();
    this.opacity(opacity);
    this.fillColor(color);
    this.ops.push(rectangle(x, this.y(y + h), w, h), fill());
    if (opacity < 1) this.restore();
  }
  line(x1: number, y1: number, x2: number, y2: number, s: Stroke): void {
    if (s.width <= 0) return;
    // Neighbouring cells share their border: drawing it twice would make it look thicker
    const key = [x1, y1, x2, y2].map((v) => Math.round(v * 5)).join() + s.color + s.width;
    if (this.drawn.has(key)) return;
    this.drawn.add(key);
    this.strokeWith(s);
    this.ops.push(moveTo(x1, this.y(y1)), lineTo(x2, this.y(y2)), stroke());
  }
  private trace(path: Outline): void {
    for (const s of path) {
      if (s[0] === 'M') this.ops.push(moveTo(s[1], this.y(s[2])));
      else if (s[0] === 'L') this.ops.push(lineTo(s[1], this.y(s[2])));
      else if (s[0] === 'C') this.ops.push(appendBezierCurve(s[1], this.y(s[2]), s[3], this.y(s[4]), s[5], this.y(s[6])));
      else this.ops.push(closePath());
    }
  }
  shape(path: Outline, paint: { fill?: string; opacity?: number; stroke?: Stroke }): void {
    this.save();
    this.opacity(paint.opacity ?? 1);
    if (paint.fill) {
      this.fillColor(paint.fill);
      this.trace(path);
      this.ops.push(fill());
    }
    if (paint.stroke) {
      this.strokeWith(paint.stroke);
      this.trace(path);
      this.ops.push(stroke());
    }
    this.restore();
  }
  image(p: Picture, x: number, y: number, w: number, h: number, crop?: Crop): void {
    if (w <= 0 || h <= 0) return;
    const key = PDFName.of(`I_${p.image.ref.objectNumber}`);
    this.resource(key, () => this.page.node.setXObject(key, p.image.ref));
    this.save();
    let box = [x, y, w, h] as const;
    if (crop?.some((c) => c !== 0)) {
      this.clipRect(x, y, w, h);
      const [fw, fh] = [w / Math.max(0.01, 1 - crop[0] - crop[2]), h / Math.max(0.01, 1 - crop[1] - crop[3])];
      box = [x - crop[0] * fw, y - crop[1] * fh, fw, fh];
    }
    this.ops.push(concatTransformationMatrix(box[2], 0, 0, box[3], box[0], this.y(box[1] + box[3])), drawObject(key));
    this.restore();
  }
  /** Writes chunks on one baseline and returns the width used */
  text(chunks: Chunk[], x: number, baseline: number, s: TextStyle, size: number, wordSpace = 0): number {
    const squeeze = fontInfo(s.font).squeeze;
    let at = x;
    this.fillColor(s.color);
    for (const c of chunks) {
      const key = fontKey(c.font);
      this.resource(key, () => this.page.node.setFontDictionary(key, c.font.ref as PDFRef));
      const scale = c.font.simple && c.font.key !== 'dingbats' ? squeeze : 1;
      const spaces = wordSpace ? c.text.split(' ').length - 1 : 0;
      // Two-byte fonts ignore word spacing, so their words are placed one by one
      const parts = spaces && !c.font.simple ? c.text.split(/(?<= )/) : [c.text];
      this.ops.push(beginText(), setFontAndSize(key, size), setCharacterSqueeze(scale * 100), setWordSpacing(parts.length === 1 && spaces ? wordSpace / scale : 0));
      for (const part of parts) {
        this.ops.push(setTextMatrix(1, 0, 0, 1, at, this.y(baseline)), showText(c.font.encode(part)));
        const w = parts.length === 1 ? c.width : [...part].reduce((n, ch) => n + (c.font.width(ch) ?? 0), 0);
        at += w * size * scale + (parts.length === 1 ? spaces : part.endsWith(' ') ? 1 : 0) * wordSpace;
      }
      this.ops.push(endText());
    }
    return at - x;
  }
  link(x: number, y: number, w: number, h: number, address: string): void {
    if (!/^(?:https?:\/\/|mailto:)/i.test(address)) return;
    const { context } = this.page.doc;
    const { k, x: ox, y: oy } = this.view;
    [x, y, w, h] = [ox + x * k, oy + y * k, w * k, h * k];
    this.page.node.addAnnot(
      context.register(context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [x, this.y(y + h), x + w, this.y(y)], Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: PDFString.of(encodeURI(decodeSafe(address)).replace(/[()\\]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)) } }))
    );
  }
  measure(text: string, s: TextStyle): { chunks: Chunk[]; width: number } {
    const info = fontInfo(s.font);
    return measureText(this.bank, text, s, info);
  }
  flush(): void {
    this.page.pushOperators(pushGraphicsState(), ...this.back, popGraphicsState(), ...this.front);
  }
}

const decodeSafe = (a: string): string => {
  try {
    return decodeURI(a);
  } catch {
    return a;
  }
};

export const drawnSize = (s: TextStyle): number => (s.shift ? s.size * 0.65 : s.size);
export function measureText(bank: FontBank, text: string, s: TextStyle, info = fontInfo(s.font)): { chunks: Chunk[]; width: number } {
  const chunks = bank.chunks(text, info, s.bold === true, s.italic === true);
  const size = drawnSize(s);
  return { chunks, width: chunks.reduce((n, c) => n + c.width * size * (c.font.simple && c.font.key !== 'dingbats' ? info.squeeze : 1), 0) };
}
