import type { Tr } from '@/core/schema/schemaTool';
import { drawingColor, readTheme, type Theme } from './color';
import { countAs, plainSymbols } from './docxReader';
import { drawStack, layoutBlocks, stackHeight, type Env } from './layout';
import { paragraph, plainStyle, textsOf, type Align, type Block, type Cell, type Crop, type Edges, type Paragraph, type Row, type Stroke, type Table, type TextStyle } from './model';
import { attr, at, descendants, kid, kids, nameOf, num, OfficeError, OfficePackage, textOf, type Relation, type Xml } from './package';
import { outlineOf, type Box } from './shapes';
import type { Outline, Sheet } from './sheet';
import { PdfBuilder, type PdfResult, type Services } from './toPdf';

const EMU = 1 / 12_700;

/** A slide, layout or master with what it needs to resolve pictures and colours */
interface Part {
  path: string;
  root: Xml;
  rels: Map<string, Relation>;
}
interface Context {
  parts: Part[];
  theme: Theme;
  map: Record<string, string>;
  master: Xml;
  number: number;
}
interface Fill {
  color?: string;
  opacity?: number;
  stops?: Array<{ at: number; color: string }>;
  angle?: number;
  picture?: { rel: string; part: Part };
}
type Job = { kind: 'text'; draw: (s: Sheet, env: Env) => void; blocks: Block[] } | { kind: 'draw'; draw: (s: Sheet, env: Env) => void };

interface Level {
  style: TextStyle;
  align: Align;
  left: number;
  first: number;
  before: { value: number; percent: boolean };
  after: { value: number; percent: boolean };
  line: Paragraph['line'];
  bullet?: { text?: string; auto?: string; start?: number; font?: string; color?: string; size?: number };
}

export class PptxReader {
  private readonly pres: Part;
  private readonly styles: Xml | undefined;
  charts = false;
  hidden = 0;
  readonly width: number;
  readonly height: number;

  constructor(private readonly pkg: OfficePackage, private readonly b: PdfBuilder) {
    const path = [...pkg.relations('').values()].find((r) => r.type === 'officeDocument')?.target ?? 'ppt/presentation.xml';
    const root = pkg.xml(path);
    if (!root || nameOf(root) !== 'presentation') throw new OfficeError('El archivo no es una presentación de PowerPoint (.pptx).', 'The file is not a PowerPoint presentation (.pptx).');
    this.pres = { path, root, rels: pkg.relations(path) };
    this.width = (num(kid(root, 'sldSz'), 'cx') ?? 9_144_000) * EMU;
    this.height = (num(kid(root, 'sldSz'), 'cy') ?? 6_858_000) * EMU;
    this.styles = pkg.xml([...this.pres.rels.values()].find((r) => r.type === 'tableStyles')?.target ?? '');
  }
  private part(path: string | undefined): Part | null {
    const root = path ? this.pkg.xml(path) : undefined;
    return root && path ? { path, root, rels: this.pkg.relations(path) } : null;
  }
  private follow(p: Part | null, type: string): Part | null {
    return this.part(p ? [...p.rels.values()].find((r) => r.type === type)?.target : undefined);
  }

  async slides(): Promise<Job[][]> {
    const out: Job[][] = [];
    let number = 0;
    for (const id of kids(kid(this.pres.root, 'sldIdLst'), 'sldId')) {
      number++;
      await this.b.services.tick();
      const slide = this.part(this.pres.rels.get(attr(id, 'r:id') ?? '')?.target);
      if (!slide) continue;
      if (attr(slide.root, 'show') === '0') {
        this.hidden++;
        continue;
      }
      const layout = this.follow(slide, 'slideLayout');
      const master = this.follow(layout, 'slideMaster');
      const theme = readTheme(this.follow(master, 'theme')?.root);
      const override = [slide, layout].map((p) => at(p?.root, 'clrMapOvr', 'overrideClrMapping')).find(Boolean);
      const map = Object.fromEntries((override ?? kid(master?.root, 'clrMap'))?.attributes.map((a) => [a.name, a.value]) ?? []);
      const parts = [slide, layout, master].filter((p): p is Part => p !== null);
      const ctx: Context = { parts, theme, map, master: master?.root ?? slide.root, number };
      const jobs: Job[] = [];
      await this.background(ctx, jobs);
      const shows = (p: Part | null) => attr(p?.root, 'showMasterSp') !== '0';
      if (master && shows(slide) && shows(layout)) await this.tree(at(master.root, 'cSld', 'spTree'), master, ctx, jobs, true);
      if (layout && shows(slide)) await this.tree(at(layout.root, 'cSld', 'spTree'), layout, ctx, jobs, true);
      await this.tree(at(slide.root, 'cSld', 'spTree'), slide, ctx, jobs, false);
      out.push(jobs);
    }
    return out;
  }

