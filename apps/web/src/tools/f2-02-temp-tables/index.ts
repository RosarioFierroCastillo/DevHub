import type { SqlDialect } from '@/core/contracts';
import { defineSchemaTool, mapResult } from '@/core/schema/schemaTool';

export const f202Tool = defineSchemaTool({
  id: 'F2-02',
  slug: 'generador-tablas-temporales',
  category: 'sql-data',
  phase: 2,
  title: ['Generador de tablas temporales', 'Temporary table generator'],
  description: [
    'Crea CREATE TEMP TABLE o #temp con sus INSERT a partir de datos pegados, con tipos editables.',
    'Builds CREATE TEMP TABLE or #temp plus INSERT statements from pasted data, with editable types.',
  ],
  keywords: ['temp table', 'temporal', '#temp', 'insert', 'sql', 'excel'],
  icon: 'TableProperties',
  required: ['data'],
  fileName: 'tabla-temporal.sql',
  fields: [
    { key: 'dialect', kind: 'select', label: ['Motor', 'Engine'], options: [['postgresql', ['PostgreSQL', 'PostgreSQL']], ['sqlserver', ['SQL Server', 'SQL Server']]] },
    { key: 'name', kind: 'text', label: ['Nombre de tabla', 'Table name'], default: 'datos_temp' },
    { key: 'header', kind: 'checkbox', label: ['Primera fila con encabezados', 'First row has headers'], default: true },
    { key: 'data', kind: 'textarea', label: ['Datos (CSV, TSV o JSON)', 'Data (CSV, TSV or JSON)'], upload: '.csv,.tsv,.txt,.json' },
    { key: 'types', kind: 'textarea', label: ['Tipos editados (opcional)', 'Edited types (optional)'], placeholder: 'codigo: VARCHAR(20)',
      help: ['Uno por línea. Las columnas sin indicar usan el tipo detectado.', 'One per line. Unlisted columns use the detected type.'] },
  ],
  sample: () => ({ data: 'codigo,producto,precio,alta\n00125,Válvula,189.50,2026-01-20\n00126,"Junta ""A""",12.00,2026-02-03', types: 'precio: NUMERIC(10,2)' }),
  run: async (v, { tr }) => {
    const { generateTempTable } = await import('./engine');
    return mapResult(
      generateTempTable(v.str('data'), { dialect: v.str('dialect') as SqlDialect, tableName: v.str('name'), overrides: v.str('types'), hasHeader: v.bool('header') }, tr),
      (text) => ({ text })
    );
  },
});
