import { defineSchemaTool, mapResult, type FieldDef } from '@/core/schema/schemaTool';
import type { PatternKind } from './engine';

const input: FieldDef = { key: 'text', kind: 'textarea', label: ['Texto', 'Text'], upload: '.txt,.csv,.log,.md' };
const KINDS: ReadonlyArray<readonly [PatternKind, string, string]> = [
  ['email', 'Correos', 'Emails'], ['ipv4', 'Direcciones IPv4', 'IPv4 addresses'], ['phone', 'Teléfonos', 'Phone numbers'],
  ['date', 'Fechas', 'Dates'], ['number', 'Números', 'Numbers'], ['url', 'Enlaces', 'URLs'],
];

export const f206aTool = defineSchemaTool({
  id: 'F2-06A', slug: 'extractor-patrones', category: 'text-code', phase: 2,
  title: ['Extractor de datos en texto', 'Text pattern extractor'],
  description: ['Encuentra correos, IP, teléfonos, fechas, números y enlaces mediante reglas.', 'Finds emails, IPs, phones, dates, numbers and URLs using rules.'],
  keywords: ['extraer', 'email', 'correo', 'ip', 'telefono', 'fecha', 'patrones'],
  icon: 'ScanSearch', required: ['text'], fileName: 'datos-extraidos.tsv',
  fields: [
    ...KINDS.map(([key, es, en]): FieldDef => ({ key, kind: 'checkbox', label: [es, en], default: key === 'email' || key === 'ipv4' || key === 'phone' || key === 'date' })),
    { key: 'unique', kind: 'checkbox', label: ['Sin repetidos', 'Unique only'], default: true },
    input,
  ],
  sample: () => ({ text: 'Soporte: ayuda@example.com, tel. +52 55 5555 0100\nServidor 192.0.2.15 revisado el 2026-03-14\nCopia a ayuda@example.com' }),
  run: async (v, { tr }) => {
    const { extractPatterns } = await import('./engine');
    const kinds = KINDS.filter(([k]) => v.bool(k));
    return mapResult(extractPatterns(v.str('text'), kinds.map(([k]) => k), v.bool('unique'), tr), (rows) => ({
      stats: [[tr('Encontrados', 'Found'), String(rows.length)] as const],
      tables: [{ headers: [tr('Tipo', 'Type'), tr('Valor', 'Value'), tr('Línea', 'Line')], rows: rows.map((r) => {
        const k = KINDS.find(([x]) => x === r.kind)!;
        return [tr(k[1], k[2]), r.value, String(r.line)];
      }) }],
    }));
  },
});

export const f206bTool = defineSchemaTool({
  id: 'F2-06B', slug: 'reemplazo-multiple', category: 'text-code', phase: 2,
  title: ['Reemplazo múltiple', 'Multiple replace'],
  description: ['Aplica varias sustituciones de texto en el orden que indiques.', 'Applies several text replacements in the order you set.'],
  keywords: ['reemplazar', 'sustituir', 'replace', 'buscar'],
  icon: 'Replace', required: ['text', 'rules'],
  fields: [
    { key: 'case', kind: 'checkbox', label: ['Distinguir mayúsculas', 'Case sensitive'], default: true },
    { key: 'word', kind: 'checkbox', label: ['Solo palabras completas', 'Whole words only'] },
    input,
    { key: 'rules', kind: 'textarea', label: ['Reglas', 'Rules'], placeholder: 'buscar => reemplazo', help: ['Una por línea, de arriba hacia abajo. Cada regla actúa sobre el resultado de la anterior.', 'One per line, top to bottom. Each rule acts on the previous result.'] },
  ],
  sample: () => ({ text: 'Ambiente DEV en servidor A. Base DEV_A.', rules: 'DEV => QA\nservidor A => servidor B' }),
  run: async (v, { tr }) => {
    const { replaceMany } = await import('./engine');
    return mapResult(replaceMany(v.str('text'), v.str('rules'), { caseSensitive: v.bool('case'), wholeWord: v.bool('word') }, tr), (r) => ({
      text: r.text,
      tables: [{ headers: [tr('Buscar', 'Find'), tr('Reemplazo', 'Replacement'), tr('Cambios', 'Changes')], rows: r.counts.map((c) => [c.from, c.to, String(c.count)]) }],
    }));
  },
});

export const f206cTool = defineSchemaTool({
  id: 'F2-06C', slug: 'contador-texto', category: 'text-code', phase: 2,
  title: ['Contador de texto', 'Text counter'],
  description: ['Cuenta palabras, líneas, caracteres y palabras únicas.', 'Counts words, lines, characters and unique words.'],
  keywords: ['contador', 'palabras', 'caracteres', 'lineas', 'count'],
  icon: 'Hash', required: ['text'],
  fields: [{ ...input, help: ['Palabra: letras o números, incluidos guiones y apóstrofos internos. Carácter: punto de código Unicode.', 'Word: letters or digits, including inner hyphens and apostrophes. Character: Unicode code point.'] }],
  sample: () => ({ text: 'La copia terminó bien.\nLa siguiente copia será mañana.' }),
  run: async (v, { tr }) => {
    const { countText } = await import('./engine');
    return mapResult(countText(v.str('text'), tr), (s) => ({
      stats: ([
        [tr('Palabras', 'Words'), s.words], [tr('Palabras únicas', 'Unique words'), s.uniqueWords], [tr('Caracteres', 'Characters'), s.characters],
        [tr('Caracteres sin espacios', 'Characters without spaces'), s.charactersNoSpaces], [tr('Líneas', 'Lines'), s.lines],
        [tr('Líneas con contenido', 'Non-empty lines'), s.nonEmptyLines], ['Bytes UTF-8', s.bytes],
      ] as Array<[string, number]>).map(([k, n]) => [k, String(n)] as const),
      tables: [{ headers: [tr('Palabra', 'Word'), tr('Veces', 'Count')], rows: s.top.map(([w, n]) => [w, String(n)]) }],
    }));
  },
});