  private fill(holder: Xml | undefined, ctx: Context, part: Part, placeholder?: string): Fill | null | undefined {
    for (const e of kids(holder)) {
      const kind = nameOf(e);
      if (kind === 'noFill') return null;
      if (kind === 'solidFill') return drawingColor(e, ctx.theme, ctx.map, placeholder);
      if (kind === 'pattFill') return drawingColor(kid(e, 'bgClr'), ctx.theme, ctx.map, placeholder);
      if (kind === 'blipFill') return { picture: { rel: attr(kid(e, 'blip'), 'r:embed') ?? '', part } };
      if (kind === 'gradFill') {
        const stops = kids(kid(e, 'gsLst'), 'gs').flatMap((g) => {
          const c = drawingColor(g, ctx.theme, ctx.map, placeholder);
          return c ? [{ at: (num(g, 'pos') ?? 0) / 100_000, color: c.color }] : [];
        });
        if (stops.length > 1) return { stops, angle: (num(kid(e, 'lin'), 'ang') ?? 5_400_000) / 60_000, color: stops[0]!.color };
        if (stops[0]) return { color: stops[0].color };
      }
    }
    return undefined;
  }
  private async paint(jobs: Job[], f: Fill, path: Outline, box: Box, angle = 0, flips: [boolean, boolean] = [false, false]): Promise<void> {
    const picture = f.picture ? await this.b.pictures.load(this.pkg.bytes(f.picture.part.rels.get(f.picture.rel)?.target ?? ''), f.picture.part.rels.get(f.picture.rel)?.target) : null;
    jobs.push({
      kind: 'draw',
      draw: (s) => {
        s.save();
        if (angle || flips[0] || flips[1]) s.turn(box.x + box.w / 2, box.y + box.h / 2, angle, ...flips);
        if (picture) {
          s.clipPath(path);
          s.image(picture, box.x, box.y, box.w, box.h);
        } else if (f.stops) s.gradient(path, box, f.angle ?? 90, f.stops);
        else if (f.color) s.shape(path, { fill: f.color, opacity: f.opacity });
        s.restore();
      },
    });
  }

  private async background(ctx: Context, jobs: Job[]): Promise<void> {
    const box = { x: 0, y: 0, w: this.width, h: this.height };
    const path = outlineOf(undefined, box).path;
    for (const p of ctx.parts) {
      const bg = at(p.root, 'cSld', 'bg');
      if (!bg) continue;
      const ref = kid(bg, 'bgRef');
      let f = this.fill(kid(bg, 'bgPr'), ctx, p);
      if (ref) {
        const color = drawingColor(ref, ctx.theme, ctx.map)?.color;
        const theme = this.follow(ctx.parts[ctx.parts.length - 1]!, 'theme');
        const list = kids(at(theme?.root, 'themeElements', 'fmtScheme', 'bgFillStyleLst'));
        const own = list[(num(ref, 'idx') ?? 1001) - 1001];
        f = own && theme ? this.fill({ ...own, children: [own] }, ctx, theme, color) : color ? { color } : undefined;
      }
      if (f) await this.paint(jobs, f, path, box);
      return;
    }
  }

