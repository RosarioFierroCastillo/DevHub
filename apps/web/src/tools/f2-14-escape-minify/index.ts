import { formatBytes } from '@/core/limits';
import { defineSchemaTool, mapResult } from '@/core/schema/schemaTool';
import type { EscapeTarget, MinifyLanguage } from './engine';

export const f214aTool = defineSchemaTool({
  id: 'F2-14A', slug: 'escapador-cadenas', category: 'text-code', phase: 2,
  title: ['Escapador de cadenas', 'String escaper'],
  description: ['Escapa o restaura texto para SQL, JSON, HTML, C# y URL.', 'Escapes or restores text for SQL, JSON, HTML, C# and URL.'],
  keywords: ['escape', 'unescape', 'comillas', 'html', 'sql', 'url encode', 'csharp'],
  icon: 'Quote', required: ['text'],
  fields: [
    { key: 'action', kind: 'select', label: ['Acción', 'Action'], options: [['escape', ['Escapar', 'Escape']], ['unescape', ['Restaurar', 'Unescape']]] },
    { key: 'target', kind: 'select', label: ['Formato', 'Format'], options: [['json', ['JSON', 'JSON']], ['sql', ['SQL', 'SQL']], ['html', ['HTML', 'HTML']], ['csharp', ['C#', 'C#']], ['url', ['URL', 'URL']]] },
    { key: 'text', kind: 'textarea', label: ['Texto', 'Text'], upload: '.txt' },
  ],
  sample: () => ({ target: 'json', text: 'Ruta "C:\\datos"\nTotal: 50% & más' }),
  run: async (v, { tr }) => {
    const { escapeString, unescapeString } = await import('./engine');
    const fn = v.str('action') === 'escape' ? escapeString : unescapeString;
    return mapResult(fn(v.str('text'), v.str('target') as EscapeTarget, tr), (text) => ({ text }));
  },
});

export const f214bTool = defineSchemaTool({
  id: 'F2-14B', slug: 'minificador', category: 'text-code', phase: 2,
  title: ['Minificador de código', 'Code minifier'],
  description: ['Reduce HTML, CSS, JavaScript o JSON con analizadores reales e informa los errores de sintaxis.', 'Minifies HTML, CSS, JavaScript or JSON using real parsers and reports syntax errors.'],
  keywords: ['minify', 'minificar', 'html', 'css', 'javascript', 'json', 'comprimir'],
  icon: 'Minimize2', mode: 'manual', fileName: 'codigo.min.txt',
  fields: [
    { key: 'lang', kind: 'select', label: ['Lenguaje', 'Language'], options: [['js', ['JavaScript', 'JavaScript']], ['css', ['CSS', 'CSS']], ['html', ['HTML', 'HTML']], ['json', ['JSON', 'JSON']]] },
    { key: 'text', kind: 'textarea', label: ['Código', 'Code'], upload: '.js,.mjs,.css,.html,.htm,.json,.txt' },
  ],
  sample: () => ({ lang: 'js', text: '// Suma con impuesto\nfunction total(precio, tasa) {\n  const impuesto = precio * tasa;\n  return precio + impuesto;\n}' }),
  run: async (v, { tr }) => {
    const { minifySource } = await import('./engine');
    return mapResult(await minifySource(v.str('text'), v.str('lang') as MinifyLanguage, tr), (r) => ({
      stats: [[tr('Antes', 'Before'), formatBytes(r.before)], [tr('Después', 'After'), formatBytes(r.after)], [tr('Reducción', 'Reduction'), `${((1 - r.after / r.before) * 100).toFixed(1)}%`]],
      text: r.code,
    }));
  },
});
