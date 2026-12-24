import type { SqlDialect } from '@/core/contracts';
import { defineSchemaTool, mapResult } from '@/core/schema/schemaTool';
import type { MockFormat, MockLocale } from './engine';

export const f211Tool = defineSchemaTool({
  id: 'F2-11', slug: 'datos-ficticios', category: 'lists-tables', phase: 2,
  title: ['Generador de datos ficticios', 'Mock data generator'],
  description: ['Crea datos de prueba repetibles en CSV, JSON o SQL a partir de un esquema y una semilla.', 'Creates repeatable test data as CSV, JSON or SQL from a schema and a seed.'],
  keywords: ['mock', 'datos de prueba', 'ficticios', 'fake', 'semilla', 'seed', 'faker'],
  icon: 'Dices', required: ['schema'], fileName: 'datos-ficticios.txt',
  fields: [
    { key: 'format', kind: 'select', label: ['Formato', 'Format'], options: [['csv', ['CSV', 'CSV']], ['json', ['JSON', 'JSON']], ['sql', ['SQL', 'SQL']]] },
    { key: 'count', kind: 'number', label: ['Registros', 'Records'], default: '20' },
    { key: 'seed', kind: 'text', label: ['Semilla', 'Seed'], default: '2026' },
    { key: 'locale', kind: 'select', label: ['Nombres y ciudades', 'Names and cities'], options: [['es', ['Español', 'Spanish']], ['en', ['Inglés', 'English']]] },
    { key: 'table', kind: 'text', label: ['Tabla', 'Table'], default: 'clientes', showIf: (v) => v.str('format') === 'sql' },
    { key: 'dialect', kind: 'select', label: ['Motor', 'Engine'], options: [['postgresql', ['PostgreSQL', 'PostgreSQL']], ['sqlserver', ['SQL Server', 'SQL Server']]], showIf: (v) => v.str('format') === 'sql' },
    { key: 'schema', kind: 'textarea', label: ['Esquema', 'Schema'],
      help: ['Un campo por línea. Tipos: id, uuid, nombre, apellido, nombre_completo, email, telefono, ciudad, entero(1,10), decimal(0,99,2), booleano, fecha(2026-01-01,2026-12-31), fecha_hora, opcion(A|B), texto(5). Agrega ?10% para incluir nulos.', 'One field per line. Types: id, uuid, nombre (first name), apellido (last name), nombre_completo (full name), email, telefono (phone), ciudad (city), entero(1,10) (integer), decimal(0,99,2), booleano (boolean), fecha(2026-01-01,2026-12-31) (date), fecha_hora (timestamp), opcion(A|B) (option), texto(5) (words). Add ?10% to include nulls.'] },
  ],
  sample: () => ({ schema: 'id: id\nnombre: nombre_completo\ncorreo: email\nciudad: ciudad ?10%\nsaldo: decimal(0,5000,2)\nestado: opcion(Activo|En pausa)\nalta: fecha(2026-01-01,2026-12-31)' }),
  run: async (v, { tr }) => {
    const { generateMockData } = await import('./engine');
    return mapResult(generateMockData(v.str('schema'), { count: v.num('count'), seed: v.str('seed'), locale: v.str('locale') as MockLocale, format: v.str('format') as MockFormat, tableName: v.str('table'), dialect: v.str('dialect') as SqlDialect }, tr), (text) => ({ text }));
  },
});