  private async tree(node: Xml | undefined, part: Part, ctx: Context, jobs: Job[], inherited: boolean, move = (b: Box): Box => b, group?: Fill | null): Promise<void> {
    for (const e of kids(node)) {
      const kind = nameOf(e);
      if (kind === 'AlternateContent') {
        await this.tree(kid(e, 'Choice') && !descendants(kid(e, 'Choice'), 'graphicFrame').length ? kid(e, 'Choice') : kid(e, 'Fallback'), part, ctx, jobs, inherited, move, group);
        continue;
      }
      if (attr(descendants(e, 'cNvPr')[0], 'hidden') === '1') continue;
      const ph = descendants(kids(e).find((c) => /^nv/.test(nameOf(c))), 'ph')[0];
      // Placeholders of the layout and the master are only guides
      if (inherited && ph) continue;
      if (kind === 'grpSp') {
        const x = at(e, 'grpSpPr', 'xfrm');
        const outer = move(readBox(x));
        const [cx, cy, cw, ch] = [num(kid(x, 'chOff'), 'x') ?? 0, num(kid(x, 'chOff'), 'y') ?? 0, num(kid(x, 'chExt'), 'cx') || 1, num(kid(x, 'chExt'), 'cy') || 1].map((v) => v * EMU) as [number, number, number, number];
        await this.tree(e, part, ctx, jobs, inherited, (b) => ({ x: outer.x + ((b.x - cx) * outer.w) / cw, y: outer.y + ((b.y - cy) * outer.h) / ch, w: (b.w * outer.w) / cw, h: (b.h * outer.h) / ch }), this.fill(kid(e, 'grpSpPr'), ctx, part) ?? group);
      } else if (kind === 'sp' || kind === 'cxnSp') await this.shape(e, part, ctx, jobs, move, group);
      else if (kind === 'pic') await this.picture(e, part, ctx, jobs, move);
      else if (kind === 'graphicFrame') {
        const table = descendants(e, 'tbl')[0];
        if (table) this.table(table, move(readBox(kid(e, 'xfrm'))), part, ctx, jobs);
        else if (!descendants(e, 'oleObj').length || !(await this.picture(descendants(e, 'pic')[0], part, ctx, jobs, move))) this.charts = true;
      }
    }
  }

  /** The same placeholder in the layout and the master, which give it position and style */
  private ancestors(e: Xml, ctx: Context, part: Part): Xml[] {
    const ph = descendants(kids(e).find((c) => /^nv/.test(nameOf(c))), 'ph')[0];
    if (!ph || part !== ctx.parts[0]) return [];
    const alike = (type: string) => ({ ctrTitle: 'title', subTitle: 'body', obj: 'body', '': 'body' })[type] ?? type;
    const out: Xml[] = [];
    let [type, idx] = [attr(ph, 'type') ?? '', attr(ph, 'idx')];
    for (const p of ctx.parts.slice(1)) {
      const list = kids(at(p.root, 'cSld', 'spTree')).flatMap((s) => {
        const own = descendants(kids(s).find((c) => /^nv/.test(nameOf(c))), 'ph')[0];
        return own ? [{ s, type: attr(own, 'type') ?? '', idx: attr(own, 'idx') }] : [];
      });
      const last = p === ctx.parts[2];
      const found = (!last && idx !== undefined ? list.find((x) => x.idx === idx) : undefined) ?? list.find((x) => x.type === type) ?? list.find((x) => alike(x.type) === alike(type));
      if (!found) continue;
      out.push(found.s);
      if (found.type) type = found.type;
      idx = found.idx;
    }
    return out;
  }

  private stroke(ln: Xml | undefined, ctx: Context, part: Part, fallback?: { color?: string; width: number }): Stroke | undefined {
    const f = this.fill(ln, ctx, part);
    if (f === null) return undefined;
    const color = f?.color ?? fallback?.color;
    if (!color) return undefined;
    const dash = attr(kid(ln, 'prstDash'), 'val');
    return { color, width: Math.max(0.25, num(ln, 'w') !== undefined ? num(ln, 'w')! * EMU : (fallback?.width ?? 0.75)), ...(dash && dash !== 'solid' ? { dash: true } : {}) };
  }

