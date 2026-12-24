import { describe, expect, it } from 'vitest';
import { layoutDiagram, parseDiagram, toMermaid, toSvg } from './diagram';
import { renderMarkdown } from './markdown';

const html = (s: string) => {
  const r = renderMarkdown(s, 't', 'es');
  if (!r.ok) throw new Error(r.message);
  return r.data.html;
};
const parse = (s: string) => {
  const r = parseDiagram(s);
  if (!r.ok) throw new Error(r.message);
  return r.data;
};

describe('F3-17 Markdown', () => {
  it('renders common Markdown', () => {
    const h = html('# T\n\n**a** `b`\n\n| x |\n| - |\n| 1 |\n\n- [x] ok\n- [ ] no');
    for (const part of ['<h1>T</h1>', '<strong>a</strong>', '<code>b</code>', '<td>1</td>', '☑', '☐']) expect(h).toContain(part);
    for (const [source, count] of [['# hola\n\n[a](https://x.test)', 0], ['a <b onclick="x()">b</b>', 1], ['a <script>x</script>', 1]] as const) {
      const r = renderMarkdown(source, 't', 'es');
      expect(r.ok && r.warnings, source).toHaveLength(count);
    }
  });
  it('removes active content', () => {
    for (const bad of ['<script>x()</script>', '<img src=x onerror=x()>', '[a](javascript:x())', '<iframe src="https://x.test"></iframe>', '<svg onload=x()>', '<form action="https://x.test"><input></form>', '<style>*{}</style>', '<a href="data:text/html,x">a</a>', '<p style="background:url(https://x.test)" onclick="x()">p</p>', '<math><mtext><script>x()</script></mtext></math>', '[a](vbscript:x)', '<base href="https://x.test">', '<meta http-equiv="refresh" content="0">']) {
      expect(html(`antes\n\n${bad}`), bad).not.toMatch(/<script|onerror|onload|onclick|javascript:|vbscript:|<iframe|<svg|<form|<input|<style|style=|data:text|<math|<base|<meta/i);
    }
  });
  it('does not keep remote images and escapes the title', () => {
    const r = renderMarkdown('![logo](https://x.test/a.png) ![ok](data:image/png;base64,AAAA)', '</title><script>', 'es');
    if (!r.ok) throw new Error();
    expect(r.data.html).toContain('[logo]');
    expect(r.data.html).not.toContain('x.test');
    expect(r.data.html).toContain('data:image/png');
    expect(r.data.page).not.toContain('<script>');
    expect(r.warnings).toHaveLength(1);
  });
});

describe('F3-17 diagrams', () => {
  it('parses chains, shapes, labels and dashed lines', () => {
    const d = parse('# nota\na (Inicio) -> b {¿Sí: o no?} -> c: listo\nc -.-> a\nsuelto [Solo]');
    expect(d.nodes.map((n) => [n.id, n.text, n.shape])).toEqual([['a', 'Inicio', 'round'], ['b', '¿Sí: o no?', 'decision'], ['c', 'c', 'box'], ['suelto', 'Solo', 'box']]);
    expect(d.edges.map((e) => [e.from, e.to, e.label, e.dashed])).toEqual([[0, 1, 'listo', false], [1, 2, 'listo', false], [2, 0, '', true]]);
    expect(parseDiagram('a -> ')).toMatchObject({ code: 'SYNTAX' });
    expect(parseDiagram('')).toMatchObject({ code: 'EMPTY' });
    expect(parseDiagram(Array.from({ length: 200 }, (_, i) => `n${i}`).join('\n'))).toMatchObject({ code: 'LIMIT' });
  });
  it.each(['TB', 'LR'] as const)('places boxes without overlap and inside the canvas (%s)', (dir) => {
    for (const source of ['a -> b -> c -> a\na -> c\nb -> b', Array.from({ length: 60 }, (_, i) => `n${i} -> n${(i * 7 + 3) % 60}\nn${i} -> n${(i * 11 + 5) % 60}`).join('\n'), Array.from({ length: 12 }, (_, i) => `raiz -> hoja${i} [Texto largo de la hoja número ${i}]`).join('\n')]) {
      const l = layoutDiagram(parse(source), dir);
      const boxes = l.boxes.filter((b) => b.node >= 0);
      for (const [i, a] of boxes.entries()) {
        expect(a.x - a.w / 2 >= 0 && a.y - a.h / 2 >= 0 && a.x + a.w / 2 <= l.width && a.y + a.h / 2 <= l.height).toBe(true);
        for (const b of boxes.slice(i + 1)) expect(Math.abs(a.x - b.x) + 0.01 >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) + 0.01 >= (a.h + b.h) / 2, `${a.node}/${b.node}`).toBe(true);
      }
      expect(l.paths.flatMap((p) => p.points.flat()).every((n) => Number.isFinite(n) && n >= 0)).toBe(true);
    }
  });
  it.each(['TB', 'LR'] as const)('separates connections between the same two elements (%s)', (dir) => {
    const l = layoutDiagram(parse('a {Texto} -> b: no\nb -> a: reintentar\na -> b: otra'), dir);
    for (const [i, p] of l.paths.entries()) for (const q of l.paths.slice(i + 1)) {
      const [ps, qs] = [p, q].map((x) => [...x.points].sort((m, n) => m[0] + m[1] - n[0] - n[1])) as [typeof p.points, typeof q.points];
      expect(Math.hypot(ps[0]![0] - qs[0]![0], ps[0]![1] - qs[0]![1])).toBeGreaterThan(6);
      expect(p.label).not.toEqual(q.label);
    }
  });
  it('escapes text in SVG and Mermaid', () => {
    const d = parse('a [<script>x()</script>"&] -> b: "] click a "https://x.test"');
    const { svg } = toSvg(d, 'TB', '</title><script>');
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    expect(doc.querySelector('parsererror')).toBeNull();
    expect(doc.querySelector('script')).toBeNull();
    expect(doc.documentElement.textContent).toContain('<script>');
    expect(toMermaid(d, 'LR')).toBe('flowchart LR\n  n0["#60;script#62;x#40;#41;#60;/script#62;#34;#38;"]\n  n1["b"]\n  n0 -->|"#34;#93; click a #34;https://x.test#34;"| n1');
  });
  it('is deterministic', () => {
    const d = parse('a -> b\na -> c\nb -> d\nc -> d');
    expect(toSvg(d, 'TB', 't')).toEqual(toSvg(d, 'TB', 't'));
  });
});
