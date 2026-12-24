import { defineSchemaTool, mapResult } from '@/core/schema/schemaTool';

export const f201Tool = defineSchemaTool({
  id: 'F2-01',
  slug: 'comparador-estructuras-sql',
  category: 'sql-data',
  phase: 2,
  title: ['Comparador de estructuras SQL', 'SQL structure comparator'],
  description: [
    'Compara columnas, tipos, nulos y valores predeterminados de dos definiciones, sin conectarse ni ejecutar DDL.',
    'Compares columns, types, nullability and defaults of two definitions without connecting or running DDL.',
  ],
  keywords: ['ddl', 'create table', 'schema', 'esquema', 'columnas', 'diff', 'estructura'],
  icon: 'GitCompare',
  required: ['before', 'after'],
  fileName: 'diferencias-estructura.tsv',
  fields: [
    { key: 'before', kind: 'textarea', label: ['Estructura original', 'Original structure'], upload: '.sql,.csv,.txt',
      help: ['CREATE TABLE o metadatos con column_name y data_type.', 'CREATE TABLE or metadata with column_name and data_type.'] },
    { key: 'after', kind: 'textarea', label: ['Estructura nueva', 'New structure'], upload: '.sql,.csv,.txt' },
  ],
  sample: () => ({
    before: "CREATE TABLE ventas.pedidos (\n  id INT PRIMARY KEY,\n  cliente VARCHAR(80) NOT NULL,\n  total DECIMAL(10,2) DEFAULT 0,\n  notas TEXT\n);",
    after: "CREATE TABLE ventas.pedidos (\n  id BIGINT PRIMARY KEY,\n  cliente VARCHAR(120) NOT NULL,\n  total NUMERIC(10,2) NOT NULL DEFAULT 0,\n  creado TIMESTAMP DEFAULT now()\n);",
  }),
  run: async (v, { tr }) => {
    const { compareStructures } = await import('./engine');
    const names: Record<string, string> = {
      'table-added': tr('Tabla agregada', 'Table added'),
      'table-removed': tr('Tabla eliminada', 'Table removed'),
      added: tr('Columna agregada', 'Column added'),
      removed: tr('Columna eliminada', 'Column removed'),
      type: tr('Tipo', 'Type'),
      nullable: tr('Nulos', 'Nullability'),
      default: tr('Predeterminado', 'Default'),
    };
    return mapResult(compareStructures(v.str('before'), v.str('after'), tr), (rows) => ({
      stats: [[tr('Diferencias', 'Differences'), String(rows.length)] as const],
      tables: [
        {
          headers: [tr('Tabla', 'Table'), tr('Columna', 'Column'), tr('Cambio', 'Change'), tr('Antes', 'Before'), tr('Después', 'After')],
          rows: rows.map((r) => [r.table, r.column, names[r.kind] ?? r.kind, r.before, r.after]),
        },
      ],
    }));
  },
});
