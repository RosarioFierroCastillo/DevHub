import { fail, ok, type ToolResult } from '@/core/contracts';
import { mapResult, type L, type Tr } from '@/core/schema/schemaTool';

/** 'text' is unverified content: any step may receive it and validates it when it runs */
export type DataKind = 'text' | 'json' | 'xml' | 'sql' | 'base64';

export interface StepOption {
  key: string;
  label: L;
  default: string;
  /** Without choices it is free text */
  choices?: ReadonlyArray<readonly [value: string, label: L]>;
}
export interface StepDefinition {
  id: string;
  title: L;
  accepts: 'any' | readonly DataKind[];
  produces: DataKind;
  options?: readonly StepOption[];
  run: (text: string, o: Record<string, string>, tr: Tr) => Promise<ToolResult<string>>;
}

const yesNo: StepOption['choices'] = [['yes', ['Sí', 'Yes']], ['no', ['No', 'No']]];
const ops = () => import('@/tools/f2-05-text-operations/engine');

export const STEPS: readonly StepDefinition[] = [
  { id: 'clean-text', title: ['Limpiar espacios y líneas vacías', 'Clean spaces and blank lines'], accepts: 'any', produces: 'text', run: async (t, _, tr) => (await ops()).cleanText(t, { trimLines: true, collapseSpaces: true, removeEmptyLines: true, removeInvisible: true, removeAccents: false }, tr) },
  {
    id: 'sort-lines', title: ['Ordenar líneas', 'Sort lines'], accepts: 'any', produces: 'text',
    options: [{ key: 'mode', label: ['Tipo', 'Type'], default: 'natural', choices: [['natural', ['Natural', 'Natural']], ['text', ['Alfabético', 'Alphabetical']], ['length', ['Longitud', 'Length']]] }, { key: 'descending', label: ['Descendente', 'Descending'], default: 'no', choices: yesNo }],
    run: async (t, o, tr) => (await ops()).sortLines(t, { mode: o.mode as 'natural' | 'text' | 'length', descending: o.descending === 'yes', caseSensitive: false, locale: 'es-MX' }, tr),
  },
  {
    id: 'unique-lines', title: ['Quitar líneas repetidas', 'Remove repeated lines'], accepts: 'any', produces: 'text',
    options: [{ key: 'case', label: ['Distinguir mayúsculas', 'Case-sensitive'], default: 'yes', choices: yesNo }],
    run: async (t, o) => {
      const { splitLines } = await ops();
      const seen = new Set<string>();
      return ok(splitLines(t).filter((l) => {
        const k = o.case === 'yes' ? l : l.toLowerCase();
        return !seen.has(k) && seen.add(k);
      }).join('\n'));
    },
  },
  { id: 'join-lines', title: ['Unir líneas', 'Join lines'], accepts: 'any', produces: 'text', options: [{ key: 'delimiter', label: ['Separador', 'Delimiter'], default: ', ' }], run: async (t, o, tr) => { const m = await ops(); return m.joinLines(t, { delimiter: m.unescapeDelimiter(o.delimiter!), prefix: '', suffix: '', skipEmpty: true }, tr); } },
  { id: 'split-text', title: ['Separar en líneas', 'Split into lines'], accepts: 'any', produces: 'text', options: [{ key: 'delimiter', label: ['Separador', 'Delimiter'], default: ',' }], run: async (t, o, tr) => { const m = await ops(); return m.splitText(t, { delimiter: m.unescapeDelimiter(o.delimiter!), trim: true, skipEmpty: true }, tr); } },
  {
    id: 'extract', title: ['Extraer datos', 'Extract data'], accepts: 'any', produces: 'text',
    options: [{ key: 'kind', label: ['Tipo', 'Type'], default: 'email', choices: [['email', ['Correos', 'Emails']], ['ipv4', ['IPv4', 'IPv4']], ['phone', ['Teléfonos', 'Phones']], ['url', ['Direcciones web', 'URLs']], ['date', ['Fechas', 'Dates']], ['number', ['Números', 'Numbers']]] }],
    run: async (t, o, tr) => {
      const r = (await import('@/tools/f2-06-text-patterns/engine')).extractPatterns(t, [o.kind as 'email'], true, tr);
      if (r.ok && r.data.length === 0) return fail('NO_MATCH', tr('No se encontraron datos de ese tipo.', 'No data of that type was found.'));
      return mapResult(r, (list) => list.map((m) => m.value).join('\n'));
    },
  },
  {
    id: 'replace', title: ['Reemplazar texto', 'Replace text'], accepts: 'any', produces: 'text',
    options: [{ key: 'find', label: ['Buscar', 'Find'], default: '' }, { key: 'with', label: ['Reemplazar por', 'Replace with'], default: '' }],
    run: async (t, o, tr) => (o.find ? ok(t.split(o.find).join(o.with)) : fail('FIND', tr('Indica el texto por buscar.', 'Enter the text to find.'))),
  },
  { id: 'case', title: ['Cambiar mayúsculas', 'Change case'], accepts: 'any', produces: 'text', options: [{ key: 'to', label: ['A', 'To'], default: 'upper', choices: [['upper', ['MAYÚSCULAS', 'UPPERCASE']], ['lower', ['minúsculas', 'lowercase']]] }], run: async (t, o) => ok(o.to === 'upper' ? t.toLocaleUpperCase('es-MX') : t.toLocaleLowerCase('es-MX')) },
  {
    id: 'anonymize', title: ['Anonimizar datos', 'Anonymize data'], accepts: 'any', produces: 'text',
    run: async (t, _, tr) => mapResult((await import('@/tools/f3-07-anonymizer/engine')).anonymize(t, { kinds: ['secret', 'email', 'card', 'mxid', 'ip', 'phone'], fields: ['password', 'contraseña', 'token', 'secret', 'api_key'], terms: [], style: 'numbered' }, tr), (r) => r.text),
  },
  {
    id: 'json-format', title: ['Formatear JSON', 'Format JSON'], accepts: ['text', 'json'], produces: 'json',
    options: [{ key: 'mode', label: ['Modo', 'Mode'], default: 'pretty', choices: [['pretty', ['Legible', 'Pretty']], ['minify', ['Compacto', 'Compact']]] }],
    run: async (t, o) => mapResult((await import('@/tools/f1-07-json-formatter/engine')).formatJson(t, { mode: o.mode as 'pretty' | 'minify' }), (r) => r.formatted),
  },
  { id: 'json-to-xml', title: ['JSON a XML', 'JSON to XML'], accepts: ['text', 'json'], produces: 'xml', options: [{ key: 'root', label: ['Elemento raíz', 'Root element'], default: 'datos' }], run: async (t, o, tr) => (await import('@/tools/f2-08-json-viewer-xml/engine')).jsonToXml(t, o.root!, tr) },
  { id: 'xml-to-json', title: ['XML a JSON', 'XML to JSON'], accepts: ['text', 'xml'], produces: 'json', run: async (t, _, tr) => (await import('@/tools/f2-08-json-viewer-xml/engine')).xmlToJson(t, tr) },
  { id: 'xml-format', title: ['Formatear XML', 'Format XML'], accepts: ['text', 'xml'], produces: 'xml', run: async (t) => mapResult((await import('@/tools/f1-10-xml-formatter/engine')).formatXmlDocument(t), (r) => r.formattedXml) },
  {
    id: 'json-to-sql', title: ['JSON a INSERT SQL', 'JSON to SQL INSERT'], accepts: ['text', 'json'], produces: 'sql',
    options: [{ key: 'table', label: ['Tabla', 'Table'], default: 'tabla' }, { key: 'dialect', label: ['Motor', 'Engine'], default: 'sqlserver', choices: [['sqlserver', ['SQL Server', 'SQL Server']], ['postgresql', ['PostgreSQL', 'PostgreSQL']]] }],
    run: async (t, o, tr) => (await import('@/tools/f2-04-json-to-sql/engine')).jsonToSql(t, { dialect: o.dialect as 'sqlserver' | 'postgresql', tableName: o.table!, nested: 'flatten', mapping: '', includeCreate: false }, tr),
  },
  {
    id: 'sql-in', title: ['Generar IN de SQL', 'Generate SQL IN'], accepts: ['text'], produces: 'sql',
    options: [{ key: 'column', label: ['Columna (opcional)', 'Column (optional)'], default: '' }, { key: 'values', label: ['Valores', 'Values'], default: 'text', choices: [['text', ['Texto', 'Text']], ['numeric', ['Números', 'Numbers']]] }],
    run: async (t, o) => mapResult((await import('@/tools/f1-01-sql-in-generator/engine')).generateSqlIn(t, { columnName: o.column!, valueMode: o.values as 'text' | 'numeric', dialect: 'sqlserver' }), (r) => r.sql),
  },
  { id: 'sql-format', title: ['Formatear SQL', 'Format SQL'], accepts: ['text', 'sql'], produces: 'sql', options: [{ key: 'dialect', label: ['Motor', 'Engine'], default: 'sqlserver', choices: [['sqlserver', ['SQL Server', 'SQL Server']], ['postgresql', ['PostgreSQL', 'PostgreSQL']]] }], run: async (t, o) => mapResult((await import('@/tools/f1-09-sql-formatter/engine')).formatSql(t, { dialect: o.dialect as 'sqlserver' | 'postgresql' }), (r) => r.formattedSql) },
  { id: 'base64-encode', title: ['Codificar en Base64', 'Encode to Base64'], accepts: 'any', produces: 'base64', run: async (t) => mapResult((await import('@/tools/f1-11-base64-codec/engine')).executeBase64(t, { direction: 'encode' }), (r) => r.textOutput ?? '') },
  {
    id: 'base64-decode', title: ['Decodificar Base64', 'Decode Base64'], accepts: ['text', 'base64'], produces: 'text',
    run: async (t, _, tr) => {
      const r = (await import('@/tools/f1-11-base64-codec/engine')).executeBase64(t.trim(), { direction: 'decode' });
      if (r.ok && r.data.textOutput === null) return fail('BINARY', tr('El contenido decodificado no es texto.', 'The decoded content is not text.'));
      return mapResult(r, (d) => d.textOutput ?? '');
    },
  },
  { id: 'escape', title: ['Escapar cadena', 'Escape string'], accepts: 'any', produces: 'text', options: [{ key: 'target', label: ['Formato', 'Format'], default: 'json', choices: [['json', ['JSON', 'JSON']], ['csharp', ['C#', 'C#']], ['html', ['HTML', 'HTML']], ['url', ['URL', 'URL']], ['sql', ['SQL', 'SQL']]] }], run: async (t, o, tr) => (await import('@/tools/f2-14-escape-minify/engine')).escapeString(t, o.target as 'json', tr) },
];

export const findStep = (id: string): StepDefinition | undefined => STEPS.find((s) => s.id === id);
