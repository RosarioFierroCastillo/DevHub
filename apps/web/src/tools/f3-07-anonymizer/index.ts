import { defineSchemaTool, mapResult, type FieldDef, type L } from '@/core/schema/schemaTool';
import type { MaskStyle, SensitiveKind } from './engine';

const KINDS: Array<[SensitiveKind, L]> = [
  ['email', ['Correos', 'Emails']], ['ip', ['Direcciones IP', 'IP addresses']], ['phone', ['Teléfonos', 'Phone numbers']],
  ['card', ['Tarjetas', 'Card numbers']], ['mxid', ['CURP y RFC', 'Mexican CURP and RFC']], ['secret', ['Tokens y claves', 'Tokens and keys']], ['url', ['Direcciones web', 'URLs']],
];
const list = (s: string) => s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);

export const f307aTool = defineSchemaTool({
  id: 'F3-07A', slug: 'anonimizador', category: 'text-code', phase: 3, sensitive: true,
  title: ['Anonimizador de datos', 'Data anonymizer'],
  description: ['Oculta correos, IP, teléfonos, tokens y los campos que indiques antes de compartir un texto o log.', 'Hides emails, IPs, phones, tokens and the fields you choose before sharing a text or log.'],
  keywords: ['anonimizar', 'enmascarar', 'ocultar', 'datos personales', 'privacidad', 'log', 'mask'],
  icon: 'EyeOff', required: ['text'], fileName: 'anonimizado.txt',
  fields: [
    { key: 'style', kind: 'select', label: ['Reemplazo', 'Replacement'], options: [['numbered', ['Numerado: [EMAIL_1]', 'Numbered: [EMAIL_1]']], ['label', ['Etiqueta: [EMAIL]', 'Label: [EMAIL]']], ['partial', ['Parcial: a***@***.com', 'Partial: a***@***.com']]], help: ['El numerado usa la misma marca para el mismo dato.', 'Numbered uses the same tag for the same value.'] },
    { key: 'fields', kind: 'text', label: ['Campos por ocultar', 'Fields to hide'], default: 'password, contraseña, token, secret, api_key', help: ['Nombres separados por comas. Oculta su valor en clave=valor, JSON y XML.', 'Comma-separated names. Hides their value in key=value, JSON and XML.'] },
    { key: 'terms', kind: 'text', label: ['Textos exactos por ocultar', 'Exact texts to hide'], placeholder: 'Ana Pérez, SERVIDOR01' },
    ...KINDS.map(([key, label]): FieldDef => ({ key, kind: 'checkbox', label, default: key !== 'url' })),
    { key: 'text', kind: 'textarea', label: ['Texto original', 'Original text'], upload: '.txt,.log,.csv,.json,.xml', rows: 12 },
  ],
  sample: () => ({ terms: 'Ana Pérez', text: '2026-01-15 10:20:31 INFO Ingreso de Ana Pérez <ana@example.test> desde 192.0.2.15\n2026-01-15 10:20:35 WARN Reintento de ana@example.test, tel. 55 1234 5678\n{"usuario":"ana","password":"ejemplo123","pago":"4111 1111 1111 1111"}' }),
  run: async (v, { tr }) => {
    const { anonymize } = await import('./engine');
    const names = Object.fromEntries(KINDS.map(([k, l]) => [k, tr(...l)]));
    return mapResult(anonymize(v.str('text'), { kinds: KINDS.map(([k]) => k).filter((k) => v.bool(k)), fields: list(v.str('fields')), terms: list(v.str('terms')), style: v.str('style') as MaskStyle }, tr), (r) => ({
      text: r.text,
      stats: [[tr('Datos ocultados', 'Values hidden'), String(r.replacements.length)] as const],
      tables: r.replacements.length ? [{ title: tr('Cambios', 'Changes'), headers: [tr('Línea', 'Line'), tr('Tipo', 'Type'), tr('Original', 'Original'), tr('Reemplazo', 'Replacement')], rows: r.replacements.map((x) => [String(x.line), names[x.kind] ?? (x.kind === 'field' ? tr('Campo', 'Field') : tr('Texto', 'Text')), x.original, x.replacement]) }] : [],
    }));
  },
});

export const f307bTool = defineSchemaTool({
  id: 'F3-07B', slug: 'limpiador-logs', category: 'ops-diagnostics', phase: 3,
  title: ['Limpiador de logs', 'Log cleaner'],
  description: ['Quita colores de consola, líneas repetidas, vacías o de niveles que no necesitas.', 'Removes console colors, repeated or blank lines, and levels you do not need.'],
  keywords: ['log', 'limpiar', 'ansi', 'repetidas', 'debug', 'clean'],
  icon: 'Eraser', required: ['text'], fileName: 'log-limpio.txt',
  fields: [
    { key: 'levels', kind: 'text', label: ['Quitar niveles', 'Remove levels'], default: 'DEBUG, TRACE', help: ['Se buscan al inicio de cada línea, respetando mayúsculas.', 'Searched at the start of each line, case-sensitive.'] },
    { key: 'ansi', kind: 'checkbox', label: ['Quitar colores y códigos de consola', 'Remove console colors and codes'], default: true },
    { key: 'blank', kind: 'checkbox', label: ['Quitar líneas vacías', 'Remove blank lines'], default: true },
    { key: 'repeated', kind: 'checkbox', label: ['Agrupar líneas repetidas seguidas', 'Group consecutive repeated lines'], default: true },
    { key: 'timestamps', kind: 'checkbox', label: ['Quitar fecha y hora', 'Remove date and time'] },
    { key: 'text', kind: 'textarea', label: ['Log original', 'Original log'], upload: '.txt,.log', rows: 12 },
  ],
  sample: () => ({ timestamps: true, text: '2026-01-15 10:00:01 DEBUG consulta 1\n2026-01-15 10:00:02 \u001b[31mERROR\u001b[0m Tiempo agotado\n2026-01-15 10:00:03 \u001b[31mERROR\u001b[0m Tiempo agotado\n\n2026-01-15 10:00:09 INFO Conexión recuperada' }),
  run: async (v, { tr }) => {
    const { cleanLog } = await import('./engine');
    return mapResult(cleanLog(v.str('text'), { ansi: v.bool('ansi'), blank: v.bool('blank'), repeated: v.bool('repeated'), timestamps: v.bool('timestamps'), dropLevels: list(v.str('levels')) }, tr), (r) => ({
      text: r.text,
      stats: [[tr('Líneas antes', 'Lines before'), String(r.before)] as const, [tr('Líneas después', 'Lines after'), String(r.after)] as const],
    }));
  },
});
