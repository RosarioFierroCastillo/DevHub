import type { SupportedLocale } from '@/core/contracts';

export const f119Messages: Record<SupportedLocale, Record<string, string>> = {
  'es-MX': {
    'f119.title': 'Analizador de logs',
    'f119.description':
      'Clasifica determinísticamente logs ISO, JSONL, Syslog y HTTP por nivel, origen y patrones repetidos, conservando líneas no reconocidas sin inventar causas.',
    'f119.filterSource': 'Filtrar origen/servicio',
    'f119.filterMessage': 'Buscar en mensaje',
    'f119.exportFormat': 'Formato de exportación',
    'f119.inputLabel': 'Texto de log (pegar o cargar .log / .txt)',
    'f119.uploadLog': 'Cargar .log / .txt',
    'f119.groupedTitle': 'Patrones agrupados por frecuencia',
    'f119.linesTitle': 'Líneas filtradas ({shown} de {total})',
  },
  en: {
    'f119.title': 'Log Analyzer',
    'f119.description':
      'Deterministically classifies ISO, JSONL, Syslog, and HTTP access logs by severity, source, and recurring patterns while preserving unrecognized lines.',
    'f119.filterSource': 'Filter source/component',
    'f119.filterMessage': 'Search message text',
    'f119.exportFormat': 'Export format',
    'f119.inputLabel': 'Log input (paste or load .log / .txt)',
    'f119.uploadLog': 'Load .log / .txt',
    'f119.groupedTitle': 'Recurring patterns by count',
    'f119.linesTitle': 'Filtered lines ({shown} of {total})',
  },
};
