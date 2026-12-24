import { fail, ok, type ToolResult } from '@/core/contracts';
import { escapeHtml } from '@/core/security';
import { ES, type Tr } from '@/core/schema/schemaTool';

export type Direction = 'TB' | 'LR';
export type Shape = 'box' | 'round' | 'decision';
export interface DiagramNode {
  id: string;
  text: string;
  shape: Shape;
}
export interface DiagramEdge {
  from: number;
  to: number;
  label: string;
  dashed: boolean;
}
export interface Diagram {
  nodes: DiagramNode[];
  edges: DiagramEdge[];
}

const MAX_NODES = 150;
const MAX_EDGES = 400;
/** A, A [Text], A (Text), A {Text} */
const NODE = /^([\p{L}\p{N}_][\p{L}\p{N}_ .-]{0,79}?)\s*(?:\[([^\]]{1,200})\]|\(([^)]{1,200})\)|\{([^}]{1,200})\})?$/u;

export function parseDiagram(source: string, tr: Tr = ES): ToolResult<Diagram> {
  if (source.length > 100_000) return fail('SIZE', tr('El texto es demasiado largo.', 'The text is too long.'));
  const nodes: DiagramNode[] = [];
  const index = new Map<string, number>();
  const edges: DiagramEdge[] = [];
  const node = (raw: string): number | null => {
    const m = NODE.exec(raw.trim());
    if (!m) return null;
    const [, id = '', box, round, decision] = m;
    const text = box ?? round ?? decision;
    let i = index.get(id);
    if (i === undefined) {
      i = nodes.push({ id, text: id, shape: 'box' }) - 1;
      index.set(id, i);
    }
    if (text !== undefined) nodes[i] = { id, text: text.trim() || id, shape: box !== undefined ? 'box' : round !== undefined ? 'round' : 'decision' };
    return i;
  };
  for (const [n, raw] of source.split(/\r\n|\n|\r/).entries()) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('%%')) continue;
    // The label is whatever follows the last node, after a colon
    const parts = line.split(/\s*(-->|->|-\.->)\s*/);
    const last = parts.at(-1)!;
    const cut = parts.length > 1 ? /^((?:[^:[({]|\[[^\]]*\]|\([^)]*\)|\{[^}]*\})*):(.*)$/.exec(last) : null;
    if (cut) parts[parts.length - 1] = cut[1]!;
    const label = cut?.[2]?.trim().slice(0, 100) ?? '';
    const ids = parts.filter((_, i) => i % 2 === 0).map(node);
    if (ids.includes(null)) return fail('SYNTAX', tr(`Línea ${n + 1}: usa "A -> B: etiqueta" o "A [Texto]".`, `Line ${n + 1}: use "A -> B: label" or "A [Text]".`));
    for (let i = 1; i < ids.length; i++) edges.push({ from: ids[i - 1]!, to: ids[i]!, label, dashed: parts[i * 2 - 1] === '-.->' });
    if (nodes.length > MAX_NODES || edges.length > MAX_EDGES) return fail('LIMIT', tr(`Máximo ${MAX_NODES} elementos y ${MAX_EDGES} conexiones.`, `At most ${MAX_NODES} elements and ${MAX_EDGES} connections.`));
  }
  return nodes.length === 0 ? fail('EMPTY', tr('Escribe al menos un elemento.', 'Enter at least one element.')) : ok({ nodes, edges });
}

/** Numeric ids and quoted entities, so no text can add Mermaid directives or links */
export function toMermaid(d: Diagram, direction: Direction): string {
  const text = (s: string) => `"${s.replace(/[^\p{L}\p{N} .,:/_-]/gu, (c) => `#${c.codePointAt(0)};`)}"`;
  const wrap = { box: ['[', ']'], round: ['(', ')'], decision: ['{', '}'] } as const;
  return [
    `flowchart ${direction}`,
    ...d.nodes.map((n, i) => `  n${i}${wrap[n.shape][0]}${text(n.text)}${wrap[n.shape][1]}`),
    ...d.edges.map((e) => `  n${e.from} ${e.dashed ? '-.->' : '-->'}${e.label ? `|${text(e.label)}|` : ''} n${e.to}`),
  ].join('\n');
}

