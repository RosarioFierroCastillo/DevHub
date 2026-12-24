import { defineSchemaTool, mapResult, type FieldDef } from '@/core/schema/schemaTool';
import type { ModelLanguage } from './engine';

const root: FieldDef = { key: 'root', kind: 'text', label: ['Nombre principal', 'Root name'], default: 'Pedido' };
const pkg: FieldDef = { key: 'pkg', kind: 'text', label: ['Paquete o espacio de nombres', 'Package or namespace'], placeholder: 'com.example.modelos', showIf: (v) => v.str('language') !== 'typescript' };

export const f210aTool = defineSchemaTool({
  id: 'F2-10A', slug: 'json-a-java-typescript', category: 'text-code', phase: 2,
  title: ['JSON a Java y TypeScript', 'JSON to Java and TypeScript'],
  description: ['Genera records de Java o interfaces de TypeScript a partir de un JSON, con nulos y opcionales.', 'Generates Java records or TypeScript interfaces from JSON, including nullable and optional fields.'],
  keywords: ['json', 'java', 'typescript', 'clases', 'interfaces', 'record', 'pojo', 'dto'],
  icon: 'Braces', required: ['json'], fileName: 'modelos.txt',
  fields: [
    { key: 'language', kind: 'select', label: ['Lenguaje', 'Language'], options: [['typescript', ['TypeScript', 'TypeScript']], ['java', ['Java', 'Java']]] },
    root, pkg,
    { key: 'json', kind: 'textarea', label: ['JSON', 'JSON'], upload: '.json,.txt' },
  ],
  sample: () => ({ language: 'java', pkg: 'com.example.ventas', json: '{"id": 1, "class": "A", "total-neto": 10.5, "partidas": [{"sku": "A-1", "nota": null}, {"sku": "B-2", "cantidad": 3}]}' }),
  run: async (v, { tr }) => {
    const { jsonToModels } = await import('./engine');
    return mapResult(jsonToModels(v.str('json'), { language: v.str('language') as ModelLanguage, rootName: v.str('root'), packageName: v.str('language') === 'java' ? v.str('pkg').trim() : '' }, tr), (text) => ({ text }));
  },
});

export const f210bTool = defineSchemaTool({
  id: 'F2-10B', slug: 'generador-modelos', category: 'text-code', phase: 2,
  title: ['Generador de modelos desde tablas', 'Model generator from tables'],
  description: ['Crea una clase o interfaz a partir de los encabezados y datos de una tabla.', 'Creates a class or interface from table headers and data.'],
  keywords: ['modelo', 'clase', 'entidad', 'tabla', 'csv', 'csharp', 'java', 'typescript'],
  icon: 'Boxes', required: ['data'], fileName: 'modelo.txt',
  fields: [
    { key: 'language', kind: 'select', label: ['Lenguaje', 'Language'], options: [['csharp', ['C#', 'C#']], ['java', ['Java', 'Java']], ['typescript', ['TypeScript', 'TypeScript']]] },
    { ...root, default: 'Producto' }, pkg,
    { key: 'data', kind: 'textarea', label: ['Tabla (CSV o TSV)', 'Table (CSV or TSV)'], upload: '.csv,.tsv,.txt' },
  ],
  sample: () => ({ data: 'id,nombre producto,precio,alta,activo\n1,Tornillo,2.5,2026-01-05,true\n2,,3.75,2026-01-06,false' }),
  run: async (v, { tr }) => {
    const { tableToModels } = await import('./engine');
    return mapResult(tableToModels(v.str('data'), { language: v.str('language') as ModelLanguage, rootName: v.str('root'), packageName: v.str('language') === 'typescript' ? '' : v.str('pkg').trim() }, tr), (text) => ({ text }));
  },
});
