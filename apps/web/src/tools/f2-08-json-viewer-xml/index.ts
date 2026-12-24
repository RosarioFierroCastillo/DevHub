import { defineSchemaTool, mapResult } from '@/core/schema/schemaTool';

export const f208aTool = defineSchemaTool({
  id: 'F2-08A', slug: 'json-viewer', category: 'text-code', phase: 2,
  title: ['Visor JSON', 'JSON viewer'],
  description: ['Explora un JSON como árbol desplegable con el tipo de cada valor.', 'Browse JSON as an expandable tree showing each value type.'],
  keywords: ['json', 'viewer', 'arbol', 'tree', 'visor'],
  icon: 'ListTree', required: ['json'],
  fields: [{ key: 'json', kind: 'textarea', label: ['JSON', 'JSON'], upload: '.json,.txt' }],
  sample: () => ({ json: '{"pedido": 15, "cliente": {"nombre": "Ana", "activo": true}, "partidas": [{"sku": "A-1", "cantidad": 2}, {"sku": "B-7", "cantidad": 1}], "nota": null}' }),
  run: async (v, { tr }) => {
    const { buildJsonTree } = await import('./engine');
    return mapResult(buildJsonTree(v.str('json'), tr), (tree) => ({ tree }));
  },
});

export const f208bTool = defineSchemaTool({
  id: 'F2-08B', slug: 'conversor-json-xml', category: 'text-code', phase: 2,
  title: ['Conversor JSON y XML', 'JSON and XML converter'],
  description: ['Convierte entre JSON y XML con reglas explícitas y avisa cuando se pierde información.', 'Converts between JSON and XML with explicit rules and warns about information loss.'],
  keywords: ['json', 'xml', 'convertir', 'atributos'],
  icon: 'ArrowLeftRight', required: ['source'], fileName: 'conversion.txt',
  fields: [
    { key: 'direction', kind: 'select', label: ['Conversión', 'Conversion'], options: [['json-xml', ['JSON a XML', 'JSON to XML']], ['xml-json', ['XML a JSON', 'XML to JSON']]] },
    { key: 'root', kind: 'text', label: ['Elemento raíz', 'Root element'], default: 'root', showIf: (v) => v.str('direction') === 'json-xml' },
    { key: 'source', kind: 'textarea', label: ['Entrada', 'Input'], upload: '.json,.xml,.txt',
      help: ['En JSON, "@nombre" es un atributo y "#text" el texto del elemento.', 'In JSON, "@name" is an attribute and "#text" is the element text.'] },
  ],
  sample: () => ({ root: 'pedido', source: '{"@id": "15", "cliente": "Ana & Luis", "partida": [{"@sku": "A-1", "#text": "2"}, {"@sku": "B-7", "#text": "1"}]}' }),
  run: async (v, { tr }) => {
    const { jsonToXml, xmlToJson } = await import('./engine');
    const res = v.str('direction') === 'json-xml' ? jsonToXml(v.str('source'), v.str('root').trim(), tr) : xmlToJson(v.str('source'), tr);
    return mapResult(res, (text) => ({ text }));
  },
});
