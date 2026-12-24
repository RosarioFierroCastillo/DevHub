import { defineSchemaTool, mapResult, type FieldDef, type SchemaToolDefinition } from '@/core/schema/schemaTool';
import type { SortMode } from './engine';

const input: FieldDef = { key: 'text', kind: 'textarea', label: ['Texto', 'Text'], upload: '.txt,.csv,.log,.md' };
const common = { category: 'text-code', phase: 2, required: ['text'] } satisfies Partial<SchemaToolDefinition>;
const toText = (text: string) => ({ text });

export const f205aTool = defineSchemaTool({
  ...common,
  id: 'F2-05A',
  slug: 'ordenar-lineas',
  title: ['Ordenar líneas', 'Sort lines'],
  description: ['Ordena líneas de forma alfabética, numérica, natural o por longitud.', 'Sorts lines alphabetically, numerically, naturally or by length.'],
  keywords: ['ordenar', 'sort', 'alfabetico', 'lineas', 'numerico'],
  icon: 'ArrowDownAZ',
  fields: [
    { key: 'mode', kind: 'select', label: ['Orden', 'Order'], options: [['text', ['Alfabético', 'Alphabetical']], ['natural', ['Natural (item2 antes de item10)', 'Natural (item2 before item10)']], ['numeric', ['Numérico', 'Numeric']], ['length', ['Por longitud', 'By length']]] },
    { key: 'desc', kind: 'checkbox', label: ['Descendente', 'Descending'] },
    { key: 'case', kind: 'checkbox', label: ['Distinguir mayúsculas', 'Case sensitive'] },
    input,
  ],
  sample: () => ({ mode: 'natural', text: 'servidor10\nservidor2\nÁrea\narchivo\nservidor1' }),
  run: async (v, { tr, locale }) => {
    const { sortLines } = await import('./engine');
    return mapResult(sortLines(v.str('text'), { mode: v.str('mode') as SortMode, descending: v.bool('desc'), caseSensitive: v.bool('case'), locale }, tr), toText);
  },
});

export const f205bTool = defineSchemaTool({
  ...common,
  id: 'F2-05B',
  slug: 'concatenar-lineas',
  title: ['Concatenar líneas', 'Join lines'],
  description: ['Une varias líneas en una sola con separador, prefijo y sufijo.', 'Joins several lines into one with delimiter, prefix and suffix.'],
  keywords: ['concatenar', 'unir', 'join', 'separador', 'prefijo', 'sufijo'],
  icon: 'Merge',
  fields: [
    { key: 'delimiter', kind: 'text', label: ['Separador', 'Delimiter'], default: ', ', help: ['Admite \\n y \\t.', 'Supports \\n and \\t.'] },
    { key: 'prefix', kind: 'text', label: ['Prefijo de cada línea', 'Prefix for each line'] },
    { key: 'suffix', kind: 'text', label: ['Sufijo de cada línea', 'Suffix for each line'] },
    { key: 'skip', kind: 'checkbox', label: ['Omitir líneas vacías', 'Skip empty lines'], default: true },
    input,
  ],
  sample: () => ({ text: 'rojo\nverde\nazul', prefix: "'", suffix: "'" }),
  run: async (v, { tr }) => {
    const { joinLines } = await import('./engine');
    return mapResult(joinLines(v.str('text'), { delimiter: v.str('delimiter'), prefix: v.str('prefix'), suffix: v.str('suffix'), skipEmpty: v.bool('skip') }, tr), toText);
  },
});

export const f205cTool = defineSchemaTool({
  ...common,
  id: 'F2-05C',
  slug: 'separar-texto',
  title: ['Separar texto', 'Split text'],
  description: ['Divide un texto en líneas usando el separador que indiques.', 'Splits text into lines using the delimiter you choose.'],
  keywords: ['separar', 'dividir', 'split', 'delimitador'],
  icon: 'Split',
  fields: [
    { key: 'delimiter', kind: 'text', label: ['Separador', 'Delimiter'], default: ',', help: ['Admite \\n y \\t.', 'Supports \\n and \\t.'] },
    { key: 'trim', kind: 'checkbox', label: ['Quitar espacios en los extremos', 'Trim each part'], default: true },
    { key: 'skip', kind: 'checkbox', label: ['Omitir partes vacías', 'Skip empty parts'] },
    input,
  ],
  sample: () => ({ text: 'A-100, A-101, A-102,, A-103' }),
  run: async (v, { tr }) => {
    const { splitText } = await import('./engine');
    return mapResult(splitText(v.str('text'), { delimiter: v.str('delimiter'), trim: v.bool('trim'), skipEmpty: v.bool('skip') }, tr), toText);
  },
});

export const f205dTool = defineSchemaTool({
  ...common,
  id: 'F2-05D',
  slug: 'limpiar-texto',
  title: ['Limpiar texto', 'Clean text'],
  description: ['Quita espacios sobrantes, líneas vacías, caracteres invisibles o acentos. Solo aplica lo que selecciones.', 'Removes extra spaces, blank lines, invisible characters or accents. Only what you select is applied.'],
  keywords: ['limpiar', 'trim', 'espacios', 'acentos', 'invisibles', 'clean'],
  icon: 'Eraser',
  fields: [
    { key: 'trim', kind: 'checkbox', label: ['Quitar espacios en los extremos', 'Trim line ends'], default: true },
    { key: 'collapse', kind: 'checkbox', label: ['Unir espacios repetidos', 'Collapse repeated spaces'], default: true },
    { key: 'empty', kind: 'checkbox', label: ['Quitar líneas vacías', 'Remove blank lines'] },
    { key: 'invisible', kind: 'checkbox', label: ['Quitar caracteres invisibles', 'Remove invisible characters'], default: true },
    { key: 'accents', kind: 'checkbox', label: ['Quitar acentos (conserva ñ)', 'Remove accents (keeps ñ)'] },
    input,
  ],
  sample: () => ({ text: '  Reporte\u00a0 de   operación \n\n\u200bAño   2026  ' }),
  run: async (v, { tr }) => {
    const { cleanText } = await import('./engine');
    return mapResult(cleanText(v.str('text'), { trimLines: v.bool('trim'), collapseSpaces: v.bool('collapse'), removeEmptyLines: v.bool('empty'), removeInvisible: v.bool('invisible'), removeAccents: v.bool('accents') }, tr), toText);
  },
});
