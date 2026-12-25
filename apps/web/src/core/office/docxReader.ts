import { drawingColor, isHex, readTheme, toHex, toRgb, type Theme } from './color';
import type { Section } from './layout';
import { paragraph, type Align, type Block, type Cell, type Crop, type Edges, type Floating, type Paragraph, type Position, type Row, type Stroke, type Table, type TabStop, type TextStyle } from './model';
import { attr, at, descendants, kid, kids, nameOf, num, OfficeError, textOf, toggle, type OfficePackage, type Relation, type Xml } from './package';
import type { PictureStore } from './sheet';

const TW = 1 / 20;
const EMU = 1 / 12_700;
const HIGHLIGHTS: Record<string, string> = {
  yellow: 'ffff00', green: '00ff00', cyan: '00ffff', magenta: 'ff00ff', blue: '0000ff', red: 'ff0000', darkBlue: '000080', darkCyan: '008080',
  darkGreen: '008000', darkMagenta: '800080', darkRed: '800000', darkYellow: '808000', darkGray: '808080', lightGray: 'c0c0c0', black: '000000',
};
/** Bullets written with symbol fonts use private codes */
const SYMBOLS: Record<string, string> = {
  '\uf0b7': '•', '\uf0a7': '▪', '\uf0d8': '➢', '\uf0fc': '✓', '\uf076': '❖', '\uf0a8': '□', '\uf06f': '□', '\uf071': '❑', '\uf0e0': '→', '\uf0fe': '☑', '\uf0b0': '°', '\uf0ae': '→', '\uf02d': '-', '\uf0be': '—',
};
export const plainSymbols = (s: string): string => s.replace(/[\uf000-\uf0ff]/g, (c) => SYMBOLS[c] ?? '•');

export interface DocxSection extends Section {
  header: Partial<Record<'default' | 'first' | 'even', Block[]>>;
  footer: Partial<Record<'default' | 'first' | 'even', Block[]>>;
  headerAt: number;
  footerAt: number;
  titlePage: boolean;
  pageStart?: number;
  pageFormat: string;
}
export interface DocxContent {
  sections: DocxSection[];
  evenHeaders: boolean;
  defaultTab: number;
  title: string;
  /** Things that were left out, to tell the person */
  skipped: Set<'note' | 'chart' | 'equation' | 'comment' | 'picture' | 'object'>;
}

interface RunProps extends TextStyle {
  caps?: boolean;
  smallCaps?: boolean;
  hidden?: boolean;
}
interface ParaProps {
  align: Align;
  left: number;
  right: number;
  first: number;
  before: number;
  after: number;
  line: Paragraph['line'];
  tabs: TabStop[];
  fill?: string;
  borders?: Edges<Stroke>;
  pageBreak?: boolean;
  keepNext?: boolean;
  keepLines?: boolean;
  contextual?: boolean;
  num?: { id: string; level: number };
}
interface Level {
  format: string;
  text: string;
  start: number;
  suffix: string;
  pPr?: Xml;
  rPr?: Xml;
}

const ALIGN: Record<string, Align> = { center: 'center', right: 'right', end: 'right', both: 'justify', distribute: 'justify', left: 'left', start: 'left' };