  private async shape(e: Xml, part: Part, ctx: Context, jobs: Job[], move: (b: Box) => Box, group?: Fill | null): Promise<void> {
    const parents = this.ancestors(e, ctx, part);
    const chain = [e, ...parents];
    const spPr = kid(e, 'spPr');
    const xfrm = chain.map((x) => at(x, 'spPr', 'xfrm')).find(Boolean);
    if (!xfrm) return;
    const box = move(readBox(xfrm));
    const angle = (num(xfrm, 'rot') ?? 0) / 60_000;
    const flips: [boolean, boolean] = [attr(xfrm, 'flipH') === '1', attr(xfrm, 'flipV') === '1'];
    const geometry = chain.map((x) => kid(x, 'spPr')).find((x) => kid(x, 'prstGeom') || kid(x, 'custGeom')) ?? spPr;
    const { path, line } = outlineOf(geometry, box);
    const style = kid(e, 'style');
    const styleFill = (num(kid(style, 'fillRef'), 'idx') ?? 0) > 0 ? drawingColor(kid(style, 'fillRef'), ctx.theme, ctx.map) : undefined;
    let f: Fill | null | undefined = kid(spPr, 'grpFill') ? group : undefined;
    for (const x of chain) f ??= f === null ? null : this.fill(kid(x, 'spPr'), ctx, part);
    if (f === undefined) f = styleFill;
    if (f && !line) await this.paint(jobs, f, path, box, angle, flips);
    const lineRef = num(kid(style, 'lnRef'), 'idx') ?? 0;
    const ln = chain.map((x) => at(x, 'spPr', 'ln')).find(Boolean);
    const stroke = this.stroke(ln, ctx, part, lineRef > 0 ? { color: drawingColor(kid(style, 'lnRef'), ctx.theme, ctx.map)?.color, width: [0, 0.5, 1, 1.5][lineRef] ?? 0.75 } : undefined);
    if (stroke) {
      const heads = line ? [attr(kid(ln, 'headEnd'), 'type'), attr(kid(ln, 'tailEnd'), 'type')].map((t) => t !== undefined && t !== 'none') : [];
      jobs.push({
        kind: 'draw',
        draw: (s) => {
          s.save();
          if (angle || flips[0] || flips[1]) s.turn(box.x + box.w / 2, box.y + box.h / 2, angle, ...flips);
          s.shape(path, { stroke });
          const points = path.filter((q): q is ['M' | 'L', number, number] => q[0] === 'M' || q[0] === 'L');
          if (heads[1]) arrow(s, points[points.length - 2]!, points[points.length - 1]!, stroke);
          if (heads[0]) arrow(s, points[1]!, points[0]!, stroke);
          s.restore();
        },
      });
    }
    const body = kid(e, 'txBody');
    if (!body || !kids(body, 'p').some((p) => descendants(p, 't').some((t) => textOf(t)))) return;
    this.text(body, chain, parents, box, angle, ctx, part, jobs, drawingColor(kid(style, 'fontRef'), ctx.theme, ctx.map)?.color);
  }

  private text(body: Xml, chain: Xml[], parents: Xml[], box: Box, angle: number, ctx: Context, part: Part, jobs: Job[], color?: string): void {
    const props = chain.map((x) => at(x, 'txBody', 'bodyPr'));
    const prop = (name: string) => props.map((p) => attr(p, name)).find((v) => v !== undefined);
    const inset = (name: string, or: number) => Number(prop(name) ?? or) * EMU;
    const [l, r, t, b] = [inset('lIns', 91_440), inset('rIns', 91_440), inset('tIns', 45_720), inset('bIns', 45_720)];
    const fit = kid(props[0], 'normAutofit');
    const scale = (num(fit, 'fontScale') ?? 100_000) / 100_000;
    const tight = 1 - (num(fit, 'lnSpcReduction') ?? 0) / 100_000;
    const type = attr(descendants(kids(chain[0]).find((c) => /^nv/.test(nameOf(c))), 'ph')[0], 'type') ?? (parents.length ? 'body' : '');
    const kind = /title/i.test(type) ? 'titleStyle' : parents.length || type ? 'bodyStyle' : 'otherStyle';
    const lists = [kid(this.pres.root, 'defaultTextStyle'), at(ctx.master, 'txStyles', kind), ...[...chain].reverse().map((x) => at(x, 'txBody', 'lstStyle'))];
    const blocks = this.paragraphs(body, lists, ctx, part, scale, tight, color);
    const vertical = prop('vert');
    const turn = angle + (vertical === 'vert270' ? 270 : vertical && vertical !== 'horz' ? 90 : 0);
    const sideways = turn !== angle;
    // Sideways text is laid out in a box with its sides swapped
    const area = sideways ? { x: box.x + (box.w - box.h) / 2, y: box.y + (box.h - box.w) / 2, w: box.h, h: box.w } : box;
    const anchor = prop('anchor') ?? 't';
    const free = prop('wrap') === 'none';
    jobs.push({
      kind: 'text',
      blocks,
      draw: (s, env) => {
        let width = Math.max(10, area.w - l - r);
        let x = area.x + l;
        if (free) {
          const natural = Math.max(...blocks.map((p) => p.left + p.inlines.reduce((n, i) => n + (i.kind === 'text' ? s.measure(i.text, i.style).width : 0), 0))) + 2;
          if (natural > width) {
            const align = blocks[0]!.align;
            x -= align === 'center' ? (natural - width) / 2 : align === 'right' ? natural - width : 0;
            width = natural;
          }
        }
        let list = layoutBlocks(blocks, width, env);
        // Text slightly taller than its box, because the font is a substitute, shrinks to fit
        const room = area.h - t - b;
        if (fit && stackHeight(list) > room * 1.02) {
          for (let k = 0.95; k > 0.6 && stackHeight(list) > room; k -= 0.05) list = layoutBlocks(blocks.map((p) => resize(p, k)), width, env);
        }
        const h = stackHeight(list);
        const y = anchor === 'ctr' ? area.y + t + (room - h) / 2 : anchor === 'b' ? area.y + area.h - b - h : area.y + t;
        s.save();
        if (turn) s.turn(box.x + box.w / 2, box.y + box.h / 2, turn);
        drawStack(s, list, x, y);
        s.restore();
      },
    });
  }

