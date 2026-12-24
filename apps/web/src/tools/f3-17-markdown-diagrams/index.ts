import { defineSchemaTool, mapResult } from '@/core/schema/schemaTool';
import type { Direction } from './diagram';

const bytes = (s: string) => new TextEncoder().encode(s);

export const f317aTool = defineSchemaTool({
  id: 'F3-17A', slug: 'editor-markdown', category: 'text-code', phase: 3,
  title: ['Editor Markdown', 'Markdown editor'],
  description: ['Escribe Markdown, mira la vista previa y descárgalo como página HTML.', 'Write Markdown, see the preview and download it as an HTML page.'],
  keywords: ['markdown', 'md', 'html', 'readme', 'documentacion', 'vista previa'],
  icon: 'NotebookPen', required: ['text'], fileName: 'documento.html', mimeType: 'text/html',
  fields: [
    { key: 'title', kind: 'text', label: ['Título de la página', 'Page title'] },
    { key: 'text', kind: 'textarea', label: ['Markdown', 'Markdown'], rows: 16, upload: '.md,.markdown,.txt' },
  ],
  sample: () => ({ title: 'Guía de instalación', text: '# Guía de instalación\n\nSigue estos pasos **en orden**:\n\n1. Descarga el paquete\n2. Verifica el *hash*\n3. Ejecuta el instalador\n\n| Requisito | Mínimo |\n| --- | --- |\n| Memoria | 8 GB |\n| Disco | 20 GB |\n\n> Haz un respaldo antes de empezar.\n\n- [x] Requisitos revisados\n- [ ] Respaldo hecho' }),
  run: async (v, { tr, locale }) => {
    const { renderMarkdown } = await import('./markdown');
    return mapResult(renderMarkdown(v.str('text'), v.str('title'), locale, tr), (r) => ({
      html: r.page,
      text: r.html,
      files: [{ name: 'documento.html', bytes: bytes(r.page), mime: 'text/html' }, { name: 'documento.md', bytes: bytes(v.str('text')), mime: 'text/markdown' }],
    }));
  },
});

export const f317bTool = defineSchemaTool({
  id: 'F3-17B', slug: 'generador-diagramas', category: 'text-code', phase: 3,
  title: ['Generador de diagramas', 'Diagram generator'],
  description: ['Convierte líneas como "A -> B" en un diagrama de flujo. Exporta SVG, PNG y código Mermaid.', 'Turns lines like "A -> B" into a flowchart. Exports SVG, PNG and Mermaid code.'],
  keywords: ['diagrama', 'flujo', 'mermaid', 'flowchart', 'arquitectura', 'svg', 'grafo'],
  icon: 'Network', required: ['text'], fileName: 'diagrama.mmd',
  fields: [
    { key: 'title', kind: 'text', label: ['Título', 'Title'] },
    { key: 'direction', kind: 'select', label: ['Dirección', 'Direction'], options: [['TB', ['De arriba abajo', 'Top to bottom']], ['LR', ['De izquierda a derecha', 'Left to right']]] },
    { key: 'text', kind: 'textarea', label: ['Conexiones', 'Connections'], rows: 12, upload: '.txt', help: ['Una por línea: "A -> B: etiqueta". Línea punteada: "A -.-> B". Formas: A [caja], A (redondeada), A {decisión}.', 'One per line: "A -> B: label". Dashed line: "A -.-> B". Shapes: A [box], A (rounded), A {decision}.'] },
  ],
  sample: () => ({ title: 'Pedido en línea', text: 'inicio (Recibir pedido) -> pago {¿Pago aprobado?}\npago -> almacen [Preparar envío]: sí\npago -> aviso [Avisar al cliente]: no\naviso -> pago: reintentar\nalmacen -> fin (Entregado)' }),
  run: async (v, { tr }) => {
    const { parseDiagram, toMermaid, toSvg } = await import('./diagram');
    const parsed = parseDiagram(v.str('text'), tr);
    if (!parsed.ok) return parsed;
    const direction = v.str('direction') as Direction;
    const { svg, width, height } = toSvg(parsed.data, direction, v.str('title').trim() || tr('Diagrama', 'Diagram'));
    // Outside a real browser there is no image decoder
    const png = typeof createImageBitmap === 'function' ? await (await import('@/core/files/canvas')).svgToPng(svg, width, height) : 'unsupported';
    return {
      ok: true,
      data: {
        stats: [[tr('Elementos', 'Elements'), String(parsed.data.nodes.length)] as const, [tr('Conexiones', 'Connections'), String(parsed.data.edges.length)] as const],
        html: `<!DOCTYPE html><html><body style="margin:0;background:white">${svg}</body></html>`,
        text: toMermaid(parsed.data, direction),
        files: [{ name: 'diagrama.svg', bytes: bytes(svg), mime: 'image/svg+xml' }, ...(png === 'unsupported' ? [] : [{ name: 'diagrama.png', bytes: png, mime: 'image/png' }])],
      },
      warnings: png === 'unsupported' ? [tr('Este navegador no pudo crear el PNG. El SVG sí está disponible.', 'This browser could not create the PNG. The SVG is available.')] : [],
    };
  },
});
