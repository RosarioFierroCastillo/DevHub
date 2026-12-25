import { parse, type DefaultTreeAdapterTypes } from 'parse5';
import type { Tr } from '@/core/schema/schemaTool';
import { paragraph, type Align, type Block, type Cell, type Inline, type Paragraph, type Row, type Table, type TextStyle } from './model';
import type { PictureStore } from './sheet';

type Node = DefaultTreeAdapterTypes.ChildNode;
type Element = DefaultTreeAdapterTypes.Element;

const SKIP = new Set(['head', 'script', 'style', 'template', 'noscript', 'iframe', 'object', 'embed', 'video', 'audio', 'canvas', 'svg', 'math', 'select', 'button', 'textarea', 'title', 'meta', 'link']);
const BLOCKS = new Set(['p', 'div', 'section', 'article', 'main', 'header', 'footer', 'nav', 'aside', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'table', 'pre', 'blockquote', 'hr', 'figure', 'figcaption', 'address', 'details', 'summary', 'form', 'fieldset', 'body', 'html', 'caption']);
const HEADINGS: Record<string, [size: number, before: number, after: number]> = { h1: [20, 14, 8], h2: [16, 14, 6], h3: [13.5, 12, 5], h4: [12, 10, 4], h5: [11, 8, 4], h6: [10, 8, 4] };
const NAMED: Record<string, string> = { black: '000000', white: 'ffffff', red: 'ff0000', green: '008000', blue: '0000ff', gray: '808080', grey: '808080', orange: 'ffa500', purple: '800080', navy: '000080', teal: '008080', maroon: '800000', yellow: 'ffff00' };

const attrOf = (e: Element, name: string) => e.attrs.find((a) => a.name === name)?.value;
function cssColor(value: string | undefined): string | undefined {
  const v = value?.trim().toLowerCase() ?? '';
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(v)?.[1];
  if (hex) return hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
  const rgb = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/.exec(v);
  if (rgb) return rgb.slice(1, 4).map((n) => Math.min(255, Number(n)).toString(16).padStart(2, '0')).join('');
  return NAMED[v];
}
const css = (e: Element): Map<string, string> => new Map((attrOf(e, 'style') ?? '').split(';').flatMap((d) => {
  const i = d.indexOf(':');
  return i > 0 ? [[d.slice(0, i).trim().toLowerCase(), d.slice(i + 1).trim()] as [string, string]] : [];
}));

interface Context {
  style: TextStyle;
  align: Align;
  left: number;
  pre: boolean;
  list: number;
  quote: boolean;
}

