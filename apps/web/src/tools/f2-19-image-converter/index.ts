import { formatBytes } from '@/core/limits';
import { defineSchemaTool, fileFrom, mapResult } from '@/core/schema/schemaTool';
import type { ImageFormat } from './engine';

export const f219Tool = defineSchemaTool({
  id: 'F2-19', slug: 'conversor-imagenes', category: 'ops-diagnostics', phase: 2, mode: 'manual', browserOnly: true,
  title: ['Conversor y compresor de imágenes', 'Image converter and compressor'],
  description: ['Convierte y reduce imágenes PNG, JPG y WebP con vista previa, sin subirlas.', 'Converts and shrinks PNG, JPG and WebP images with preview, without uploading them.'],
  keywords: ['imagen', 'comprimir', 'png', 'jpg', 'webp', 'redimensionar', 'resize'],
  icon: 'Image',
  fields: [
    { key: 'format', kind: 'select', label: ['Formato', 'Format'], options: [['jpeg', ['JPG', 'JPG']], ['webp', ['WebP', 'WebP']], ['png', ['PNG', 'PNG']]] },
    { key: 'quality', kind: 'number', label: ['Calidad (1 a 100)', 'Quality (1 to 100)'], default: '80', showIf: (v) => v.str('format') !== 'png' },
    { key: 'maxw', kind: 'number', label: ['Ancho máximo (opcional)', 'Maximum width (optional)'] },
    { key: 'maxh', kind: 'number', label: ['Alto máximo (opcional)', 'Maximum height (optional)'] },
    { key: 'files', kind: 'files', multiple: true, accept: 'image/png,image/jpeg,image/webp,image/gif', label: ['Imágenes', 'Images'] },
  ],
  sample: async () => {
    const { samplePng } = await import('@/core/files/binary');
    return { maxw: '200', files: [fileFrom('muestra.png', samplePng(320, 200), 'image/png')] };
  },
  run: async (v, { tr, signal }) => {
    const { convertImages } = await import('./engine');
    return mapResult(await convertImages(v.files('files'), { format: v.str('format') as ImageFormat, quality: v.num('quality'), maxWidth: v.num('maxw'), maxHeight: v.num('maxh') }, signal, tr), (list) => ({
      files: list.map((x) => x.file),
      tables: [{ headers: [tr('Archivo', 'File'), tr('Dimensiones', 'Dimensions'), tr('Antes', 'Before'), tr('Después', 'After')], rows: list.map((x) => [x.file.name, `${x.width} × ${x.height}`, formatBytes(x.before), formatBytes(x.file.bytes.length)]) }],
    }));
  },
});