  private level(base: Level, p: Xml | undefined, ctx: Context, part: Part): Level {
    if (!p) return base;
    const out = { ...base, style: this.run(base.style, kid(p, 'defRPr'), ctx, part) };
    const algn = attr(p, 'algn');
    if (algn) out.align = algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : /^(?:just|dist)/.test(algn) ? 'justify' : 'left';
    if (num(p, 'marL') !== undefined) out.left = num(p, 'marL')! * EMU;
    if (num(p, 'indent') !== undefined) out.first = num(p, 'indent')! * EMU;
    const space = (e: Xml | undefined) => (kid(e, 'spcPct') ? { value: (num(kid(e, 'spcPct'), 'val') ?? 0) / 100_000, percent: true } : { value: (num(kid(e, 'spcPts'), 'val') ?? 0) / 100, percent: false });
    if (kid(p, 'spcBef')) out.before = space(kid(p, 'spcBef'));
    if (kid(p, 'spcAft')) out.after = space(kid(p, 'spcAft'));
    if (kid(p, 'lnSpc')) {
      const s = space(kid(p, 'lnSpc'));
      out.line = s.percent ? { rule: 'auto', value: s.value } : { rule: 'exact', value: s.value };
    }
    if (kid(p, 'buNone')) out.bullet = undefined;
    else if (kid(p, 'buChar')) out.bullet = { ...out.bullet, text: attr(kid(p, 'buChar'), 'char') ?? '•', auto: undefined };
    else if (kid(p, 'buAutoNum')) out.bullet = { ...out.bullet, text: undefined, auto: attr(kid(p, 'buAutoNum'), 'type') ?? 'arabicPeriod', start: num(kid(p, 'buAutoNum'), 'startAt') ?? 1 };
    if (out.bullet) {
      const font = attr(kid(p, 'buFont'), 'typeface');
      const color = drawingColor(kid(p, 'buClr'), ctx.theme, ctx.map)?.color;
      const size = num(kid(p, 'buSzPct'), 'val');
      out.bullet = { ...out.bullet, ...(font ? { font } : {}), ...(color ? { color } : {}), ...(size ? { size: size / 100_000 } : {}) };
    }
    return out;
  }
  private run(base: TextStyle, r: Xml | undefined, ctx: Context, part: Part): TextStyle {
    if (!r) return base;
    const out = { ...base };
    const size = num(r, 'sz');
    if (size) out.size = size / 100;
    const flag = (name: string) => (attr(r, name) === undefined ? undefined : /^(?:1|true)$/.test(attr(r, name)!));
    out.bold = flag('b') ?? out.bold;
    out.italic = flag('i') ?? out.italic;
    if (attr(r, 'u')) out.underline = attr(r, 'u') !== 'none';
    if (attr(r, 'strike')) out.strike = attr(r, 'strike') !== 'noStrike';
    const shift = num(r, 'baseline');
    if (shift !== undefined) out.shift = shift > 0 ? 'super' : shift < 0 ? 'sub' : undefined;
    const face = attr(kid(r, 'latin'), 'typeface');
    if (face) out.font = face.startsWith('+mj') ? ctx.theme.major : face.startsWith('+mn') ? ctx.theme.minor : face;
    const color = this.fill(r, ctx, part)?.color;
    if (color) out.color = color;
    const mark = drawingColor(kid(r, 'highlight'), ctx.theme, ctx.map)?.color;
    if (mark) out.highlight = mark;
    return out;
  }