export function roman(n: number): string {
  let out = '';
  for (const [v, s] of [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']] as const) while (n >= v) [out, n] = [out + s, n - v];
  return out;
}
export function countAs(n: number, format: string): string {
  if (format === 'lowerLetter' || format === 'upperLetter') {
    const s = String.fromCharCode(97 + ((n - 1) % 26)).repeat(Math.floor((n - 1) / 26) + 1);
    return format === 'upperLetter' ? s.toUpperCase() : s;
  }
  if (format === 'lowerRoman') return roman(n);
  if (format === 'upperRoman') return roman(n).toUpperCase();
  if (format === 'decimalZero') return String(n).padStart(2, '0');
  if (format === 'ordinal') return `${n}.º`;
  return format === 'none' ? '' : String(n);
}

function stroke(e: Xml | undefined): Stroke | undefined {
  const val = attr(e, 'val');
  if (!e || !val || val === 'nil' || val === 'none') return undefined;
  const color = attr(e, 'color');
  return { color: isHex(color) ? color.toLowerCase() : '000000', width: Math.max(0.25, (num(e, 'sz') ?? 4) / 8), ...(/dash|dot/i.test(val) ? { dash: true } : {}) };
}
function edges(e: Xml | undefined): Edges<Stroke | null> & { insideH?: Stroke | null; insideV?: Stroke | null } {
  const out: Record<string, Stroke | null> = {};
  for (const c of kids(e)) out[({ start: 'left', end: 'right' } as Record<string, string>)[nameOf(c)] ?? nameOf(c)] = stroke(c) ?? null;
  return out;
}
/** Shading patterns such as 15% black become a flat colour */
function shading(e: Xml | undefined): string | undefined | null {
  if (!e) return undefined;
  const fill = attr(e, 'fill');
  const base = isHex(fill) ? fill.toLowerCase() : undefined;
  const pct = /^pct(\d+)$/.exec(attr(e, 'val') ?? '');
  if (pct) {
    const ink = toRgb(isHex(attr(e, 'color')) ? attr(e, 'color')! : '000000');
    const k = Number(pct[1]) / 100;
    return toHex(toRgb(base ?? 'ffffff').map((v, i) => v * (1 - k) + ink[i]! * k));
  }
  if (attr(e, 'val') === 'solid' && isHex(attr(e, 'color'))) return attr(e, 'color')!.toLowerCase();
  return base ?? null;
}

export class DocxReader {
  private readonly theme: Theme;
  private readonly styles = new Map<string, Xml>();
  private readonly defaults: Partial<Record<string, string>> = {};
  private readonly abstract = new Map<string, Level[]>();
  private readonly lists = new Map<string, { base: string; levels: Level[] }>();
  private readonly counters = new Map<string, number[]>();
  private readonly docRun: Xml | undefined;
  private readonly docPara: Xml | undefined;
  private rels: Map<string, Relation>;
  private readonly main: string;
  private notes: Block[] = [];
  private noteCount = 0;
  readonly skipped: DocxContent['skipped'] = new Set();

  constructor(private readonly pkg: OfficePackage, private readonly pictures: PictureStore, private readonly tick: () => Promise<void>) {
    this.main = [...pkg.relations('').values()].find((r) => r.type === 'officeDocument')?.target ?? 'word/document.xml';
    if (!pkg.has(this.main) || nameOf(pkg.xml(this.main)!) !== 'document') throw new OfficeError('El archivo no es un documento de Word (.docx).', 'The file is not a Word document (.docx).');
    this.rels = pkg.relations(this.main);
    const part = (type: string) => pkg.xml([...this.rels.values()].find((r) => r.type === type)?.target ?? '');
    this.theme = readTheme(part('theme'));
    const styles = part('styles');
    for (const s of kids(styles, 'style')) {
      this.styles.set(attr(s, 'styleId') ?? '', s);
      if (attr(s, 'default') === '1' || attr(s, 'default') === 'true') this.defaults[attr(s, 'type') ?? ''] = attr(s, 'styleId');
    }
    this.docRun = at(styles, 'docDefaults', 'rPrDefault', 'rPr');
    this.docPara = at(styles, 'docDefaults', 'pPrDefault', 'pPr');
    const numbering = part('numbering');
    for (const a of kids(numbering, 'abstractNum')) this.abstract.set(attr(a, 'abstractNumId') ?? '', kids(a, 'lvl').map((l) => this.level(l)));
    for (const n of kids(numbering, 'num')) {
      const base = attr(kid(n, 'abstractNumId'), 'val') ?? '';
      const levels = [...(this.abstract.get(base) ?? [])];
      let own = false;
      for (const o of kids(n, 'lvlOverride')) {
        const i = num(o, 'ilvl') ?? 0;
        if (kid(o, 'lvl')) levels[i] = this.level(kid(o, 'lvl')!);
        const start = num(kid(o, 'startOverride'), 'val');
        if (start !== undefined && levels[i]) levels[i] = { ...levels[i], start };
        own = true;
      }
      this.lists.set(attr(n, 'numId') ?? '', { base: own ? `n${attr(n, 'numId')}` : base, levels });
    }
  }

  private level(l: Xml): Level {
    return {
      format: attr(kid(l, 'numFmt') ?? descendants(l, 'numFmt')[0], 'val') ?? 'decimal', text: attr(kid(l, 'lvlText'), 'val') ?? '', start: num(kid(l, 'start'), 'val') ?? 1,
      suffix: attr(kid(l, 'suff'), 'val') ?? 'tab', pPr: kid(l, 'pPr'), rPr: kid(l, 'rPr'),
    };
  }

  /** The style and everything it is based on, from the most general to the most specific */
  private chain(id: string | undefined): Xml[] {
    const out: Xml[] = [];
    const seen = new Set<string>();
    for (let s = id; s && !seen.has(s) && this.styles.has(s); s = attr(kid(this.styles.get(s), 'basedOn'), 'val')) {
      seen.add(s);
      out.unshift(this.styles.get(s)!);
    }
    return out;
  }

  private run(base: RunProps, r: Xml | undefined): RunProps {
    if (!r) return base;
    const out = { ...base };
    const fonts = kid(r, 'rFonts');
    const themed = attr(fonts, 'asciiTheme') ?? attr(fonts, 'hAnsiTheme');
    if (themed) out.font = /^major/.test(themed) ? this.theme.major : this.theme.minor;
    else if (fonts) out.font = attr(fonts, 'ascii') ?? attr(fonts, 'hAnsi') ?? out.font;
    const size = num(kid(r, 'sz'), 'val');
    if (size) out.size = size / 2;
    for (const [tag, key] of [['b', 'bold'], ['i', 'italic'], ['strike', 'strike'], ['dstrike', 'strike'], ['caps', 'caps'], ['smallCaps', 'smallCaps'], ['vanish', 'hidden']] as const) {
      const v = toggle(r, tag);
      if (v !== undefined) out[key] = v;
    }
    const u = kid(r, 'u');
    if (u) out.underline = (attr(u, 'val') ?? 'single') !== 'none';
    const color = attr(kid(r, 'color'), 'val');
    if (color) out.color = isHex(color) ? color.toLowerCase() : '000000';
    const mark = attr(kid(r, 'highlight'), 'val');
    if (mark) out.highlight = HIGHLIGHTS[mark];
    const shade = shading(kid(r, 'shd'));
    if (shade !== undefined) out.highlight = shade ?? undefined;
    const vert = attr(kid(r, 'vertAlign'), 'val');
    if (vert) out.shift = vert === 'superscript' ? 'super' : vert === 'subscript' ? 'sub' : undefined;
    return out;
  }

  private para(base: ParaProps, p: Xml | undefined): ParaProps {
    if (!p) return base;
    const out = { ...base };
    const jc = attr(kid(p, 'jc'), 'val');
    if (jc) out.align = ALIGN[jc] ?? 'left';
    const ind = kid(p, 'ind');
    if (ind) {
      out.left = (num(ind, 'left') ?? num(ind, 'start') ?? out.left / TW) * TW;
      out.right = (num(ind, 'right') ?? num(ind, 'end') ?? out.right / TW) * TW;
      if (num(ind, 'hanging') !== undefined) out.first = -num(ind, 'hanging')! * TW;
      else if (num(ind, 'firstLine') !== undefined) out.first = num(ind, 'firstLine')! * TW;
    }
    const sp = kid(p, 'spacing');
    if (sp) {
      const auto = (side: string) => /^(?:1|true|on)$/.test(attr(sp, `${side}Autospacing`) ?? '');
      out.before = auto('before') ? 14 : num(sp, 'before') !== undefined ? num(sp, 'before')! * TW : out.before;
      out.after = auto('after') ? 14 : num(sp, 'after') !== undefined ? num(sp, 'after')! * TW : out.after;
      const line = num(sp, 'line');
      if (line) {
        const rule = attr(sp, 'lineRule');
        out.line = rule === 'exact' || rule === 'atLeast' ? { rule, value: line * TW } : { rule: 'auto', value: line / 240 };
      }
    }
    const tabs = kid(p, 'tabs');
    if (tabs) {
      const list = new Map(out.tabs.map((t) => [Math.round(t.at), t]));
      for (const t of kids(tabs, 'tab')) {
        const pos = (num(t, 'pos') ?? 0) * TW;
        const val = attr(t, 'val') ?? 'left';
        if (val === 'clear') list.delete(Math.round(pos));
        else if (val !== 'bar') {
          const leader = { dot: '.', hyphen: '-', underscore: '_', middleDot: '·' }[attr(t, 'leader') ?? ''];
          list.set(Math.round(pos), { at: pos, align: val === 'center' ? 'center' : /right|end|decimal/.test(val) ? 'right' : 'left', ...(leader ? { leader } : {}) });
        }
      }
      out.tabs = [...list.values()].sort((a, b) => a.at - b.at);
    }
    const shade = shading(kid(p, 'shd'));
    if (shade !== undefined) out.fill = shade ?? undefined;
    if (kid(p, 'pBdr')) {
      const e = edges(kid(p, 'pBdr'));
      out.borders = Object.fromEntries((['top', 'right', 'bottom', 'left'] as const).flatMap((k) => (e[k] ? [[k, e[k]]] : [])));
    }
    for (const [tag, key] of [['pageBreakBefore', 'pageBreak'], ['keepNext', 'keepNext'], ['keepLines', 'keepLines'], ['contextualSpacing', 'contextual']] as const) {
      const v = toggle(p, tag);
      if (v !== undefined) out[key] = v;
    }
    const list = kid(p, 'numPr');
    if (list) {
      const id = attr(kid(list, 'numId'), 'val') ?? out.num?.id;
      if (id === '0') delete out.num;
      else if (id) out.num = { id, level: num(kid(list, 'ilvl'), 'val') ?? out.num?.level ?? 0 };
    }
    return out;
  }

  private baseRun(table: Xml[]): RunProps {
    const start: RunProps = { font: 'Times New Roman', size: 10, color: '000000' };
    return [this.docRun, ...table.map((s) => kid(s, 'rPr'))].reduce<RunProps>((b, r) => this.run(b, r), start);
  }

  private async paragraph(p: Xml, table: Xml[]): Promise<{ block: Paragraph; after: Block[]; style: string; contextual: boolean }> {
    const pPr = kid(p, 'pPr');
    const styleId = attr(kid(pPr, 'pStyle'), 'val') ?? this.defaults.paragraph ?? '';
    const chain = this.chain(styleId);
    let props: ParaProps = { align: 'left', left: 0, right: 0, first: 0, before: 0, after: 0, line: { rule: 'auto', value: 1 }, tabs: [] };
    for (const x of [this.docPara, ...table.map((s) => kid(s, 'pPr')), ...chain.map((s) => kid(s, 'pPr'))]) props = this.para(props, x);
    const reference = kid(kid(pPr, 'numPr'), 'numId') ? this.para(props, pPr).num : props.num;
    const numbered = kid(pPr, 'numPr') ? this.para(props, pPr).num : reference;
    const list = numbered && this.lists.get(numbered.id);
    const level = list ? (list.levels[numbered.level] ?? list.levels[0]) : undefined;
    // A list given by a paragraph style can keep its own indents in that style
    if (level) {
      props = this.para(props, level.pPr);
      if (!kid(pPr, 'numPr')) for (const s of chain) if (kid(kid(s, 'pPr'), 'ind')) props = this.para(props, { ...kid(s, 'pPr')!, children: kids(kid(s, 'pPr'), 'ind') });
    }
    props = this.para(props, pPr);
    const base = chain.reduce<RunProps>((b, s) => this.run(b, kid(s, 'rPr')), this.baseRun(table));
    const mark = this.run(base, kid(pPr, 'rPr'));
    const block: Paragraph = {
      kind: 'paragraph', inlines: [], base: clean(mark), align: props.align, left: props.left, right: props.right, first: props.first, before: props.before, after: props.after, line: props.line, tabs: props.tabs,
      ...(props.fill ? { fill: props.fill } : {}), ...(props.borders ? { borders: props.borders } : {}), ...(props.pageBreak ? { pageBreak: true } : {}), ...(props.keepNext ? { keepNext: true } : {}), ...(props.keepLines ? { keepLines: true } : {}),
    };
    if (level && list && numbered) {
      const counts = this.counters.get(list.base) ?? [];
      this.counters.set(list.base, counts);
      counts[numbered.level] = (counts[numbered.level] ?? level.start - 1) + 1;
      counts.length = numbered.level + 1;
      const text = level.format === 'bullet' ? plainSymbols(level.text) : level.text.replace(/%(\d)/g, (_, d: string) => {
        const i = Number(d) - 1;
        counts[i] ??= list.levels[i]?.start ?? 1;
        return countAs(counts[i], list.levels[i]?.format ?? 'decimal');
      });
      const style = clean(this.run({ ...mark, underline: false }, level.rPr));
      if (level.format === 'bullet') style.font = text === 'o' ? 'Courier New' : /[\uf000-\uf0ff]/.test(level.text) ? 'Arial' : style.font;
      if (text) block.marker = { text: level.suffix === 'space' ? `${text} ` : text, style };
      if (level.suffix !== 'tab' && block.marker) block.tabs = [{ at: 0, align: 'left' }, ...block.tabs];
    }
    const extra: Block[] = [];
    await this.inline(p, base, block, extra);
    return { block, after: extra, style: styleId, contextual: props.contextual === true };
  }

  private field: Array<{ code: string; result: boolean }> = [];
  private async inline(node: Xml, base: RunProps, block: Paragraph, extra: Block[], link?: string): Promise<void> {
    for (const c of kids(node)) {
      const name = nameOf(c);
      if (name === 'r') await this.runContent(c, base, block, extra, link);
      else if (name === 'hyperlink') {
        const target = this.rels.get(attr(c, 'r:id') ?? '');
        await this.inline(c, base, block, extra, target?.external ? target.target : undefined);
      } else if (name === 'fldSimple') {
        const kind = pageField(attr(c, 'instr') ?? '');
        if (kind) block.inlines.push({ kind: 'page-number', total: kind === 'total', text: textOf(c), style: clean(this.run(base, kid(kid(c, 'r'), 'rPr'))) });
        else await this.inline(c, base, block, extra, link);
      } else if (name === 'oMath' || name === 'oMathPara') {
        this.skipped.add('equation');
        block.inlines.push({ kind: 'text', text: descendants(c, 't').map(textOf).join(''), style: { ...clean(base), font: 'Cambria', italic: true } });
      } else if (['ins', 'moveTo', 'smartTag', 'customXml', 'dir', 'bdo'].includes(name)) await this.inline(c, base, block, extra, link);
      else if (name === 'sdt') await this.inline(kid(c, 'sdtContent') ?? c, base, block, extra, link);
    }
  }

  private async runContent(r: Xml, base: RunProps, block: Paragraph, extra: Block[], link?: string): Promise<void> {
    const rPr = kid(r, 'rPr');
    const styled = this.chain(attr(kid(rPr, 'rStyle'), 'val')).reduce<RunProps>((b, s) => this.run(b, kid(s, 'rPr')), base);
    const props = this.run(styled, rPr);
    const style: TextStyle = { ...clean(props), ...(link ? { link } : {}) };
    const say = (raw: string) => {
      if (props.hidden || !raw) return;
      if (props.smallCaps && !props.caps) {
        for (const part of raw.split(/(\p{Ll}+)/u)) if (part) block.inlines.push({ kind: 'text', text: part.toUpperCase(), style: /^\p{Ll}/u.test(part) ? { ...style, size: style.size * 0.8 } : style });
      } else block.inlines.push({ kind: 'text', text: props.caps ? raw.toUpperCase() : raw, style });
    };
    for (const c of kids(r)) {
      const name = nameOf(c);
      const field = this.field[this.field.length - 1];
      if (name === 'fldChar') {
        const type = attr(c, 'fldCharType');
        if (type === 'begin') this.field.push({ code: '', result: false });
        else if (type === 'separate' && field) {
          field.result = true;
          const kind = pageField(field.code);
          if (kind) block.inlines.push({ kind: 'page-number', total: kind === 'total', text: '1', style });
        } else if (type === 'end' && field) {
          if (!field.result && pageField(field.code)) block.inlines.push({ kind: 'page-number', total: pageField(field.code) === 'total', text: '1', style });
          this.field.pop();
        }
        continue;
      }
      if (name === 'instrText') {
        if (field) field.code += textOf(c);
        continue;
      }
      if (field && (!field.result || pageField(field.code))) continue;
      if (name === 't') say(textOf(c));
      else if (name === 'tab') block.inlines.push({ kind: 'tab', style });
      else if (name === 'ptab') {
        // A tab that goes to the centre or the right edge, common in headers
        block.inlines.push({ kind: 'tab', style });
      } else if (name === 'noBreakHyphen') say('\u2011');
      else if (name === 'sym') say(plainSymbols(String.fromCharCode(parseInt(attr(c, 'char') ?? '2022', 16))));
      else if (name === 'br' || name === 'cr') {
        const type = attr(c, 'type');
        if (type === 'page' || type === 'column') {
          // The rest of the paragraph starts the next page
          extra.push({ ...block, after: 0 });
          Object.assign(block, { inlines: [], before: 0, first: 0 });
          for (const key of ['marker', 'floating', 'pageBreak', 'columnBreak'] as const) delete block[key];
          block[type === 'page' ? 'pageBreak' : 'columnBreak'] = true;
        } else block.inlines.push({ kind: 'break', style });
      } else if (name === 'footnoteReference' || name === 'endnoteReference') await this.note(c, name === 'footnoteReference' ? 'footnotes' : 'endnotes', block, style);
      else if (name === 'drawing') await this.drawing(c, block);
      else if (name === 'pict' || name === 'object') await this.legacy(c, block);
      else if (name === 'AlternateContent') {
        const choice = kid(c, 'Choice') ?? kid(c, 'Fallback');
        for (const d of kids(choice, 'drawing')) await this.drawing(d, block);
        for (const d of kids(choice, 'pict')) await this.legacy(d, block);
      } else if (name === 'commentReference') this.skipped.add('comment');
    }
  }

  private async note(ref: Xml, kind: 'footnotes' | 'endnotes', block: Paragraph, style: TextStyle): Promise<void> {
    if (kind === 'footnotes') this.skipped.add('note');
    const part = [...this.rels.values()].find((r) => r.type === kind)?.target;
    const body = kids(this.pkg.xml(part ?? '')).find((n) => attr(n, 'id') === attr(ref, 'id'));
    if (!body || !part) return;
    const label = String(++this.noteCount);
    block.inlines.push({ kind: 'text', text: label, style: { ...style, shift: 'super' } });
    const before = this.rels;
    this.rels = this.pkg.relations(part);
    const inner = await this.blocks(body, []);
    this.rels = before;
    const first = inner.find((b): b is Paragraph => b.kind === 'paragraph');
    first?.inlines.unshift({ kind: 'text', text: `${label} `, style: { ...first.base, shift: 'super' } });
    this.notes.push(...inner);
  }

  private async drawing(d: Xml, block: Paragraph): Promise<void> {
    const box = kid(d, 'inline') ?? kid(d, 'anchor');
    const [width, height] = [(num(kid(box, 'extent'), 'cx') ?? 0) * EMU, (num(kid(box, 'extent'), 'cy') ?? 0) * EMU];
    const data = at(box, 'graphic', 'graphicData');
    if (!box || !data || width <= 0) return;
    if (kid(data, 'chart') || kid(data, 'relIds')) this.skipped.add('chart');
    const anchor = nameOf(box) === 'anchor';
    const pics = descendants(data, 'pic');
    const shapes = descendants(data, 'wsp').filter((s) => kid(s, 'txbx') || kid(s, 'spPr'));
    const grouped = kid(data, 'wgp') !== undefined;
    const found: Floating[] = [];
    // Inside a group each part has its own place, in the group's units
    const frame = at(data, 'wgp', 'grpSpPr', 'xfrm');
    const unit = grouped && frame ? { x: num(kid(frame, 'chOff'), 'x') ?? 0, y: num(kid(frame, 'chOff'), 'y') ?? 0, kx: width / (num(kid(frame, 'chExt'), 'cx') || 1), ky: height / (num(kid(frame, 'chExt'), 'cy') || 1) } : null;
    const position = (axis: 'H' | 'V'): Position => {
      const p = kid(box, `position${axis}`);
      const from = attr(p, 'relativeFrom') ?? 'column';
      const align = textOf(kid(p, 'align'));
      const place: Position = { from: from === 'page' ? 'page' : /margin/i.test(from) ? 'margin' : 'text' };
      if (align) place.align = (align === 'inside' ? 'left' : align === 'outside' ? 'right' : align) as Position['align'];
      else place.offset = Number(textOf(kid(p, 'posOffset')) || 0) * EMU;
      return place;
    };
    const wrap = kid(box, 'wrapTopAndBottom') ? 'block' : kid(box, 'wrapSquare') || kid(box, 'wrapTight') || kid(box, 'wrapThrough') ? 'square' : 'none';
    const add = (item: Partial<Floating>, spPr: Xml | undefined) => {
      const x = kid(spPr, 'xfrm');
      const part = unit && x ? { dx: ((num(kid(x, 'off'), 'x') ?? 0) - unit.x) * unit.kx, dy: ((num(kid(x, 'off'), 'y') ?? 0) - unit.y) * unit.ky, w: (num(kid(x, 'ext'), 'cx') ?? 0) * unit.kx, h: (num(kid(x, 'ext'), 'cy') ?? 0) * unit.ky } : { dx: 0, dy: 0, w: width, h: height };
      const shift = (p: Position, d: number): Position => (p.align ? p : { ...p, offset: (p.offset ?? 0) + d });
      found.push({
        x: shift(anchor ? position('H') : { from: 'text', offset: 0 }, part.dx), y: shift(anchor ? position('V') : { from: 'text', offset: 0 }, part.dy),
        width: part.w, height: part.h, behind: attr(box, 'behindDoc') === '1', wrap: anchor ? wrap : 'block', ...item,
      });
    };
    for (const pic of pics) {
      const blip = at(pic, 'blipFill', 'blip');
      const target = this.rels.get(attr(blip, 'r:embed') ?? '')?.target;
      const picture = await this.pictures.load(this.pkg.bytes(target ?? ''), target);
      if (!picture) {
        this.skipped.add('picture');
        continue;
      }
      const src = at(pic, 'blipFill', 'srcRect');
      const crop = ['l', 't', 'r', 'b'].map((k) => (num(src, k) ?? 0) / 100_000) as Crop;
      if (!anchor && !grouped) block.inlines.push({ kind: 'image', picture, width, height, crop });
      else add({ picture, crop }, kid(pic, 'spPr'));
    }
    for (const s of shapes) {
      const spPr = kid(s, 'spPr');
      const ln = kid(spPr, 'ln');
      const ref = kid(s, 'style');
      const none = kid(spPr, 'noFill');
      const fill = none ? undefined : (drawingColor(kid(spPr, 'solidFill'), this.theme) ?? drawingColor(kid(ref, 'fillRef'), this.theme))?.color;
      const color = kid(ln, 'noFill') ? undefined : (drawingColor(kid(ln, 'solidFill'), this.theme) ?? (ref ? drawingColor(kid(ref, 'lnRef'), this.theme) : undefined))?.color;
      const content = at(s, 'txbx', 'txbxContent');
      const fontRef = drawingColor(kid(ref, 'fontRef'), this.theme)?.color;
      const blocks = content ? await this.blocks(content, []) : undefined;
      if (blocks && fontRef && fontRef !== '000000') for (const b of blocks) if (b.kind === 'paragraph') for (const i of b.inlines) if (i.kind === 'text' && i.style.color === '000000') i.style = { ...i.style, color: fontRef };
      if (!fill && !color && !blocks) continue;
      add({ ...(fill ? { fill } : {}), ...(color ? { stroke: { color, width: (num(ln, 'w') ?? 9525) * EMU } } : {}), ...(blocks ? { blocks, inset: (num(kid(s, 'bodyPr'), 'lIns') ?? 91_440) * EMU } : {}) }, spPr);
    }
    if (found.length) {
      // Only one part of a group makes room for itself, so the text is moved once
      found.forEach((f, i) => i > 0 && f.wrap !== 'none' && (f.wrap = 'none'));
      if (grouped && found[0]!.wrap !== 'none') found.unshift({ ...found[0]!, x: anchor ? position('H') : { from: 'text', offset: 0 }, y: anchor ? position('V') : { from: 'text', offset: 0 }, width, height, picture: undefined, fill: undefined, stroke: undefined, blocks: undefined });
      found.slice(1).forEach((f) => (f.wrap = 'none'));
      block.floating = [...(block.floating ?? []), ...found];
    }
  }

  private async legacy(p: Xml, block: Paragraph): Promise<void> {
    const image = descendants(p, 'imagedata')[0];
    const shape = descendants(p, 'shape')[0];
    const css = Object.fromEntries((attr(shape, 'style') ?? '').split(';').map((x) => x.split(':').map((y) => y.trim()) as [string, string]));
    const points = (v = '') => Number.parseFloat(v) * (/in$/.test(v) ? 72 : /cm$/.test(v) ? 28.35 : /mm$/.test(v) ? 2.835 : /px$/.test(v) ? 0.75 : 1);
    const target = this.rels.get(attr(image, 'r:id') ?? '')?.target;
    if (image && target) {
      const picture = await this.pictures.load(this.pkg.bytes(target), target);
      const [width, height] = [points(css.width), points(css.height)];
      if (picture && width > 0 && height > 0) block.inlines.push({ kind: 'image', picture, width, height });
      else this.skipped.add('picture');
    } else if (nameOf(p) === 'object') this.skipped.add('object');
    for (const t of descendants(p, 'txbxContent')) {
      const blocks = await this.blocks(t, []);
      const [width, height] = [points(css.width) || 200, points(css.height) || 50];
      block.floating = [...(block.floating ?? []), { x: { from: 'text', offset: points(css['margin-left']) || 0 }, y: { from: 'text', offset: points(css['margin-top']) || 0 }, width, height, behind: false, wrap: 'none', blocks }];
    }
  }

  async blocks(node: Xml, table: Xml[]): Promise<Block[]> {
    const out: Block[] = [];
    let last: { block: Paragraph; style: string; contextual: boolean } | null = null;
    let broken: 'pageBreak' | 'columnBreak' | null = null;
    let n = 0;
    for (const c of kids(node)) {
      if (++n % 200 === 0) await this.tick();
      const name = nameOf(c);
      if (name === 'p') {
        const p = await this.paragraph(c, table);
        const first = (p.after[0] as Paragraph | undefined) ?? p.block;
        if (last && last.style === p.style) {
          if (last.contextual) last.block.after = 0;
          if (p.contextual) first.before = 0;
          // A box around several paragraphs is drawn once
          if (last.block.borders && first.borders && JSON.stringify(last.block.borders) === JSON.stringify(first.borders) && last.block.left === first.left) {
            last.block.borders = { ...last.block.borders, bottom: undefined };
            first.borders = { ...first.borders, top: undefined };
          }
        }
        if (broken) {
          first[broken] = true;
          first.before = 0;
        }
        broken = null;
        out.push(...p.after);
        // A break at the end of a paragraph belongs to whatever comes next
        if (p.after.length && p.block.inlines.length === 0) broken = p.block.pageBreak ? 'pageBreak' : 'columnBreak';
        else out.push(p.block);
        last = p;
      } else {
        if (name === 'tbl') {
          if (broken) out.push(paragraph([], { base: { font: 'Arial', size: 1, color: '000000' }, [broken]: true }));
          broken = null;
          out.push(await this.table(c));
        }
        else if (name === 'sdt') out.push(...(await this.blocks(kid(c, 'sdtContent') ?? c, table)));
        else if (['ins', 'moveTo', 'customXml', 'smartTag'].includes(name)) out.push(...(await this.blocks(c, table)));
        else if (name === 'altChunk') this.skipped.add('object');
        else continue;
        last = null;
      }
    }
    if (broken) out.push(paragraph([], { [broken]: true }));
    return out;
  }

  private async table(t: Xml): Promise<Table> {
    const tblPr = kid(t, 'tblPr');
    const chain = this.chain(attr(kid(tblPr, 'tblStyle'), 'val') ?? this.defaults.table);
    const look = kid(tblPr, 'tblLook');
    const mask = parseInt(attr(look, 'val') ?? '04A0', 16);
    const uses = (name: string, bit: number) => (attr(look, name) !== undefined ? /^(?:1|true|on)$/.test(attr(look, name)!) : (mask & bit) !== 0);
    const flags = { firstRow: uses('firstRow', 0x20), lastRow: uses('lastRow', 0x40), firstCol: uses('firstColumn', 0x80), lastCol: uses('lastColumn', 0x100), band1Horz: !uses('noHBand', 0x200) };
    const outer = [...chain.map((s) => kid(kid(s, 'tblPr'), 'tblBorders')), kid(tblPr, 'tblBorders')].reduce<ReturnType<typeof edges>>((b, e) => ({ ...b, ...edges(e) }), {});
    const margin = [...chain.map((s) => kid(kid(s, 'tblPr'), 'tblCellMar')), kid(tblPr, 'tblCellMar')].reduce((m, e) => readMargins(m, e), { top: 0, right: 5.4, bottom: 0, left: 5.4 });
    const rows = kids(t).flatMap((c) => (nameOf(c) === 'tr' ? [c] : nameOf(c) === 'sdt' ? kids(kid(c, 'sdtContent'), 'tr') : []));
    const cellsOf = (tr: Xml) => kids(tr).flatMap((c) => (nameOf(c) === 'tc' ? [c] : nameOf(c) === 'sdt' ? kids(kid(c, 'sdtContent'), 'tc') : []));
    const spanOf = (tc: Xml) => Math.max(1, num(at(tc, 'tcPr', 'gridSpan'), 'val') ?? 1);
    let columns = kids(kid(t, 'tblGrid'), 'gridCol').map((g) => (num(g, 'w') ?? 0) * TW);
    const most = Math.max(...rows.map((r) => cellsOf(r).reduce((n, c) => n + spanOf(c), 0)), 1);
    if (columns.length < most || columns.some((w) => w <= 0)) {
      const sample = rows.find((r) => cellsOf(r).length === most) ?? rows[0];
      columns = Array.from({ length: most }, (_, i) => (num(at(cellsOf(sample ?? t)[i], 'tcPr', 'tcW'), 'w') ?? 0) * TW || 468 / most);
    }
    const out: Row[] = [];
    for (const [r, tr] of rows.entries()) {
      if (r % 50 === 49) await this.tick();
      const trPr = kid(tr, 'trPr');
      if (kid(trPr, 'del')) continue;
      const list = cellsOf(tr);
      const skip = num(kid(trPr, 'gridBefore'), 'val') ?? 0;
      const cells: Cell[] = [];
      let col = skip;
      for (const tc of list) {
        const tcPr = kid(tc, 'tcPr');
        const span = spanOf(tc);
        // Banding ignores the header row, like Word
        const kinds = [
          ...(flags.band1Horz ? [(r - (flags.firstRow ? 1 : 0)) % 2 === 0 ? 'band1Horz' : 'band2Horz'] : []),
          ...(flags.lastCol && col + span >= columns.length ? ['lastCol'] : []), ...(flags.firstCol && col === 0 ? ['firstCol'] : []),
          ...(flags.lastRow && r === rows.length - 1 ? ['lastRow'] : []), ...(flags.firstRow && r === 0 ? ['firstRow'] : []),
        ];
        const parts = chain.flatMap((s) => [s, ...kinds.flatMap((k) => kids(s, 'tblStylePr').filter((p) => attr(p, 'type') === k))]);
        const [top, bottom, left, right] = [r === 0, r === rows.length - 1, col === 0, col + span >= columns.length];
        let borders: ReturnType<typeof edges> = { top: top ? outer.top : outer.insideH, bottom: bottom ? outer.bottom : outer.insideH, left: left ? outer.left : outer.insideV, right: right ? outer.right : outer.insideV };
        let fill: string | null | undefined;
        for (const p of parts) {
          const own = edges(at(p, 'tcPr', 'tcBorders'));
          if (nameOf(p) === 'tblStylePr') borders = { ...borders, ...own, ...(own.insideV !== undefined ? { ...(left ? {} : { left: own.insideV }), ...(right ? {} : { right: own.insideV }) } : {}) };
          fill = shading(at(p, 'tcPr', 'shd')) ?? fill;
        }
        borders = { ...borders, ...edges(kid(tcPr, 'tcBorders')) };
        const direct = shading(kid(tcPr, 'shd'));
        if (direct !== undefined) fill = direct;
        const merge = kid(tcPr, 'vMerge');
        const v = attr(kid(tcPr, 'vAlign'), 'val');
        const blocks = await this.blocks(tc, parts);
        cells.push({
          span, blocks, padding: readMargins(margin, kid(tcPr, 'tcMar')), vertical: v === 'center' ? 'middle' : v === 'bottom' ? 'bottom' : 'top',
          borders: Object.fromEntries((['top', 'right', 'bottom', 'left'] as const).flatMap((k) => (borders[k] ? [[k, borders[k]]] : []))),
          ...(fill ? { fill } : {}), ...(merge ? { merge: attr(merge, 'val') === 'restart' ? ('start' as const) : ('continue' as const) } : {}),
        });
        col += span;
      }
      const h = kid(trPr, 'trHeight');
      out.push({ cells, ...(skip ? { skip } : {}), ...(h ? { height: (num(h, 'val') ?? 0) * TW, exact: attr(h, 'hRule') === 'exact' } : {}), ...(toggle(trPr, 'tblHeader') ? { header: true } : {}), ...(toggle(trPr, 'cantSplit') ? { whole: true } : {}) });
    }
    const jc = attr(kid(tblPr, 'jc') ?? chain.map((s) => at(s, 'tblPr', 'jc')).find(Boolean), 'val');
    // Word lines up the text of the first column with the margin, so the border hangs outside
    return { kind: 'table', columns, rows: out, align: jc === 'center' ? 'center' : jc === 'right' || jc === 'end' ? 'right' : 'left', indent: (num(kid(tblPr, 'tblInd'), 'w') ?? 0) * TW - (attr(kid(tblPr, 'tblInd'), 'w') ? 0 : margin.left) };
  }

  async read(): Promise<DocxContent> {
    const body = kid(this.pkg.xml(this.main), 'body');
    if (!body) throw new OfficeError('El documento está vacío o dañado.', 'The document is empty or damaged.');
    const settings = this.pkg.xml([...this.rels.values()].find((r) => r.type === 'settings')?.target ?? '');
    const sections: DocxSection[] = [];
    let group: Xml[] = [];
    let previous: Pick<DocxSection, 'header' | 'footer'> = { header: {}, footer: {} };
    const close = async (sectPr: Xml | undefined) => {
      const blocks = await this.blocks({ ...body, children: group }, []);
      group = [];
      const s = await this.section(sectPr, blocks, previous);
      previous = s;
      sections.push(s);
    };
    for (const c of kids(body)) {
      if (nameOf(c) === 'sectPr') {
        await close(c);
        continue;
      }
      group.push(c);
      const inner = at(c, 'pPr', 'sectPr');
      if (nameOf(c) === 'p' && inner) await close(inner);
    }
    if (group.length || sections.length === 0) await close(undefined);
    if (this.notes.length) {
      const rule: Paragraph = { kind: 'paragraph', inlines: [], base: { font: 'Arial', size: 6, color: '000000' }, align: 'left', left: 0, right: 300, first: 0, before: 12, after: 4, line: { rule: 'auto', value: 1 }, tabs: [], borders: { bottom: { color: '808080', width: 0.5 } }, keepNext: true };
      sections[sections.length - 1]!.blocks.push(rule, ...this.notes);
    }
    return {
      sections, evenHeaders: toggle(settings, 'evenAndOddHeaders') === true, defaultTab: (num(kid(settings, 'defaultTabStop'), 'val') ?? 720) * TW,
      title: textOf(kid(this.pkg.xml('docProps/core.xml'), 'title')), skipped: this.skipped,
    };
  }

  private async section(s: Xml | undefined, blocks: Block[], previous: Pick<DocxSection, 'header' | 'footer'>): Promise<DocxSection> {
    const [size, mar, cols] = [kid(s, 'pgSz'), kid(s, 'pgMar'), kid(s, 'cols')];
    const v = (e: Xml | undefined, name: string, or: number) => Math.abs(num(e, name) ?? or) * TW;
    const header = { ...previous.header };
    const footer = { ...previous.footer };
    for (const r of kids(s).filter((c) => /^(?:header|footer)Reference$/.test(nameOf(c)))) {
      const target = this.rels.get(attr(r, 'r:id') ?? '')?.target;
      const root = target && this.pkg.xml(target);
      if (!root) continue;
      const outer = this.rels;
      this.rels = this.pkg.relations(target);
      (nameOf(r) === 'headerReference' ? header : footer)[(attr(r, 'type') ?? 'default') as 'default'] = await this.blocks(root, []);
      this.rels = outer;
    }
    const type = attr(kid(s, 'type'), 'val');
    const start = num(kid(s, 'pgNumType'), 'start');
    return {
      frame: { pageWidth: v(size, 'w', 12_240), pageHeight: v(size, 'h', 15_840), top: v(mar, 'top', 1440), bottom: v(mar, 'bottom', 1440), left: v(mar, 'left', 1440) + v(mar, 'gutter', 0), right: v(mar, 'right', 1440) },
      columns: Math.max(1, Math.min(6, num(cols, 'num') ?? 1)), gap: v(cols, 'space', 720), joined: type === 'continuous', blocks, header, footer,
      headerAt: v(mar, 'header', 720), footerAt: v(mar, 'footer', 720), titlePage: toggle(s, 'titlePg') === true, pageFormat: attr(kid(s, 'pgNumType'), 'fmt') ?? 'decimal', ...(start !== undefined ? { pageStart: start } : {}),
    };
  }
}

const pageField = (code: string): 'page' | 'total' | null => (/^\s*PAGE\b/i.test(code) ? 'page' : /^\s*(?:NUMPAGES|SECTIONPAGES)\b/i.test(code) ? 'total' : null);
function readMargins(base: Cell['padding'], e: Xml | undefined): Cell['padding'] {
  if (!e) return base;
  const side = (...names: string[]) => names.map((n) => num(kid(e, n), 'w')).find((x) => x !== undefined);
  return { top: (side('top') ?? base.top / TW) * TW, right: (side('right', 'end') ?? base.right / TW) * TW, bottom: (side('bottom') ?? base.bottom / TW) * TW, left: (side('left', 'start') ?? base.left / TW) * TW };
}
function clean(r: RunProps): TextStyle {
  return {
    font: r.font, size: r.size, color: r.color, ...(r.bold ? { bold: true } : {}), ...(r.italic ? { italic: true } : {}), ...(r.underline ? { underline: true } : {}), ...(r.strike ? { strike: true } : {}),
    ...(r.highlight ? { highlight: r.highlight } : {}), ...(r.shift ? { shift: r.shift } : {}),
  };
}
