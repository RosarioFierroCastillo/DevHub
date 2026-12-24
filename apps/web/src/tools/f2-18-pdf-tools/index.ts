import { defineSchemaTool, fileFrom, mapResult } from '@/core/schema/schemaTool';
import type { PageSize, SplitMode } from './engine';

const PDF = 'application/pdf';

export const f218aTool = defineSchemaTool({
  id: 'F2-18A', slug: 'unir-pdf', category: 'ops-diagnostics', phase: 2, mode: 'manual',
  title: ['Unir PDF', 'Merge PDF'],
  description: ['Une varios PDF en el orden que elijas, sin subirlos a ningún servidor.', 'Merges several PDFs in the order you choose, without uploading them.'],
  keywords: ['pdf', 'unir', 'merge', 'combinar', 'juntar'],
  icon: 'Files',
  fields: [{ key: 'files', kind: 'files', multiple: true, accept: '.pdf,application/pdf', label: ['Archivos PDF', 'PDF files'], help: ['Usa las flechas para cambiar el orden.', 'Use the arrows to change the order.'] }],
  sample: async () => {
    const { samplePdf } = await import('./engine');
    return { files: [fileFrom('informe.pdf', await samplePdf('Informe', 2), PDF), fileFrom('anexo.pdf', await samplePdf('Anexo', 1), PDF)] };
  },
  run: async (v, { tr, signal }) => {
    const { mergePdfs } = await import('./engine');
    return mapResult(await mergePdfs(v.files('files'), signal, tr), (r) => ({ stats: [[tr('Páginas', 'Pages'), String(r.pages)] as const], files: [r.file] }));
  },
});

export const f218bTool = defineSchemaTool({
  id: 'F2-18B', slug: 'dividir-pdf', category: 'ops-diagnostics', phase: 2, mode: 'manual',
  title: ['Dividir PDF', 'Split PDF'],
  description: ['Extrae, reordena o separa las páginas de un PDF.', 'Extracts, reorders or separates the pages of a PDF.'],
  keywords: ['pdf', 'dividir', 'split', 'extraer paginas', 'separar'],
  icon: 'Scissors',
  fields: [
    { key: 'mode', kind: 'select', label: ['Resultado', 'Result'], options: [['extract', ['Un PDF con las páginas elegidas', 'One PDF with chosen pages']], ['ranges', ['Un PDF por cada rango', 'One PDF per range']], ['each', ['Un PDF por página', 'One PDF per page']]] },
    { key: 'ranges', kind: 'text', label: ['Páginas', 'Pages'], placeholder: '1-3, 5, 8-', showIf: (v) => v.str('mode') !== 'each', help: ['Se respeta el orden que escribas: 3, 1 pone primero la página 3.', 'Your order is kept: 3, 1 puts page 3 first.'] },
    { key: 'file', kind: 'files', accept: '.pdf,application/pdf', label: ['Archivo PDF', 'PDF file'] },
  ],
  sample: async () => {
    const { samplePdf } = await import('./engine');
    return { ranges: '3, 1-2', file: [fileFrom('manual.pdf', await samplePdf('Manual', 4), PDF)] };
  },
  run: async (v, { tr, signal }) => {
    const { splitPdf } = await import('./engine');
    return mapResult(await splitPdf(v.files('file')[0], v.str('mode') as SplitMode, v.str('ranges'), signal, tr), (r) => ({ stats: [[tr('Documentos', 'Documents'), String(r.documents)] as const], files: [r.file] }));
  },
});

export const f218cTool = defineSchemaTool({
  id: 'F2-18C', slug: 'imagen-a-pdf', category: 'ops-diagnostics', phase: 2, mode: 'manual',
  title: ['Imagen a PDF', 'Image to PDF'],
  description: ['Convierte imágenes PNG, JPG o WebP en un PDF, una por página.', 'Converts PNG, JPG or WebP images to a PDF, one per page.'],
  keywords: ['imagen', 'pdf', 'jpg', 'png', 'escaneo', 'foto'],
  icon: 'FileImage',
  fields: [
    { key: 'size', kind: 'select', label: ['Tamaño de página', 'Page size'], options: [['letter', ['Carta', 'Letter']], ['a4', ['A4', 'A4']], ['image', ['Igual a la imagen', 'Same as image']]] },
    { key: 'margin', kind: 'number', label: ['Margen (puntos)', 'Margin (points)'], default: '24' },
    { key: 'files', kind: 'files', multiple: true, accept: 'image/png,image/jpeg,image/webp', label: ['Imágenes', 'Images'] },
  ],
  sample: async () => {
    const { samplePng } = await import('@/core/files/binary');
    return { files: [fileFrom('muestra.png', samplePng(320, 200), 'image/png')] };
  },
  run: async (v, { tr, signal }) => {
    const { imagesToPdf } = await import('./engine');
    return mapResult(await imagesToPdf(v.files('files'), v.str('size') as PageSize, v.num('margin'), signal, tr), (r) => ({ stats: [[tr('Páginas', 'Pages'), String(r.pages)] as const], files: [r.file] }));
  },
});