  private paragraphs(body: Xml, lists: Array<Xml | undefined>, ctx: Context, part: Part, scale: number, tight: number, color?: string): Paragraph[] {
    const counters: number[] = [];
    return kids(body, 'p').map((p) => {
      const pPr = kid(p, 'pPr');
      const depth = num(pPr, 'lvl') ?? 0;
      const start: Level = {
        style: { ...plainStyle(18, ctx.theme.minor), color: ctx.theme.colors[ctx.map.tx1 ?? 'dk1'] ?? '000000' },
        align: 'left', left: 0, first: 0, before: { value: 0, percent: false }, after: { value: 0, percent: false }, line: { rule: 'auto', value: 1 },
      };
      let level = lists.reduce<Level>((l, list) => this.level(this.level(l, kid(list, 'defPPr'), ctx, part), kid(list, `lvl${depth + 1}pPr`), ctx, part), start);
      if (color) level = { ...level, style: { ...level.style, color } };
      level = this.level(level, pPr, ctx, part);
      const fit = (s: TextStyle): TextStyle => ({ ...s, size: s.size * scale });
      const inlines: Paragraph['inlines'] = [];
      for (const r of kids(p)) {
        const kind = nameOf(r);
        const style = fit(this.run(level.style, kid(r, 'rPr'), ctx, part));
        const link = part.rels.get(attr(at(r, 'rPr', 'hlinkClick'), 'r:id') ?? '');
        if (link?.external) Object.assign(style, { link: link.target, underline: true, color: ctx.theme.colors.hlink });
        const caps = attr(kid(r, 'rPr'), 'cap') === 'all';
        if (kind === 'r') inlines.push({ kind: 'text', text: caps ? textOf(kid(r, 't')).toUpperCase() : textOf(kid(r, 't')), style });
        else if (kind === 'fld') inlines.push({ kind: 'text', text: attr(r, 'type') === 'slidenum' ? String(ctx.number) : textOf(kid(r, 't')), style });
        else if (kind === 'br') inlines.push({ kind: 'break', style });
      }
      const first = inlines.find((i) => i.kind === 'text');
      const base = first?.kind === 'text' ? first.style : fit(this.run(level.style, kid(p, 'endParaRPr'), ctx, part));
      const gap = (s: Level['before']) => (s.percent ? s.value * base.size * 1.2 : s.value) * tight;
      const out = paragraph(inlines, {
        base, align: level.align, left: level.left, first: level.first, before: gap(level.before), after: gap(level.after),
        line: level.line.rule === 'auto' ? { rule: 'auto', value: level.line.value * tight } : { rule: 'exact', value: level.line.value * tight },
      });
      const b = level.bullet;
      if (b && first && (b.text || b.auto)) {
        counters.length = depth + 1;
        counters[depth] = (counters[depth] ?? (b.start ?? 1) - 1) + 1;
        const symbol = /wingdings|symbol|webdings/i.test(b.font ?? '');
        const text = b.auto ? autoNumber(counters[depth], b.auto) : symbol ? plainSymbols([...b.text!].map((c) => (c.charCodeAt(0) < 256 ? String.fromCharCode(0xf000 + c.charCodeAt(0)) : c)).join('')) : plainSymbols(b.text!);
        out.marker = { text, style: { font: symbol || !b.font || b.font.startsWith('+') ? base.font : b.font, size: base.size * (b.size ?? 1), color: b.color ?? base.color, ...(b.auto && base.bold ? { bold: true } : {}) } };
      } else if (first) {
        if (!b) counters.length = Math.min(counters.length, depth);
        if (level.first < 0) out.first = level.first;
      }
      return out;
    });
  }

