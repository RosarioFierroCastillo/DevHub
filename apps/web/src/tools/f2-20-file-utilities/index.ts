import { fail, ok } from '@/core/contracts';
import { defineSchemaTool, fileFrom, mapResult } from '@/core/schema/schemaTool';
import type { RenameOptions } from './engine';

export const f220aTool = defineSchemaTool({
  id: 'F2-20A', slug: 'renombrador-masivo', category: 'ops-diagnostics', phase: 2,
  title: ['Renombrador masivo', 'Bulk file renamer'],
  description: ['Renombra muchos archivos con vista previa y descarga copias en un ZIP. Los originales no cambian.', 'Renames many files with a preview and downloads copies in a ZIP. Originals are unchanged.'],
  keywords: ['renombrar', 'rename', 'archivos', 'masivo', 'zip'],
  icon: 'FilePen', required: ['files'], fileName: 'nombres.tsv',
  fields: [
    { key: 'template', kind: 'text', label: ['Plantilla', 'Template'], default: '{nombre}', help: ['{nombre} es el nombre original, {n} el consecutivo y {n:3} lo rellena a 3 dígitos. La extensión se conserva.', '{nombre} is the original name, {n} the counter and {n:3} pads it to 3 digits. The extension is kept.'] },
    { key: 'start', kind: 'number', label: ['Número inicial', 'Start number'], default: '1' },
    { key: 'case', kind: 'select', label: ['Mayúsculas', 'Letter case'], options: [['keep', ['Sin cambio', 'Unchanged']], ['lower', ['minúsculas', 'lowercase']], ['upper', ['MAYÚSCULAS', 'UPPERCASE']]] },
    { key: 'find', kind: 'text', label: ['Buscar en el nombre', 'Find in name'] },
    { key: 'replace', kind: 'text', label: ['Reemplazar por', 'Replace with'] },
    { key: 'files', kind: 'files', multiple: true, label: ['Archivos', 'Files'] },
  ],
  sample: () => ({ template: 'reporte-{n:3}-{nombre}', find: ' ', replace: '_', case: 'lower', files: [fileFrom('Ventas Enero.txt', 'a'), fileFrom('Ventas Febrero.txt', 'b')] }),
  run: async (v, { tr }) => {
    const { renameFiles } = await import('./engine');
    return mapResult(renameFiles(v.files('files'), { template: v.str('template'), find: v.str('find'), replace: v.str('replace'), start: v.num('start'), letterCase: v.str('case') as RenameOptions['letterCase'] }, tr), (r) => ({
      tables: [{ headers: [tr('Antes', 'Before'), tr('Después', 'After'), tr('Problema', 'Problem')], rows: r.rows.map((x) => [x.before, x.after, x.problem ?? '—']) }],
      files: r.zip ? [r.zip] : [],
    }));
  },
});

export const f220bTool = defineSchemaTool({
  id: 'F2-20B', slug: 'comparar-archivos', category: 'ops-diagnostics', phase: 2,
  title: ['Comparador de archivos', 'File comparator'],
  description: ['Comprueba si dos archivos son idénticos, byte por byte y con SHA-256.', 'Checks whether two files are identical, byte by byte and with SHA-256.'],
  keywords: ['comparar', 'archivos', 'bytes', 'iguales', 'diff', 'binario'],
  icon: 'FileDiff', required: ['a', 'b'], fileName: 'comparacion.txt',
  fields: [{ key: 'a', kind: 'files', label: ['Archivo A', 'File A'] }, { key: 'b', kind: 'files', label: ['Archivo B', 'File B'] }],
  sample: () => ({ a: [fileFrom('v1.txt', 'versión 1.0')], b: [fileFrom('v2.txt', 'versión 1.2')] }),
  run: async (v, { tr }) => {
    const { compareFiles } = await import('./engine');
    return mapResult(await compareFiles(v.files('a')[0], v.files('b')[0], tr), (r) => ({
      stats: [
        [tr('Resultado', 'Result'), r.equal ? tr('Idénticos', 'Identical') : tr('Diferentes', 'Different')] as const,
        [tr('Bytes distintos', 'Different bytes'), String(r.differentBytes)] as const,
        [tr('Tamaños', 'Sizes'), `${r.sizes[0]} / ${r.sizes[1]}`] as const,
        ['SHA-256 A', r.hashes[0]] as const, ['SHA-256 B', r.hashes[1]] as const,
      ],
      tables: r.equal ? [] : [{ title: tr('Primeras diferencias', 'First differences'), headers: [tr('Posición', 'Offset'), 'A', 'B'], rows: r.firstDifferences.map((d) => [String(d.offset), d.a, d.b]) }],
    }));
  },
});

export const f220cTool = defineSchemaTool({
  id: 'F2-20C', slug: 'metadatos-archivos', category: 'ops-diagnostics', phase: 2,
  title: ['Visor de metadatos', 'Metadata viewer'],
  description: ['Muestra datos ocultos de imágenes, PDF y documentos de Office sin ejecutar su contenido.', 'Shows hidden data in images, PDFs and Office documents without running their content.'],
  keywords: ['metadatos', 'exif', 'metadata', 'autor', 'gps', 'propiedades'],
  icon: 'Info', required: ['files'], fileName: 'metadatos.txt',
  fields: [{ key: 'files', kind: 'files', multiple: true, label: ['Archivos', 'Files'] }],
  sample: async () => {
    const { encodePng } = await import('@/core/files/binary');
    return { files: [fileFrom('foto.png', encodePng(8, 8, () => [30, 90, 200, 255], ['Author', 'Autor de ejemplo']), 'image/png')] };
  },
  run: async (v, { tr }) => {
    const { readMetadata } = await import('./engine');
    const files = v.files('files');
    if (files.length > 100) return fail('COUNT', tr('Máximo 100 archivos.', 'At most 100 files.'));
    const tables = [];
    for (const f of files) tables.push({ title: f.name, headers: [tr('Dato', 'Field'), tr('Valor', 'Value')], rows: await readMetadata(f, tr) });
    return ok({ tables });
  },
});
