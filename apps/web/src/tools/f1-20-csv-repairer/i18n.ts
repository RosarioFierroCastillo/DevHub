import type { SupportedLocale } from '@/core/contracts';

export const f120Messages: Record<SupportedLocale, Record<string, string>> = {
  'es-MX': {
    'f120.title': 'Reparador de CSV',
    'f120.description':
      'Detecta delimitador y codificación (UTF-8 / Windows-1252), conserva comillas y saltos multilínea, diagnostica filas ambiguas y exporta CSV limpio.',
    'f120.inDelim': 'Delimitador de entrada',
    'f120.outDelim': 'Delimitador de salida',
    'f120.extraPolicy': 'Filas con columnas de más',
    'f120.extraPadHeader': 'Conservar y extender encabezados',
    'f120.extraMergeLast': 'Unir excedente en última columna',
    'f120.extraReject': 'Rechazar con error',
    'f120.padShort': 'Rellenar filas cortas',
    'f120.bom': 'Incluir BOM UTF-8 (compatible con Excel)',
    'f120.safeFormula': 'Modo seguro contra Formula Injection',
    'f120.uploadCsv': 'Cargar archivo CSV',
    'f120.inputLabel': 'CSV de entrada',
    'f120.previewTitle': 'Vista previa reparada ({rows} filas · {cols} columnas · {enc})',
    'f120.ambiguousTitle': 'Diagnóstico de filas ambiguas ({count})',
  },
  en: {
    'f120.title': 'CSV Repairer',
    'f120.description':
      'Detects delimiter and encoding (UTF-8 / Windows-1252), preserves multiline quoted cells and empty columns, flags ambiguous rows, and exports valid CSV.',
    'f120.inDelim': 'Input delimiter',
    'f120.outDelim': 'Output delimiter',
    'f120.extraPolicy': 'Rows with extra columns',
    'f120.extraPadHeader': 'Keep & extend headers',
    'f120.extraMergeLast': 'Merge overflow into last column',
    'f120.extraReject': 'Reject with error',
    'f120.padShort': 'Pad short rows',
    'f120.bom': 'Include UTF-8 BOM (Excel friendly)',
    'f120.safeFormula': 'Safe mode (mitigate Formula Injection)',
    'f120.uploadCsv': 'Load CSV file',
    'f120.inputLabel': 'Input CSV',
    'f120.previewTitle': 'Repaired preview ({rows} rows · {cols} cols · {enc})',
    'f120.ambiguousTitle': 'Ambiguous row diagnostics ({count})',
  },
};