  private async picture(e: Xml | undefined, part: Part, ctx: Context, jobs: Job[], move: (b: Box) => Box): Promise<boolean> {
    const xfrm = e && [e, ...this.ancestors(e, ctx, part)].map((x) => at(x, 'spPr', 'xfrm')).find(Boolean);
    const target = part.rels.get(attr(at(e, 'blipFill', 'blip'), 'r:embed') ?? '')?.target;
    const picture = await this.b.pictures.load(this.pkg.bytes(target ?? ''), target);
    if (!e || !xfrm || !picture) return false;
    const box = move(readBox(xfrm));
    const src = at(e, 'blipFill', 'srcRect');
    const crop = ['l', 't', 'r', 'b'].map((k) => (num(src, k) ?? 0) / 100_000) as Crop;
    const angle = (num(xfrm, 'rot') ?? 0) / 60_000;
    const { path } = outlineOf(kid(e, 'spPr'), box);
    const stroke = kid(kid(e, 'spPr'), 'ln') ? this.stroke(at(e, 'spPr', 'ln'), ctx, part) : undefined;
    jobs.push({
      kind: 'draw',
      draw: (s) => {
        s.save();
        if (angle || attr(xfrm, 'flipH') || attr(xfrm, 'flipV')) s.turn(box.x + box.w / 2, box.y + box.h / 2, angle, attr(xfrm, 'flipH') === '1', attr(xfrm, 'flipV') === '1');
        s.save();
        s.clipPath(path);
        s.image(picture, box.x, box.y, box.w, box.h, crop);
        s.restore();
        if (stroke) s.shape(path, { stroke });
        s.restore();
      },
    });
    return true;
  }

  private table(t: Xml, box: Box, part: Part, ctx: Context, jobs: Job[]): void {
    const tblPr = kid(t, 'tblPr');
    const id = textOf(kid(tblPr, 'tableStyleId'));
    const style = kids(this.styles, 'tblStyle').find((s) => attr(s, 'styleId') === id);
    const uses = (name: string) => /^(?:1|true)$/.test(attr(tblPr, name) ?? '');
    const rows = kids(t, 'tr');
    const columns = kids(kid(t, 'tblGrid'), 'gridCol').map((g) => (num(g, 'w') ?? 0) * EMU);
    const out: Row[] = rows.map((tr, r) => {
      const cells: Cell[] = [];
      kids(tr, 'tc').forEach((tc, c) => {
        if (attr(tc, 'hMerge') === '1') return;
        const tcPr = kid(tc, 'tcPr');
        const kinds = ['wholeTbl', ...(uses('bandRow') ? [(r - (uses('firstRow') ? 1 : 0)) % 2 === 0 ? 'band1H' : 'band2H'] : []), ...(uses('firstCol') && c === 0 ? ['firstCol'] : []), ...(uses('lastRow') && r === rows.length - 1 ? ['lastRow'] : []), ...(uses('firstRow') && r === 0 ? ['firstRow'] : [])];
        const parts = kinds.flatMap((k) => kids(style, k));
        let f: Fill | null | undefined;
        const borders: Edges<Stroke> = {};
        for (const p of parts) {
          f = this.fill(at(p, 'tcStyle', 'fill'), ctx, part) ?? f;
          for (const [name, side] of [['left', 'left'], ['right', 'right'], ['top', 'top'], ['bottom', 'bottom'], ['insideH', r ? 'top' : ''], ['insideV', c ? 'left' : '']] as const) {
            const ln = at(p, 'tcStyle', 'tcBdr', name, 'ln');
            const s = ln && side ? this.stroke(ln, ctx, part) : undefined;
            if (s && side) borders[side] = s;
          }
        }
        const own = this.fill(tcPr, ctx, part);
        if (own !== undefined) f = own;
        for (const [name, side] of [['lnL', 'left'], ['lnR', 'right'], ['lnT', 'top'], ['lnB', 'bottom']] as const) {
          const ln = kid(tcPr, name);
          if (!ln) continue;
          const s = this.stroke(ln, ctx, part);
          if (s) borders[side] = s;
          else delete borders[side];
        }
        const text = parts.map((p) => kid(p, 'tcTxStyle')).filter(Boolean).pop();
        const color = drawingColor(text, ctx.theme, ctx.map)?.color;
        const blocks = this.paragraphs(kid(tc, 'txBody') ?? tc, [kid(this.pres.root, 'defaultTextStyle'), at(ctx.master, 'txStyles', 'otherStyle')], ctx, part, 1, 1, color);
        if (attr(text, 'b') === 'on') for (const p of blocks) for (const i of p.inlines) if (i.kind === 'text' && i.style.bold === undefined) i.style.bold = true;
        const margin = (name: string, or: number) => (num(tcPr, name) ?? or) * EMU;
        const anchor = attr(tcPr, 'anchor');
        const tall = (num(tc, 'rowSpan') ?? 1) > 1;
        cells.push({
          span: num(tc, 'gridSpan') ?? 1, blocks, borders, padding: { left: margin('marL', 91_440), right: margin('marR', 91_440), top: margin('marT', 45_720), bottom: margin('marB', 45_720) },
          vertical: anchor === 'ctr' ? 'middle' : anchor === 'b' ? 'bottom' : 'top', ...(f?.color ? { fill: f.color } : {}), ...(attr(tc, 'vMerge') === '1' ? { merge: 'continue' as const } : tall ? { merge: 'start' as const } : {}),
        });
      });
      return { cells, height: (num(tr, 'h') ?? 0) * EMU };
    });
    const table: Table = { kind: 'table', columns, rows: out, align: 'left', indent: 0 };
    const width = columns.reduce((x, y) => x + y, 0);
    jobs.push({ kind: 'text', blocks: [table], draw: (s, env) => drawStack(s, layoutBlocks([table], width + 1, env), box.x, box.y) });
  }
}

