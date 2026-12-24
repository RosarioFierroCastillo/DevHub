import { defineSchemaTool, mapResult, type FieldDef } from '@/core/schema/schemaTool';

const shared: FieldDef[] = [
  { key: 'file', kind: 'text', label: ['Nombre del archivo', 'File name'], default: 'datos' },
  { key: 'sheet', kind: 'text', label: ['Nombre de la hoja', 'Sheet name'], default: 'Datos' },
  { key: 'types', kind: 'select', label: ['Tipos', 'Types'], options: [['auto', ['Detectar números', 'Detect numbers']], ['text', ['Todo como texto', 'Everything as text']]],
    help: ['Códigos como 007 y números de más de 15 dígitos siempre quedan como texto. Nada se guarda como fórmula.', 'Codes like 007 and numbers over 15 digits always stay as text. Nothing is stored as a formula.'] },
];

export const f209aTool = defineSchemaTool({
  id: 'F2-09A', slug: 'json-a-excel', category: 'lists-tables', phase: 2,
  title: ['JSON a Excel', 'JSON to Excel'],
  description: ['Convierte JSON en un libro XLSX, con una hoja por arreglo si lo necesitas.', 'Converts JSON to an XLSX workbook, one sheet per array when needed.'],
  keywords: ['json', 'excel', 'xlsx', 'exportar', 'hojas'],
  icon: 'FileSpreadsheet', required: ['json'],
  fields: [...shared, { key: 'flatten', kind: 'checkbox', label: ['Aplanar objetos anidados', 'Flatten nested objects'], default: true }, { key: 'json', kind: 'textarea', label: ['JSON', 'JSON'], upload: '.json,.txt' }],
  sample: () => ({ json: '{"clientes": [{"id": 1, "nombre": "Ana", "dir": {"cp": "01020"}}], "pedidos": [{"folio": 10, "total": 99.5, "pagado": true}]}' }),
  run: async (v, { tr }) => {
    const { jsonToExcel } = await import('./engine');
    return mapResult(jsonToExcel(v.str('json'), { sheetName: v.str('sheet'), fileName: v.str('file'), types: v.str('types') as 'auto' | 'text', flatten: v.bool('flatten') }, tr), (f) => ({ files: [f] }));
  },
});

export const f209bTool = defineSchemaTool({
  id: 'F2-09B', slug: 'csv-a-excel', category: 'lists-tables', phase: 2,
  title: ['CSV a Excel', 'CSV to Excel'],
  description: ['Convierte CSV o TSV en un archivo XLSX sin perder ceros a la izquierda ni crear fórmulas.', 'Converts CSV or TSV to XLSX without losing leading zeros or creating formulas.'],
  keywords: ['csv', 'tsv', 'excel', 'xlsx', 'convertir'],
  icon: 'Sheet', required: ['csv'],
  fields: [...shared, { key: 'header', kind: 'checkbox', label: ['Primera fila con encabezados', 'First row has headers'], default: true }, { key: 'csv', kind: 'textarea', label: ['CSV o TSV', 'CSV or TSV'], upload: '.csv,.tsv,.txt' }],
  sample: () => ({ csv: 'codigo,producto,precio\n007,Tornillo,2.50\n008,=1+1,3' }),
  run: async (v, { tr }) => {
    const { csvToExcel } = await import('./engine');
    return mapResult(csvToExcel(v.str('csv'), { sheetName: v.str('sheet'), fileName: v.str('file'), types: v.str('types') as 'auto' | 'text', hasHeader: v.bool('header') }, tr), (f) => ({ files: [f] }));
  },
});
