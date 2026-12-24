import { defineSchemaTool, mapResult } from '@/core/schema/schemaTool';

export const f207aTool = defineSchemaTool({
  id: 'F2-07A', slug: 'conversor-nomenclaturas', category: 'text-code', phase: 2,
  title: ['Conversor de nomenclaturas', 'Naming style converter'],
  description: ['Convierte nombres entre camelCase, PascalCase, snake_case, kebab-case y CONSTANT_CASE.', 'Converts names between camelCase, PascalCase, snake_case, kebab-case and CONSTANT_CASE.'],
  keywords: ['camelcase', 'pascalcase', 'snake_case', 'kebab-case', 'nombres', 'variables'],
  icon: 'CaseSensitive', required: ['text'], fileName: 'nombres.tsv',
  fields: [
    { key: 'ascii', kind: 'checkbox', label: ['Quitar acentos y ñ', 'Strip accents and ñ'] },
    { key: 'text', kind: 'textarea', label: ['Nombres, uno por línea', 'Names, one per line'] },
  ],
  sample: () => ({ text: 'fecha de creación\nHTTPServerName\ntotal_por_cliente' }),
  run: async (v, { tr }) => {
    const { convertNames } = await import('./engine');
    return mapResult(convertNames(v.str('text'), v.bool('ascii'), tr), (rows) => ({
      tables: [{ headers: [tr('Original', 'Original'), 'camelCase', 'PascalCase', 'snake_case', 'kebab-case', 'CONSTANT_CASE'], rows }],
    }));
  },
});

export const f207bTool = defineSchemaTool({
  id: 'F2-07B', slug: 'generador-consecutivos', category: 'lists-tables', phase: 2,
  title: ['Generador de consecutivos', 'Sequence generator'],
  description: ['Genera series numéricas con inicio, fin, paso, ceros a la izquierda, prefijo y sufijo.', 'Generates number series with start, end, step, zero padding, prefix and suffix.'],
  keywords: ['consecutivos', 'secuencia', 'folios', 'serie', 'sequence'],
  icon: 'ListOrdered', required: ['start', 'end', 'step'], fileName: 'consecutivos.txt',
  fields: [
    { key: 'start', kind: 'number', label: ['Inicio', 'Start'], default: '1' },
    { key: 'end', kind: 'number', label: ['Fin', 'End'], default: '10' },
    { key: 'step', kind: 'number', label: ['Paso', 'Step'], default: '1' },
    { key: 'padding', kind: 'number', label: ['Dígitos mínimos', 'Minimum digits'], default: '0' },
    { key: 'prefix', kind: 'text', label: ['Prefijo', 'Prefix'] },
    { key: 'suffix', kind: 'text', label: ['Sufijo', 'Suffix'] },
  ],
  sample: () => ({ start: '1', end: '25', padding: '4', prefix: 'FOLIO-' }),
  run: async (v, { tr }) => {
    const { generateSequence } = await import('./engine');
    return mapResult(generateSequence({ start: v.num('start'), end: v.num('end'), step: v.num('step'), padding: v.num('padding'), prefix: v.str('prefix'), suffix: v.str('suffix') }, tr), (items) => ({
      stats: [[tr('Elementos', 'Items'), String(items.length)] as const],
      text: items.join('\n'),
    }));
  },
});