const CHAR = 7.4;
const LINE = 18;
function wrapText(text: string, max: number): string[] {
  const lines: string[] = [''];
  for (const word of text.split(/\s+/).flatMap((w) => w.match(new RegExp(`.{1,${max}}`, 'gu')) ?? [])) {
    const current = lines[lines.length - 1]!;
    if (current && current.length + word.length + 1 > max) lines.push(word);
    else lines[lines.length - 1] = current ? `${current} ${word}` : word;
  }
  return lines;
}

interface Box {
  /** Index in the diagram, or -1 for a bend of a long connection */
  node: number;
  rank: number;
  lines: string[];
  w: number;
  h: number;
  x: number;
  y: number;
}
export interface Layout {
  boxes: Box[];
  paths: Array<{ edge: DiagramEdge; points: Array<[number, number]>; label: [number, number] }>;
  width: number;
  height: number;
}

/** Point of the same curve that toSvg draws between two bends */
function pointAt(a: [number, number], b: [number, number], t: number, flowsDown: boolean): [number, number] {
  const cubic = (p0: number, p1: number, p2: number, p3: number) => (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3 * p3;
  const eased = (i: 0 | 1) => cubic(a[i], a[i], b[i], b[i]);
  const middle = (i: 0 | 1) => cubic(a[i], (a[i] + b[i]) / 2, (a[i] + b[i]) / 2, b[i]);
  return flowsDown ? [eased(0), middle(1)] : [middle(0), eased(1)];
}

/** Layered layout: break cycles, rank by longest path, order by neighbours, then place */
export function layoutDiagram(d: Diagram, direction: Direction): Layout {
  const count = d.nodes.length;
  const out = d.nodes.map(() => [] as number[]);
  d.edges.forEach((e, i) => e.from !== e.to && out[e.from]!.push(i));

  // Iterative depth-first search; an edge that returns to an open node is drawn against the flow
  const state = new Uint8Array(count);
  const reversed = new Set<number>();
  const finished: number[] = [];
  for (let start = 0; start < count; start++) {
    if (state[start]) continue;
    const stack: Array<[number, number]> = [[start, 0]];
    state[start] = 1;
    while (stack.length) {
      const top = stack[stack.length - 1]!;
      const e = out[top[0]]![top[1]++];
      if (e === undefined) {
        state[top[0]] = 2;
        finished.push(top[0]);
        stack.pop();
      } else {
        const to = d.edges[e]!.to;
        if (state[to] === 1) reversed.add(e);
        else if (state[to] === 0) {
          state[to] = 1;
          stack.push([to, 0]);
        }
      }
    }
  }
  const flow = d.edges.map((e, i) => (reversed.has(i) ? { a: e.to, b: e.from } : { a: e.from, b: e.to }));
  const rank = new Array<number>(count).fill(0);
  const next = d.nodes.map(() => [] as number[]);
  const pending = new Array<number>(count).fill(0);
  for (const f of flow) if (f.a !== f.b) { next[f.a]!.push(f.b); pending[f.b]!++; }
  const queue = rank.map((_, i) => i).filter((i) => pending[i] === 0);
  for (let q = 0; q < queue.length; q++) for (const b of next[queue[q]!]!) {
    rank[b] = Math.max(rank[b]!, rank[queue[q]!]! + 1);
    if (--pending[b]! === 0) queue.push(b);
  }

  const boxes: Box[] = d.nodes.map((n, i) => {
    const lines = wrapText(n.text, 24);
    const [w, h] = [Math.max(...lines.map((l) => l.length)) * CHAR + 28, lines.length * LINE + 20];
    return { node: i, rank: rank[i]!, lines, w: n.shape === 'decision' ? w * 1.4 + 16 : w, h: n.shape === 'decision' ? h * 1.6 + 8 : h, x: 0, y: 0 };
  });
  const chains = flow.map((f) => {
    if (f.a === f.b) return [f.a];
    const chain = [f.a];
    for (let r = rank[f.a]! + 1; r < rank[f.b]!; r++) chain.push(boxes.push({ node: -1, rank: r, lines: [], w: 8, h: 8, x: 0, y: 0 }) - 1);
    return [...chain, f.b];
  });
  const layers: number[][] = [];
  boxes.forEach((b, i) => (layers[b.rank] ??= []).push(i));
  const up = boxes.map(() => [] as number[]);
  const down = boxes.map(() => [] as number[]);
  for (const c of chains) for (let i = 1; i < c.length; i++) { down[c[i - 1]!]!.push(c[i]!); up[c[i]!]!.push(c[i - 1]!); }
  const slot = new Array<number>(boxes.length).fill(0);
  const number_ = (l: number[]) => l.forEach((b, i) => (slot[b] = i));
  layers.forEach(number_);
  for (let sweep = 0; sweep < 8; sweep++) {
    const near = sweep % 2 ? down : up;
    for (const l of sweep % 2 ? [...layers].reverse() : layers) {
      const centre = new Map(l.map((b) => [b, near[b]!.length ? near[b]!.reduce((s, x) => s + slot[x]!, 0) / near[b]!.length : slot[b]!]));
      l.sort((a, b) => centre.get(a)! - centre.get(b)! || slot[a]! - slot[b]!);
      number_(l);
    }
  }

  const flowsDown = direction === 'TB';
  const across = (b: Box) => (flowsDown ? b.w : b.h);
  const along = (b: Box) => (flowsDown ? b.h : b.w);
  const longest = flowsDown ? 0 : Math.max(0, ...d.edges.map((e) => e.label.length));
  const gap = 56 + Math.min(200, longest * CHAR);
  const spans = layers.map((l) => l.reduce((s, b) => s + across(boxes[b]!), 0) + (l.length - 1) * 32);
  const widest = Math.max(...spans);
  let main = 24;
  layers.forEach((l, r) => {
    const depth = Math.max(...l.map((b) => along(boxes[b]!)));
    let cross = 24 + (widest - spans[r]!) / 2;
    for (const i of l) {
      const b = boxes[i]!;
      const [c, m] = [cross + across(b) / 2, main + depth / 2];
      [b.x, b.y] = flowsDown ? [c, m] : [m, c];
      cross += across(b) + 32;
    }
    main += depth + gap;
  });
  const loops = d.edges.some((e) => e.from === e.to) ? 48 : 0;
  const size: [number, number] = [widest + 48 + loops, main - gap + 24 + loops];

  // Labels of connections between the same two elements go at different heights
  const siblings = new Map<string, number[]>();
  flow.forEach((f, i) => {
    const key = `${Math.min(f.a, f.b)}/${Math.max(f.a, f.b)}`;
    siblings.set(key, [...(siblings.get(key) ?? []), i]);
  });
  // Each side of a box shares its width among its connections, in the order of where they go
  const cross = (i: number) => (flowsDown ? boxes[i]!.x : boxes[i]!.y);
  const ports = new Map<string, number[]>();
  chains.forEach((c, i) => {
    if (c.length < 2) return;
    for (const key of [`${c[0]}+`, `${c.at(-1)}-`]) ports.set(key, [...(ports.get(key) ?? []), i]);
  });
  for (const [key, list] of ports) {
    const towards = (i: number) => cross(key.endsWith('+') ? chains[i]![1]! : chains[i]!.at(-2)!);
    list.sort((p, q) => towards(p) - towards(q) || p - q);
  }
  const shiftOf = (key: string, i: number) => {
    const list = ports.get(key)!;
    return (list.indexOf(i) - (list.length - 1) / 2) / list.length;
  };
  const paths = chains.map((chain, i) => {
    const group = siblings.get(`${Math.min(flow[i]!.a, flow[i]!.b)}/${Math.max(flow[i]!.a, flow[i]!.b)}`)!;
    const place = group.indexOf(i);
    const edge = d.edges[i]!;
    const a = boxes[chain[0]!]!;
    if (chain.length === 1) return { edge, points: [[a.x + a.w / 2, a.y - 6], [a.x + a.w / 2 + 28, a.y - 14], [a.x + a.w / 2 + 28, a.y + 14], [a.x + a.w / 2, a.y + 6]] as Array<[number, number]>, label: [a.x + a.w / 2 + 28, a.y] as [number, number] };
    const z = boxes[chain.at(-1)!]!;
    const side = (b: Box, s: 1 | -1): [number, number] => {
      const shift = shiftOf(`${boxes.indexOf(b)}${s === 1 ? '+' : '-'}`, i) * across(b) * 0.7;
      // The border of a decision recedes towards its corners
      const edgeAt = (along(b) / 2) * (d.nodes[b.node]!.shape === 'decision' ? 1 - Math.abs(shift) / (across(b) / 2) : 1);
      return flowsDown ? [b.x + shift, b.y + s * edgeAt] : [b.x + s * edgeAt, b.y + shift];
    };
    const points: Array<[number, number]> = [side(a, 1), ...chain.slice(1, -1).map((c): [number, number] => [boxes[c]!.x, boxes[c]!.y]), side(z, -1)];
    const k = Math.floor((points.length - 1) / 2);
    const label = pointAt(points[k]!, points[k + 1]!, (place + 1) / (group.length + 1), flowsDown);
    return { edge, points: reversed.has(i) ? points.reverse() : points, label };
  });
  return { boxes, paths, width: Math.ceil(flowsDown ? size[0] : size[1]), height: Math.ceil(flowsDown ? size[1] : size[0]) };
}

const f1 = (n: number) => String(Math.round(n * 10) / 10);

/** Only generated numbers and escaped text reach the markup */
export function toSvg(d: Diagram, direction: Direction, title: string): { svg: string; width: number; height: number } {
  const l = layoutDiagram(d, direction);
  const text = (lines: string[], x: number, y: number, extra = '') => lines.map((t, i) => `<text x="${f1(x)}" y="${f1(y + (i - (lines.length - 1) / 2) * LINE)}"${extra}>${escapeHtml(t)}</text>`).join('');
  const curve = (p: Array<[number, number]>, loop: boolean) => {
    if (loop) return `M${p.slice(0, 1).map((q) => q.map(f1).join(' ')).join()}C${p.slice(1).map((q) => q.map(f1).join(' ')).join(', ')}`;
    return p.map(([x, y], i) => {
      if (i === 0) return `M${f1(x)} ${f1(y)}`;
      const [px, py] = p[i - 1]!;
      const [c1, c2] = direction === 'TB' ? [[px, (py + y) / 2], [x, (py + y) / 2]] : [[(px + x) / 2, py], [(px + x) / 2, y]];
      return `C${c1!.map(f1).join(' ')}, ${c2!.map(f1).join(' ')}, ${f1(x)} ${f1(y)}`;
    }).join('');
  };
  const edges = l.paths.map(({ edge, points }) => `<path d="${curve(points, edge.from === edge.to)}" fill="none" stroke="dimgray" stroke-width="1.5"${edge.dashed ? ' stroke-dasharray="6 4"' : ''} marker-end="url(#arrow)"/>`).join('\n');
  const labels = l.paths.filter((p) => p.edge.label).map(({ edge, label: [x, y] }) => {
    const lines = wrapText(edge.label, 28);
    const w = Math.max(...lines.map((t) => t.length)) * 6.6 + 8;
    return `<rect x="${f1(x - w / 2)}" y="${f1(y - (lines.length * LINE) / 2)}" width="${f1(w)}" height="${lines.length * LINE}" fill="white"/>${text(lines, x, y, ' font-size="12"')}`;
  }).join('\n');
  const nodes = l.boxes.filter((b) => b.node >= 0).map((b) => {
    const { shape } = d.nodes[b.node]!;
    const [x, y] = [b.x - b.w / 2, b.y - b.h / 2];
    const style = 'fill="white" stroke="black" stroke-width="1.5"';
    const outline = shape === 'decision'
      ? `<polygon points="${[[b.x, y], [x + b.w, b.y], [b.x, y + b.h], [x, b.y]].map((p) => p.map(f1).join(',')).join(' ')}" ${style}/>`
      : `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(b.w)}" height="${f1(b.h)}" rx="${shape === 'round' ? f1(b.h / 2) : 4}" ${style}/>`;
    return `<g>${outline}${text(b.lines, b.x, b.y)}</g>`;
  }).join('\n');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${l.width}" height="${l.height}" viewBox="0 0 ${l.width} ${l.height}" font-family="sans-serif" font-size="13" text-anchor="middle" dominant-baseline="central" role="img">
<title>${escapeHtml(title)}</title>
<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="dimgray"/></marker></defs>
<rect width="100%" height="100%" fill="white"/>
${edges}
${nodes}
${labels}
</svg>`;
  return { svg, width: l.width, height: l.height };
}
