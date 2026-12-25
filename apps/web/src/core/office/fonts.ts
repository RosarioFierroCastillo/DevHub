import { PDFHexString, PDFName, StandardFonts, type PDFDocument, type PDFFont, type PDFRef } from 'pdf-lib';

type Family = 'sans' | 'serif' | 'mono';
export interface FontInfo {
  family: Family;
  /** Horizontal scale that makes the standard font as wide as the original one */
  squeeze: number;
  ascent: number;
  descent: number;
}

// Widths and line heights measured from the Windows fonts against Arial, Times New Roman and Courier New
const KNOWN: Array<[RegExp, Family, number, number, number]> = [
  [/arialnarrow|helveticanarrow|condensed/, 'sans', 0.82, 0.905, 0.212],
  [/calibri|carlito/, 'sans', 0.909, 0.952, 0.269],
  [/aptosdisplay/, 'sans', 0.9, 1.01, 0.275],
  [/aptosnarrow/, 'sans', 0.885, 1.01, 0.275],
  [/aptos/, 'sans', 0.96, 1.01, 0.275],
  [/segoeui/, 'sans', 0.983, 1.079, 0.251],
  [/verdana|dejavusans(?!mono)/, 'sans', 1.142, 1.005, 0.21],
  [/tahoma/, 'sans', 0.996, 1, 0.207],
  [/trebuchet/, 'sans', 1.017, 0.939, 0.222],
  [/candara/, 'sans', 0.935, 0.952, 0.269],
  [/corbel/, 'sans', 0.912, 0.952, 0.269],
  [/franklin/, 'sans', 0.966, 0.917, 0.217],
  [/comicsans/, 'sans', 1.049, 1.102, 0.292],
  [/centurygothic/, 'sans', 1.09, 1.006, 0.22],
  [/cambria|caladea/, 'serif', 1.059, 0.95, 0.222],
  [/constantia/, 'serif', 1.07, 0.952, 0.269],
  [/georgia/, 'serif', 1.095, 0.917, 0.219],
  [/palatino|bookantiqua/, 'serif', 1.09, 1.05, 0.299],
  [/garamond/, 'serif', 0.93, 0.862, 0.263],
  [/consolas/, 'mono', 0.916, 0.92, 0.251],
  [/courier|mono|consol|menlo|cascadia|sourcecode/, 'mono', 1, 0.833, 0.3],
  [/times|tinos|serif(?<!sans.?serif)|roman|minion|bookman|schoolbook|baskerville|didot|bodoni|sitka/, 'serif', 1, 0.891, 0.216],
];
const cache = new Map<string, FontInfo>();
export function fontInfo(name: string): FontInfo {
  let f = cache.get(name);
  if (!f) {
    const key = name.toLowerCase().replace(/[\s_-]/g, '');
    const hit = KNOWN.find(([re]) => re.test(key));
    f = hit ? { family: hit[1], squeeze: hit[2], ascent: hit[3], descent: hit[4] } : { family: 'sans', squeeze: 1, ascent: 0.905, descent: 0.212 };
    cache.set(name, f);
  }
  return f;
}

const STANDARD: Record<Family, [StandardFonts, StandardFonts, StandardFonts, StandardFonts]> = {
  sans: [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique, StandardFonts.HelveticaBoldOblique],
  serif: [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold, StandardFonts.TimesRomanItalic, StandardFonts.TimesRomanBoldItalic],
  mono: [StandardFonts.Courier, StandardFonts.CourierBold, StandardFonts.CourierOblique, StandardFonts.CourierBoldOblique],
};
const LIBERATION = ['LiberationSans-Regular.ttf', 'LiberationSans-Bold.ttf', 'LiberationSans-Italic.ttf', 'LiberationSans-BoldItalic.ttf'] as const;

/** Reads a font file by name; null when it is not available */
export type FontLoader = (name: string) => Promise<Uint8Array | null>;

/** One piece of text that a single PDF font can write */
export interface Chunk {
  text: string;
  /** Width at size 1, before the horizontal scale */
  width: number;
  font: PdfFace;
}
export interface PdfFace {
  key: string;
  ref: PDFRef;
  /** Simple fonts let the PDF widen spaces, which justified text uses */
  simple: boolean;
  width(ch: string): number | undefined;
  encode(text: string): PDFHexString;
}