/** Turns HTML into plain blocks. Nothing is executed and nothing is fetched. */
export async function htmlToBlocks(html: string, width: number, pictures: PictureStore, tr: Tr): Promise<{ blocks: Block[]; title: string; warnings: string[] }> {
  const root = parse(html);
  let title = '';
  let remote = 0;
  let depth = 0;
  const base: TextStyle = { font: 'Arial', size: 10.5, color: '000000' };

  const walk = async (nodes: Node[], ctx: Context, room: number): Promise<Block[]> => {
    if (++depth > 200) {
      depth--;
      return [];
    }
    const out: Block[] = [];
    let line: Inline[] = [];
    const flush = (extra: Partial<Paragraph> = {}) => {
      while (line.length && line[line.length - 1]!.kind === 'break') line.pop();
      if (!ctx.pre) {
        const first = line[0];
        if (first?.kind === 'text') first.text = first.text.trimStart();
        const last = line[line.length - 1];
        if (last?.kind === 'text') last.text = last.text.trimEnd();
      }
      line = line.filter((i) => i.kind !== 'text' || i.text);
      if (line.length) out.push(paragraph(line, { base: ctx.style, align: ctx.align, left: ctx.left, after: 6, line: { rule: 'auto', value: 1.15 }, ...(ctx.quote ? { borders: { left: { color: 'b0b8c4', width: 2 } } } : {}), ...extra }));
      line = [];
    };
    const inline = async (n: Node, c: Context): Promise<void> => {
      if (n.nodeName === '#text') {
        const raw = (n as DefaultTreeAdapterTypes.TextNode).value;
        const before = line[line.length - 1];
        let text = c.pre ? raw.replace(/\r\n?/g, '\n') : raw.replace(/[ \t\r\n\f]+/g, ' ');
        if (!c.pre && text.startsWith(' ') && (!before || before.kind === 'break' || (before.kind === 'text' && before.text.endsWith(' ')))) text = text.slice(1);
        if (text) line.push({ kind: 'text', text, style: c.style });
        return;
      }
      if (!('tagName' in n)) return;
      const tag = n.tagName;
      if (SKIP.has(tag)) return;
      if (tag === 'br') {
        line.push({ kind: 'break', style: c.style });
        return;
      }
      if (BLOCKS.has(tag)) {
        flush();
        out.push(...(await element(n, c, room)));
        return;
      }
      if (tag === 'img') {
        const data = /^data:(image\/[a-z+.-]+);base64,([a-z\d+/=\s]+)$/i.exec(attrOf(n, 'src') ?? '');
        const picture = data ? await pictures.load(Uint8Array.from(atob(data[2]!.replace(/\s/g, '')), (ch) => ch.charCodeAt(0)), data[1]) : null;
        if (!data) remote++;
        if (picture) {
          const wanted = Number(attrOf(n, 'width')) * 0.75 || picture.width * 0.75;
          const w = Math.min(wanted, room - c.left);
          line.push({ kind: 'image', picture, width: w, height: Math.min(600, (w * picture.height) / picture.width) });
        } else {
          const alt = attrOf(n, 'alt');
          line.push({ kind: 'text', text: `[${alt || tr('imagen', 'image')}]`, style: { ...c.style, color: '666666' } });
        }
        return;
      }
      if (tag === 'input') {
        if (attrOf(n, 'type') === 'checkbox') line.push({ kind: 'text', text: attrOf(n, 'checked') !== undefined ? '☑ ' : '☐ ', style: c.style });
        return;
      }
      const style = { ...c.style };
      if (/^(?:b|strong|th)$/.test(tag)) style.bold = true;
      if (/^(?:i|em|cite|var|dfn)$/.test(tag)) style.italic = true;
      if (/^(?:u|ins)$/.test(tag)) style.underline = true;
      if (/^(?:s|del|strike)$/.test(tag)) style.strike = true;
      if (tag === 'sup' || tag === 'sub') style.shift = tag === 'sup' ? 'super' : 'sub';
      if (tag === 'mark') style.highlight = 'fff3a3';
      if (/^(?:code|kbd|samp|tt)$/.test(tag)) Object.assign(style, { font: 'Courier New', size: c.style.size * 0.95 });
      if (tag === 'small') style.size *= 0.85;
      const href = tag === 'a' ? attrOf(n, 'href') : undefined;
      if (href && /^(?:https?:\/\/|mailto:)/i.test(href)) Object.assign(style, { link: href, color: '1d4ed8', underline: true });
      dress(style, css(n));
      if (tag === 'q') line.push({ kind: 'text', text: '“', style });
      for (const k of n.childNodes) await inline(k, { ...c, style });
      if (tag === 'q') line.push({ kind: 'text', text: '”', style });
    };
    for (const n of nodes) await inline(n, ctx);
    flush();
    depth--;
    return out;
  };
  const dress = (style: TextStyle, rules: Map<string, string>) => {
    const color = cssColor(rules.get('color'));
    if (color) style.color = color;
    if (/^(?:bold|[6-9]00)/.test(rules.get('font-weight') ?? '')) style.bold = true;
    if (/italic/.test(rules.get('font-style') ?? '')) style.italic = true;
    if (/underline/.test(rules.get('text-decoration') ?? '')) style.underline = true;
    const size = /^([\d.]+)(px|pt)$/.exec(rules.get('font-size') ?? '');
    if (size) style.size = Math.min(96, Math.max(5, Number(size[1]) * (size[2] === 'px' ? 0.75 : 1)));
  };

  const element = async (e: Element, parent: Context, room: number): Promise<Block[]> => {
    const tag = e.tagName;
    const rules = css(e);
    if (rules.get('display') === 'none' || attrOf(e, 'hidden') !== undefined) return [];
    const ctx: Context = { ...parent, style: { ...parent.style } };
    const align = /^(left|center|right|justify)$/.exec(rules.get('text-align') ?? attrOf(e, 'align') ?? '')?.[1];
    if (align) ctx.align = align as Align;
    dress(ctx.style, rules);
    const heading = HEADINGS[tag];
    if (heading) {
      Object.assign(ctx.style, { size: heading[0], bold: true });
      const list = await walk(e.childNodes, ctx, room);
      list.forEach((b, i) => b.kind === 'paragraph' && Object.assign(b, { before: i ? 0 : heading[1], after: heading[2], keepNext: true }));
      return list;
    }
    if (tag === 'hr') return [paragraph([], { base: { ...base, size: 4 }, before: 4, after: 8, left: ctx.left, borders: { bottom: { color: 'b0b8c4', width: 0.75 } } })];
    if (tag === 'pre') {
      Object.assign(ctx.style, { font: 'Courier New', size: 9 });
      const list = await walk(e.childNodes, { ...ctx, pre: true }, room);
      for (const b of list) {
        if (b.kind !== 'paragraph') continue;
        const last = b.inlines[b.inlines.length - 1];
        if (last?.kind === 'text') last.text = last.text.replace(/\n+$/, '');
        Object.assign(b, { fill: 'f3f5f8', line: { rule: 'auto', value: 1.1 }, after: 8 });
      }
      return list;
    }
    if (tag === 'blockquote') return walk(e.childNodes, { ...ctx, left: ctx.left + 16, quote: true }, room);
    if (tag === 'dd') return walk(e.childNodes, { ...ctx, left: ctx.left + 24 }, room);
    if (tag === 'dt' || tag === 'caption') ctx.style.bold = true;
    if (tag === 'ul' || tag === 'ol') return list(e, ctx, room);
    if (tag === 'table') return table(e, ctx, room);
    return walk(e.childNodes, ctx, room);
  };

  const list = async (e: Element, ctx: Context, room: number): Promise<Block[]> => {
    const out: Block[] = [];
    let n = Number(attrOf(e, 'start') ?? 1) || 1;
    const left = ctx.left + 20;
    for (const item of e.childNodes) {
      if (!('tagName' in item)) continue;
      if (item.tagName !== 'li') {
        out.push(...(await element(item, { ...ctx, left }, room)));
        continue;
      }
      const blocks = await walk(item.childNodes, { ...ctx, left, list: ctx.list + 1 }, room);
      const first = blocks[0]?.kind === 'paragraph' && blocks[0].left === left && !blocks[0].marker ? blocks[0] : paragraph([], { base: ctx.style, left });
      if (first !== blocks[0]) blocks.unshift(first);
      // A task box replaces the bullet
      const box = first.inlines[0];
      const task = box?.kind === 'text' && /^[☑☐] $/.test(box.text) ? box.text.trim() : null;
      if (task) first.inlines.shift();
      Object.assign(first, { first: -15, marker: { text: task ?? (e.tagName === 'ol' ? `${n}.` : ['•', '–', '•'][ctx.list % 3]!), style: { ...ctx.style, underline: false } } });
      for (const b of blocks) if (b.kind === 'paragraph') b.after = 3;
      out.push(...blocks);
      n++;
    }
    const last = out[out.length - 1];
    if (last?.kind === 'paragraph' && ctx.list === 0) last.after = 8;
    return out;
  };

  const table = async (e: Element, ctx: Context, room: number): Promise<Block[]> => {
    const rows: Array<{ cells: Element[]; head: boolean }> = [];
    const before: Block[] = [];
    const collect = (nodes: Node[], head: boolean) => {
      for (const n of nodes) {
        if (!('tagName' in n)) continue;
        if (n.tagName === 'tr') rows.push({ cells: n.childNodes.filter((c): c is Element => 'tagName' in c && /^t[dh]$/.test(c.tagName)), head });
        else if (/^t(?:head|body|foot)$/.test(n.tagName)) collect(n.childNodes, n.tagName === 'thead');
      }
    };
    for (const n of e.childNodes) if ('tagName' in n && n.tagName === 'caption') before.push(...(await element(n, ctx, room)));
    collect(e.childNodes, false);
    const line = { color: 'aab2bd', width: 0.5 };
    const borders = { top: line, right: line, bottom: line, left: line };
    const padding = { top: 3, right: 5, bottom: 3, left: 5 };
    const held = new Map<number, { rows: number; span: number }>();
    const weights: number[] = [];
    const grid: Array<Array<{ e?: Element; span: number; merge?: 'start' | 'continue'; head: boolean }>> = [];
    for (const r of rows) {
      const cells: (typeof grid)[number] = [];
      let col = 0;
      const skipHeld = () => {
        for (let h = held.get(col); h; h = held.get(col)) {
          cells.push({ span: h.span, merge: 'continue', head: false });
          if (--h.rows === 0) held.delete(col);
          col += h.span;
        }
      };
      for (const c of r.cells) {
        skipHeld();
        const span = Math.min(50, Math.max(1, Number(attrOf(c, 'colspan')) || 1));
        const tall = Math.min(500, Math.max(1, Number(attrOf(c, 'rowspan')) || 1));
        cells.push({ e: c, span, head: r.head || c.tagName === 'th', ...(tall > 1 ? { merge: 'start' as const } : {}) });
        if (tall > 1) held.set(col, { rows: tall - 1, span });
        const text = plain(c).trim();
        const need = Math.max(...text.split(/\s+/).map((w) => w.length + 1), Math.min(45, text.length));
        for (let k = 0; k < span; k++) weights[col + k] = Math.max(weights[col + k] ?? 3, need / span);
        col += span;
      }
      skipHeld();
      grid.push(cells);
    }
    if (!weights.length) return before;
    const total = Array.from(weights, (w) => (w ?? 3) * 6 + 12);
    const sum = total.reduce((a, b) => a + b, 0);
    const space = room - ctx.left;
    const k = sum > space || /100%/.test(attrOf(e, 'width') ?? css(e).get('width') ?? '') ? space / sum : 1;
    const columns = total.map((w) => w * k);
    const out: Table = { kind: 'table', columns, rows: [], align: 'left', indent: ctx.left };
    for (const [i, r] of grid.entries()) {
      const cells: Cell[] = [];
      let col = 0;
      for (const c of r) {
        const w = columns.slice(col, col + c.span).reduce((a, b) => a + b, 0) - 10;
        const blocks = c.e ? await element(c.e, { ...ctx, left: 0, quote: false, align: 'left', style: { ...ctx.style, size: Math.min(ctx.style.size, 9.5), ...(c.head ? { bold: true } : {}) } }, w) : [];
        for (const b of blocks) if (b.kind === 'paragraph') Object.assign(b, { after: 0, before: 0 });
        const fill = c.e ? cssColor(css(c.e).get('background-color') ?? css(c.e).get('background') ?? attrOf(c.e, 'bgcolor')) : undefined;
        cells.push({ span: c.span, blocks: blocks.length ? blocks : [paragraph([], { base: { ...base, size: 9.5 } })], borders, padding, vertical: 'top', ...(c.merge ? { merge: c.merge } : {}), ...(fill ? { fill } : c.head ? { fill: 'eef2f7' } : {}) });
        col += c.span;
      }
      const row: Row = { cells };
      if (i === 0 && r.length > 0 && r.every((c) => c.head)) row.header = true;
      if (cells.length) out.rows.push(row);
    }
    return [...before, out, paragraph([], { base: { ...base, size: 6 } })];
  };

  const find = (nodes: Node[], tag: string): Element | undefined => {
    for (const n of nodes) {
      if (!('tagName' in n)) continue;
      if (n.tagName === tag) return n;
      const inner = find(n.childNodes, tag);
      if (inner) return inner;
    }
    return undefined;
  };
  const head = find(root.childNodes, 'title');
  if (head) title = plain(head).trim();
  const body = find(root.childNodes, 'body');
  const blocks = body ? await element(body, { style: base, align: 'left', left: 0, pre: false, list: 0, quote: false }, width) : [];
  const warnings = remote ? [tr(`${remote} imagen(es) están en otro sitio y no se descargan: en su lugar sale su descripción.`, `${remote} image(s) live on another site and are not downloaded: their description appears instead.`)] : [];
  return { blocks, title, warnings };
}

function plain(n: Element): string {
  return n.childNodes.map((c) => (c.nodeName === '#text' ? (c as DefaultTreeAdapterTypes.TextNode).value : 'tagName' in c ? plain(c) : '')).join('');
}

/** Plain text keeps its lines, spaces and page breaks */
export function textToBlocks(text: string, mono: boolean): Block[] {
  const style: TextStyle = mono ? { font: 'Courier New', size: 9.5, color: '000000' } : { font: 'Arial', size: 10.5, color: '000000' };
  let next = false;
  return text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').split('\n').map((raw) => {
    const pageBreak = next || raw.startsWith('\f');
    next = raw.length > 1 && raw.endsWith('\f');
    const line = raw.replace(/\f/g, '');
    return paragraph(line ? [{ kind: 'text', text: line, style }] : [], { base: style, line: { rule: 'auto', value: 1.15 }, ...(pageBreak ? { pageBreak } : {}) });
  });
}
