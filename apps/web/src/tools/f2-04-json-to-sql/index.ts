import type { SqlDialect } from '@/core/contracts';
import { defineSchemaTool, mapResult } from '@/core/schema/schemaTool';
import type { NestedPolicy } from './engine';

export const f204Tool = defineSchemaTool({
  id: 'F2-04',
  slug: 'json-a-sql',
  category: 'sql-data',
  phase: 2,
  title: ['JSON a SQL', 'JSON to SQL'],
  description: ['Convierte objetos JSON en CREATE TABLE e INSERT con mapeo de campos y tipos.', 'Converts JSON objects to CREATE TABLE and INSERT with field and type mapping.'],
  keywords: ['json', 'sql', 'insert', 'mapeo', 'mapping', 'create table'],
  icon: 'Database',
  required: ['json'],
  fileName: 'datos.sql',
  fields: [
    { key: 'dialect', kind: 'select', label: ['Motor', 'Engine'], options: [['postgresql', ['PostgreSQL', 'PostgreSQL']], ['sqlserver', ['SQL Server', 'SQL Server']]] },
    { key: 'table', kind: 'text', label: ['Tabla', 'Table'], default: 'datos' },
    { key: 'nested', kind: 'select', label: ['Datos anidados', 'Nested data'], options: [['reject', ['Avisar y detener', 'Report and stop']], ['flatten', ['Aplanar objetos', 'Flatten objects']], ['json-text', ['Guardar como texto JSON', 'Store as JSON text']]] },
    { key: 'create', kind: 'checkbox', label: ['Incluir CREATE TABLE', 'Include CREATE TABLE'], default: true },
    { key: 'json', kind: 'textarea', label: ['JSON', 'JSON'], upload: '.json,.txt' },
    { key: 'mapping', kind: 'textarea', label: ['Mapeo (opcional)', 'Mapping (optional)'], placeholder: 'cliente.nombre = nombre_cliente VARCHAR(80)' },
  ],
  sample: () => ({ nested: 'flatten', json: '[\n  {"id": 1, "cliente": {"nombre": "Ana O\'Neil"}, "total": 150.5, "activo": true},\n  {"id": 2, "cliente": {"nombre": "Luis"}, "total": 90, "activo": null}\n]', mapping: '' }),
  run: async (v, { tr }) => {
    const { jsonToSql } = await import('./engine');
    return mapResult(
      jsonToSql(v.str('json'), { dialect: v.str('dialect') as SqlDialect, tableName: v.str('table'), nested: v.str('nested') as NestedPolicy, mapping: v.str('mapping'), includeCreate: v.bool('create') }, tr),
      (text) => ({ text })
    );
  },
});