/** Characters that are safe to show as something simpler when no font has them */
const PLAIN: Record<string, string> = { '\u00a0': ' ', '\u2002': ' ', '\u2003': ' ', '\u2009': ' ', '\u200a': ' ', '\u202f': ' ', '\u2010': '-', '\u2011': '-', '\u2012': '–', '\u2015': '—', '\u2212': '–', '\u02bc': '’', '\ufb01': 'fi', '\ufb02': 'fl', '☐': '❑', '□': '❑', '☑': '✔', '☒': '✘' };
// eslint-disable-next-line no-control-regex
const INVISIBLE = /[\u0000-\u0008\u000b-\u001f\u007f\u00ad\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u2064\ufeff]|\u200d|[\ufe00-\ufe0f]/;

class StandardFace implements PdfFace {
  readonly simple: boolean;
  private readonly widths = new Map<string, number | undefined>();
  constructor(readonly key: string, private readonly font: PDFFont, simple = true) {
    this.simple = simple;
  }
  get ref() {
    return this.font.ref;
  }
  // Measured one letter at a time: pdf-lib adds kerning that viewers do not apply to plain text
  width(ch: string): number | undefined {
    if (!this.widths.has(ch)) {
      let w: number | undefined;
      try {
        w = this.font.widthOfTextAtSize(ch, 1);
      } catch {
        w = undefined;
      }
      this.widths.set(ch, w);
    }
    return this.widths.get(ch);
  }
  encode(text: string) {
    return this.font.encodeText(text);
  }
}

/** A TrueType font written into the PDF with only the letters that were used */
class EmbeddedFace implements PdfFace {
  readonly simple = false;
  readonly ref: PDFRef;
  private readonly v: DataView;
  private readonly tables = new Map<string, { at: number; length: number }>();
  private readonly glyphs = new Map<number, number>();
  private readonly used = new Map<number, string>();
  private readonly upm: number;
  private readonly metrics: number;

