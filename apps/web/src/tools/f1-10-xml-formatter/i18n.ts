import type { SupportedLocale } from '@/core/contracts';

export const f110Messages: Record<SupportedLocale, Record<string, string>> = {
  'es-MX': {
    'f110.title': 'XML Formatter',
    'f110.description':
      'Valida sintaxis XML 1.0 y formatea o compacta sin resolver DTD ni entidades externas (anti-XXE), preservando contenido mixto.',
    'f110.mode': 'Modo de salida',
    'f110.modePretty': 'Indentado legible',
    'f110.modeMinify': 'Compacto (minificado)',
    'f110.indent': 'Indentación',
    'f110.selfClose': 'Autocerrar etiquetas vacías (<tag/>)',
    'f110.inputLabel': 'XML de entrada',
    'f110.outputLabel': 'XML validado y formateado',
    'f110.stats': 'Raíz: <{root}> · Elementos: {elements} · Atributos: {attrs} · Profundidad: {depth}',
  },
  en: {
    'f110.title': 'XML Formatter',
    'f110.description':
      'Validates XML 1.0 syntax and formats or compacts without resolving DTDs or external entities (anti-XXE), preserving mixed content.',
    'f110.mode': 'Output mode',
    'f110.modePretty': 'Indented (pretty)',
    'f110.modeMinify': 'Compact (minified)',
    'f110.indent': 'Indentation',
    'f110.selfClose': 'Self-close empty elements (<tag/>)',
    'f110.inputLabel': 'Input XML',
    'f110.outputLabel': 'Validated & formatted XML',
    'f110.stats': 'Root: <{root}> · Elements: {elements} · Attributes: {attrs} · Max depth: {depth}',
  },
};