const readBox = (x: Xml | undefined): Box => ({ x: (num(kid(x, 'off'), 'x') ?? 0) * EMU, y: (num(kid(x, 'off'), 'y') ?? 0) * EMU, w: (num(kid(x, 'ext'), 'cx') ?? 0) * EMU, h: (num(kid(x, 'ext'), 'cy') ?? 0) * EMU });

function arrow(s: Sheet, from: readonly [string, number, number], to: readonly [string, number, number], stroke: Stroke): void {
  const a = Math.atan2(to[2] - from[2], to[1] - from[1]);
  const size = Math.max(5, stroke.width * 3.5);
  const wing = (d: number): [number, number] => [to[1] - Math.cos(a + d) * size, to[2] - Math.sin(a + d) * size];
  s.shape([['M', to[1], to[2]], ['L', ...wing(0.42)], ['L', ...wing(-0.42)], ['Z']], { fill: stroke.color });
}
function resize(p: Paragraph, k: number): Paragraph {
  const s = (x: TextStyle) => ({ ...x, size: x.size * k });
  return { ...p, base: s(p.base), before: p.before * k, after: p.after * k, inlines: p.inlines.map((i) => ('style' in i ? { ...i, style: s(i.style) } : i)), ...(p.marker ? { marker: { ...p.marker, style: s(p.marker.style) } } : {}) };
}
function autoNumber(n: number, type: string): string {
  const t = countAs(n, /^alphaLc/.test(type) ? 'lowerLetter' : /^alphaUc/.test(type) ? 'upperLetter' : /^romanLc/.test(type) ? 'lowerRoman' : /^romanUc/.test(type) ? 'upperRoman' : 'decimal');
  return /ParenBoth$/.test(type) ? `(${t})` : /ParenR$/.test(type) ? `${t})` : /Period$/.test(type) ? `${t}.` : t;
}

export async function pptxToPdf(bytes: Uint8Array, name: string, services: Services, tr: Tr): Promise<PdfResult> {
  const b = await PdfBuilder.create(services, '');
  const reader = new PptxReader(OfficePackage.open(bytes, name), b);
  const slides = await reader.slides();
  if (slides.length === 0) throw new OfficeError('La presentación no tiene diapositivas visibles.', 'The presentation has no visible slides.');
  await b.bank.prepare(slides.flatMap((jobs) => jobs.flatMap((j) => (j.kind === 'text' ? [...textsOf(j.blocks)] : []))));
  const env: Env = { bank: b.bank, frame: { pageWidth: reader.width, pageHeight: reader.height, top: 0, bottom: 0, left: 0, right: 0 }, defaultTab: 72 };
  for (const jobs of slides) {
    await services.tick();
    const s = b.addSheet(reader.width, reader.height);
    for (const j of jobs) j.draw(s, env);
  }
  const warnings: string[] = [];
  if (reader.charts) warnings.push(tr('Los gráficos, diagramas SmartArt y videos no se convierten.', 'Charts, SmartArt and videos are not converted.'));
  if (reader.hidden) warnings.push(tr(`Se omitieron ${reader.hidden} diapositiva(s) ocultas.`, `${reader.hidden} hidden slide(s) were left out.`));
  return b.finish(tr, warnings);
}