  constructor(readonly key: string, private readonly data: Uint8Array, private readonly pdf: PDFDocument, private readonly name: string) {
    this.v = new DataView(data.buffer, data.byteOffset, data.byteLength);
    for (let i = 0; i < this.v.getUint16(4); i++) {
      const p = 12 + i * 16;
      this.tables.set(String.fromCharCode(...data.subarray(p, p + 4)), { at: this.v.getUint32(p + 8), length: this.v.getUint32(p + 12) });
    }
    this.upm = this.v.getUint16(this.at('head') + 18);
    this.metrics = this.v.getUint16(this.at('hhea') + 34);
    this.readCmap();
    this.ref = pdf.context.nextRef();
  }
  private at(tag: string): number {
    return this.tables.get(tag)!.at;
  }
  private readCmap(): void {
    const { v } = this;
    const cmap = this.at('cmap');
    for (let i = 0; i < v.getUint16(cmap + 2); i++) {
      const t = cmap + v.getUint32(cmap + 8 + i * 8);
      if (v.getUint16(t) !== 4) continue;
      const n = v.getUint16(t + 6);
      for (let s = 0; s < n; s += 2) {
        const [end, start, delta, range] = [v.getUint16(t + 14 + s), v.getUint16(t + 16 + n + s), v.getUint16(t + 16 + n * 2 + s), v.getUint16(t + 16 + n * 3 + s)];
        for (let c = start; c <= end && c < 0xffff; c++) {
          const raw = range === 0 ? c : v.getUint16(t + 16 + n * 3 + s + range + (c - start) * 2);
          const g = raw === 0 && range !== 0 ? 0 : (raw + delta) & 0xffff;
          if (g) this.glyphs.set(c, g);
        }
      }
      return;
    }
  }
  private advance(g: number): number {
    return this.v.getUint16(this.at('hmtx') + Math.min(g, this.metrics - 1) * 4) / this.upm;
  }
  width(ch: string): number | undefined {
    const g = this.glyphs.get(ch.codePointAt(0)!);
    return g === undefined ? undefined : this.advance(g);
  }
  encode(text: string): PDFHexString {
    let hex = '';
    for (const ch of text) {
      const g = this.glyphs.get(ch.codePointAt(0)!) ?? 0;
      this.used.set(g, ch);
      hex += g.toString(16).padStart(4, '0');
    }
    return PDFHexString.of(hex);
  }
  /** Keeps every glyph number but empties the shapes that were not used */
  private subset(): Uint8Array {
    const { v } = this;
    const [loca, glyf, count] = [this.at('loca'), this.at('glyf'), v.getUint16(this.at('maxp') + 4)];
    const long = v.getUint16(this.at('head') + 50) === 1;
    const offset = (g: number) => (long ? v.getUint32(loca + g * 4) : v.getUint16(loca + g * 2) * 2);
    const keep = new Set<number>([0, ...this.used.keys()]);
    for (const g of keep) {
      const p = glyf + offset(g);
      if (offset(g + 1) === offset(g) || v.getInt16(p) >= 0) continue;
      for (let q = p + 10, more = true; more; ) {
        const flags = v.getUint16(q);
        keep.add(v.getUint16(q + 2));
        q += 4 + (flags & 1 ? 4 : 2) + (flags & 8 ? 2 : flags & 0x40 ? 4 : flags & 0x80 ? 8 : 0);
        more = (flags & 0x20) !== 0;
      }
    }
    const shapes: Uint8Array[] = [];
    const places = new DataView(new ArrayBuffer((count + 1) * 4));
    let size = 0;
    for (let g = 0; g < count; g++) {
      places.setUint32(g * 4, size);
      if (!keep.has(g)) continue;
      const part = this.data.subarray(glyf + offset(g), glyf + offset(g + 1));
      const padded = new Uint8Array((part.length + 3) & ~3);
      padded.set(part);
      shapes.push(padded);
      size += padded.length;
    }
    places.setUint32(count * 4, size);
    const glyfOut = new Uint8Array(size);
    let to = 0;
    for (const s of shapes) {
      glyfOut.set(s, to);
      to += s.length;
    }
    const parts = ['cvt ', 'fpgm', 'glyf', 'head', 'hhea', 'hmtx', 'loca', 'maxp', 'prep'].flatMap((tag) => {
      const t = this.tables.get(tag);
      if (!t) return [];
      const bytes = tag === 'glyf' ? glyfOut : tag === 'loca' ? new Uint8Array(places.buffer) : this.data.slice(t.at, t.at + t.length);
      if (tag === 'head') new DataView(bytes.buffer).setInt16(50, 1);
      return [{ tag, bytes }];
    });
    const start = 12 + parts.length * 16;
    const out = new Uint8Array(start + parts.reduce((n, p) => n + ((p.bytes.length + 3) & ~3), 0));
    const w = new DataView(out.buffer);
    const power = Math.floor(Math.log2(parts.length));
    w.setUint32(0, 0x00010000);
    w.setUint16(4, parts.length);
    w.setUint16(6, 16 * 2 ** power);
    w.setUint16(8, power);
    w.setUint16(10, parts.length * 16 - 16 * 2 ** power);
    let pos = start;
    parts.forEach((p, i) => {
      out.set(p.bytes, pos);
      let sum = 0;
      for (let k = pos; k < pos + p.bytes.length; k += 4) sum = (sum + w.getUint32(k)) >>> 0;
      const r = 12 + i * 16;
      for (let k = 0; k < 4; k++) out[r + k] = p.tag.charCodeAt(k);
      w.setUint32(r + 4, sum);
      w.setUint32(r + 8, pos);
      w.setUint32(r + 12, p.bytes.length);
      pos += (p.bytes.length + 3) & ~3;
    });
    return out;
  }
  finish(): void {
    const { context } = this.pdf;
    const tag = `TLXFNT+${this.name}`;
    const k = 1000 / this.upm;
    const head = this.at('head');
    const file = context.register(context.flateStream(this.subset()));
    const hhea = this.at('hhea');
    const descriptor = context.register(
      context.obj({
        Type: 'FontDescriptor', FontName: tag, Flags: 4, ItalicAngle: /Italic/.test(this.name) ? -12 : 0,
        FontBBox: [36, 38, 40, 42].map((o) => Math.round(this.v.getInt16(head + o) * k)),
        Ascent: Math.round(this.v.getInt16(hhea + 4) * k), Descent: Math.round(this.v.getInt16(hhea + 6) * k), CapHeight: 716, StemV: /Bold/.test(this.name) ? 140 : 80, FontFile2: file,
      })
    );
    const glyphs = [...this.used.keys()].sort((a, b) => a - b);
    const cid = context.register(
      context.obj({
        Type: 'Font', Subtype: 'CIDFontType2', BaseFont: tag, CIDToGIDMap: 'Identity', FontDescriptor: descriptor,
        CIDSystemInfo: { Registry: PDFHexString.fromText('Adobe'), Ordering: PDFHexString.fromText('Identity'), Supplement: 0 },
        W: glyphs.flatMap((g) => [g, [Math.round(this.advance(g) * 1000)]]),
      })
    );
    const utf16 = (s: string) => Array.from({ length: s.length }, (_, i) => s.charCodeAt(i).toString(16).padStart(4, '0')).join('');
    const maps: string[] = [];
    for (let i = 0; i < glyphs.length; i += 100) {
      const part = glyphs.slice(i, i + 100);
      maps.push(`${part.length} beginbfchar\n${part.map((g) => `<${g.toString(16).padStart(4, '0')}> <${utf16(this.used.get(g)!)}>`).join('\n')}\nendbfchar`);
    }
    const cmap = `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <ffff>\nendcodespacerange\n${maps.join('\n')}\nendcmap\nend\nend`;
    context.assign(this.ref, context.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: tag, Encoding: 'Identity-H', DescendantFonts: [cid], ToUnicode: context.register(context.flateStream(cmap)) }));
  }
}

