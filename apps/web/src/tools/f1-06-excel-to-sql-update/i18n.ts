import type { SupportedLocale } from '@/core/contracts';

export const f106Messages: Record<SupportedLocale, Record<string, string>> = {
  'es-MX': {
    'f106.title': 'Excel/CSV a UPDATE SQL',
    'f106.description':
      'Genera sentencias UPDATE SQL seguras exigiendo clave única simple o compuesta (nunca emite UPDATE sin WHERE).',
    'f106.tableName': 'Tabla destino',
    'f106.dialect': 'Dialecto SQL',
    'f106.emptyPolicy': 'Celdas vacías en SET',
    'f106.emptyAsNull': 'Convertir a NULL',
    'f106.emptyAsString': "Cadena vacía '' (texto)",
    'f106.wrapTx': 'Envolver en transacción BEGIN / COMMIT',
    'f106.inputLabel': 'Datos tabulares (TSV desde Excel, CSV, JSON o archivo .xlsx)',
    'f106.colMapping': 'Rol y tipo por columna',
    'f106.roleKey': 'Clave WHERE (única)',
    'f106.roleSet': 'Modificar (SET)',
    'f106.roleIgnore': 'Omitir',
    'f106.outputLabel': 'Script UPDATE SQL generado',
  },
  en: {
    'f106.title': 'Excel/CSV to SQL UPDATE',
    'f106.description':
      'Generates safe SQL UPDATE scripts enforcing a non-empty unique simple or composite key (never emits UPDATE without WHERE).',
    'f106.tableName': 'Target table',
    'f106.dialect': 'SQL Dialect',
    'f106.emptyPolicy': 'Empty cells in SET',
    'f106.emptyAsNull': 'Convert to NULL',
    'f106.emptyAsString': "Empty string '' (text)",
    'f106.wrapTx': 'Wrap in BEGIN / COMMIT transaction',
    'f106.inputLabel': 'Tabular input (Excel TSV, CSV, JSON, or .xlsx file)',
    'f106.colMapping': 'Column roles & types',
    'f106.roleKey': 'WHERE Key (unique)',
    'f106.roleSet': 'Modify (SET)',
    'f106.roleIgnore': 'Ignore',
    'f106.outputLabel': 'Generated SQL UPDATE script',
  },
};
