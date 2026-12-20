import type { SupportedLocale } from '@/core/contracts';

export const f117Messages: Record<SupportedLocale, Record<string, string>> = {
  'es-MX': {
    'f117.title': 'Comparador de tablas',
    'f117.description':
      'Cruza dos conjuntos CSV, TSV, XLSX o JSON por clave simple o compuesta; detecta altas, bajas, celdas modificadas y conflictos de clave.',
    'f117.tableA': 'Conjunto origen (Tabla A)',
    'f117.tableB': 'Conjunto destino (Tabla B)',
    'f117.trim': 'Ignorar espacios laterales',
    'f117.caseSensitive': 'Distinguir mayúsculas',
    'f117.numericEq': 'Equivalencia numérica (10 == 10.0)',
    'f117.safeCsv': 'Mitigar Formula Injection al exportar CSV',
    'f117.exportFormat': 'Formato de reporte',
    'f117.keySelect': 'Columnas clave de cruce',
    'f117.added': 'Nuevos (solo B)',
    'f117.removed': 'Eliminados (solo A)',
    'f117.modified': 'Modificados',
    'f117.unchanged': 'Iguales',
    'f117.conflicts': 'Conflictos de clave',
  },
  en: {
    'f117.title': 'Table Comparator',
    'f117.description':
      'Compares two CSV, TSV, XLSX, or JSON datasets by simple or composite keys; identifies added, removed, cell-level modified rows, and duplicate key conflicts.',
    'f117.tableA': 'Baseline dataset (Table A)',
    'f117.tableB': 'Target dataset (Table B)',
    'f117.trim': 'Trim edge whitespace',
    'f117.caseSensitive': 'Case-sensitive',
    'f117.numericEq': 'Numeric equivalence (10 == 10.0)',
    'f117.safeCsv': 'Mitigate Formula Injection on CSV export',
    'f117.exportFormat': 'Report format',
    'f117.keySelect': 'Join key columns',
    'f117.added': 'Added (only B)',
    'f117.removed': 'Removed (only A)',
    'f117.modified': 'Modified',
    'f117.unchanged': 'Unchanged',
    'f117.conflicts': 'Key conflicts',
  },
};