/** Picks the PDF fonts for each letter: standard ones first, embedded Liberation Sans for the rest */
export class FontBank {
  private readonly faces = new Map<string, PdfFace | null>();
  /** Characters that no available font could show */
  readonly missing = new Set<string>();
  private constructor(private readonly pdf: PDFDocument, private readonly loader: FontLoader) {}

  static async create(pdf: PDFDocument, loader: FontLoader): Promise<FontBank> {
    const bank = new FontBank(pdf, loader);
    for (const family of ['sans', 'serif', 'mono'] as const) {
      for (let i = 0; i < 4; i++) bank.faces.set(`${family}${i}`, new StandardFace(`${family}${i}`, await pdf.embedFont(STANDARD[family][i]!)));
    }
    bank.faces.set('dingbats', new StandardFace('dingbats', await pdf.embedFont(StandardFonts.ZapfDingbats)));
    return bank;
  }
  /** Loads the wide-coverage fonts, only if the text has letters the standard ones lack */
  async prepare(texts: Iterable<string>): Promise<void> {
    if (this.faces.has('wide0')) return;
    const basic = this.faces.get('sans0')!;
    for (const t of texts) {
      if ([...t].every((ch) => ch in PLAIN || INVISIBLE.test(ch) || basic.width(ch) !== undefined || /\s/.test(ch))) continue;
      await Promise.all(
        LIBERATION.map(async (file, i) => {
          const data = await this.loader(file);
          this.faces.set(`wide${i}`, data ? new EmbeddedFace(`wide${i}`, data, this.pdf, file.replace('.ttf', '')) : null);
        })
      );
      return;
    }
  }
  chunks(text: string, info: FontInfo, bold: boolean, italic: boolean): Chunk[] {
    const n = (bold ? 1 : 0) + (italic ? 2 : 0);
    const order = [this.faces.get(`${info.family}${n}`)!, this.faces.get(`wide${n}`), this.faces.get('dingbats')];
    const out: Chunk[] = [];
    const push = (ch: string, face: PdfFace, w: number): void => {
      const last = out[out.length - 1];
      if (last?.font === face) {
        last.text += ch;
        last.width += w;
      } else out.push({ text: ch, width: w, font: face });
    };
    for (const raw of text) {
      if (INVISIBLE.test(raw)) continue;
      let done = false;
      for (const ch of [raw, PLAIN[raw]]) {
        if (ch === undefined || done) continue;
        for (const f of order) {
          const widths = f ? [...ch].map((c) => f.width(c)) : [undefined];
          if (!f || widths.includes(undefined)) continue;
          const w = widths.reduce<number>((sum, x) => sum + x!, 0);
          push(ch, f, w);
          done = true;
          break;
        }
      }
      if (!done) {
        this.missing.add(raw);
        push('?', order[0]!, order[0]!.width('?')!);
      }
    }
    return out;
  }
  finish(): void {
    for (const f of this.faces.values()) if (f instanceof EmbeddedFace) f.finish();
  }
}

export const fontKey = (f: PdfFace): PDFName => PDFName.of(`F_${f.key}`);
