import type { SupportedLocale } from '@/core/contracts';

export const f109Messages: Record<SupportedLocale, Record<string, string>> = {
  'es-MX': {
    'f109.title': 'Formateador SQL',
    'f109.description':
      'Formatea consultas PostgreSQL y SQL Server conservando literales, cadenas dólar y comentarios sin alterar la semántica.',
    'f109.dialect': 'Dialecto SQL',
    'f109.indent': 'Indentación',
    'f109.indent2': '2 espacios',
    'f109.indent4': '4 espacios',
    'f109.indentTab': 'Tabulador',
    'f109.keywordCase': 'Palabras reservadas',
    'f109.caseUpper': 'MAYÚSCULAS',
    'f109.caseLower': 'minúsculas',
    'f109.casePreserve': 'Conservar original',
    'f109.compact': 'Modo compacto en una línea',
    'f109.inputLabel': 'Consulta SQL de entrada',
    'f109.outputLabel': 'SQL formateado',
  },
  en: {
    'f109.title': 'SQL Formatter',
    'f109.description':
      'Formats PostgreSQL and SQL Server queries while preserving string literals, dollar-quoted blocks, and comments verbatim.',
    'f109.dialect': 'SQL Dialect',
    'f109.indent': 'Indentation',
    'f109.indent2': '2 spaces',
    'f109.indent4': '4 spaces',
    'f109.indentTab': 'Tab',
    'f109.keywordCase': 'Keyword casing',
    'f109.caseUpper': 'UPPERCASE',
    'f109.caseLower': 'lowercase',
    'f109.casePreserve': 'Preserve original',
    'f109.compact': 'Compact single-line mode',
    'f109.inputLabel': 'Input SQL query',
    'f109.outputLabel': 'Formatted SQL',
  },
};
