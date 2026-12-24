import { formatBytes } from '@/core/limits';
import { defineSchemaTool, fileFrom, mapResult } from '@/core/schema/schemaTool';
import type { PdfProfile } from './engine';

export const f306Tool = defineSchemaTool({
  id: 'F3-06', slug: 'compresor-pdf', category: 'ops-diagnostics', phase: 3, mode: 'manual',
  title: ['Compresor de PDF', 'PDF compressor'],
  description: ['Reduce el tamaño de un PDF en tu navegador y compara el antes y el después.', 'Reduces PDF size in your browser and compares before and after.'],
  keywords: ['pdf', 'comprimir', 'reducir', 'tamaño', 'compress'],
  icon: 'FileDown',
  fields: [
    { key: 'profile', kind: 'select', label: ['Perfil', 'Profile'], options: [['medium', ['Equilibrado', 'Balanced']], ['high', ['Más calidad', 'Higher quality']], ['low', ['Más compresión', 'Smaller size']], ['lossless', ['Sin perder calidad', 'Lossless']]], help: ['Los tres primeros reducen las fotos JPG. El último solo compacta la estructura.', 'The first three shrink JPG photos. The last one only compacts the structure.'] },
    { key: 'file', kind: 'files', accept: '.pdf,application/pdf', label: ['Archivo PDF', 'PDF file'] },
  ],
  sample: async () => {
    const { PDFDocument, StandardFonts } = await import('pdf-lib');
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    for (let i = 1; i <= 8; i++) doc.addPage([400, 300]).drawText(`Ejemplo ${i}`, { x: 40, y: 150, size: 18, font });
    return { profile: 'lossless', file: [fileFrom('ejemplo.pdf', await doc.save({ useObjectStreams: false }), 'application/pdf')] };
  },
  run: async (v, { tr, signal }) => {
    const { compressPdf } = await import('./engine');
    return mapResult(await compressPdf(v.files('file')[0], v.str('profile') as PdfProfile, signal, tr), (r) => ({
      stats: [
        [tr('Antes', 'Before'), formatBytes(r.before)] as const,
        [tr('Después', 'After'), formatBytes(r.after)] as const,
        [tr('Reducción', 'Reduction'), r.file ? `${((1 - r.after / r.before) * 100).toFixed(1)}%` : '0%'] as const,
        [tr('Imágenes reducidas', 'Images reduced'), String(r.images)] as const,
      ],
      files: r.file ? [r.file] : [],
    }));
  },
});
