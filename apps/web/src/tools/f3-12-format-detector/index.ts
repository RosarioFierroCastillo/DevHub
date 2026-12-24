import { defineSchemaTool, mapResult } from '@/core/schema/schemaTool';
import { FORMATS, type DetectedFormat } from './formats';

const NAMES = Object.keys(FORMATS) as DetectedFormat[];

export const f312Tool = defineSchemaTool({
  id: 'F3-12', slug: 'detector-formato', category: 'text-code', phase: 3,
  title: ['Detector de formato', 'Format detector'],
  description: ['Reconoce si un texto es JSON, XML, SQL, CSV, Base64, fechas, lista o log, y sugiere qué herramienta usar.', 'Recognizes JSON, XML, SQL, CSV, Base64, dates, lists or logs, and suggests which tool to use.'],
  keywords: ['detectar', 'formato', 'que es', 'reconocer', 'json', 'csv', 'base64', 'identificar'],
  icon: 'ScanSearch', required: ['text'],
  fields: [
    { key: 'choice', kind: 'select', label: ['Tratar como', 'Treat as'], options: [['auto', ['Detección automática', 'Automatic detection']], ...NAMES.map((n) => [n, FORMATS[n].label] as const)], help: ['Cámbialo si la detección no es correcta.', 'Change it if the detection is wrong.'] },
    { key: 'text', kind: 'textarea', label: ['Texto', 'Text'], upload: '.txt,.json,.xml,.sql,.csv,.log', rows: 12 },
  ],
  sample: () => ({ text: 'id;nombre;ciudad\n1;Ana;Mérida\n2;Luis;Puebla' }),
  run: async (v, { tr }) => {
    const { detectFormats } = await import('./engine');
    const level = { 3: tr('Seguro', 'Certain'), 2: tr('Probable', 'Likely'), 1: tr('Posible', 'Possible') };
    const choice = v.str('choice') as DetectedFormat | 'auto';
    const label = (f: DetectedFormat) => tr(FORMATS[f].label[0], FORMATS[f].label[1]);
    return mapResult(detectFormats(v.str('text'), tr), (list) => {
      const chosen = choice === 'auto' ? list[0]?.format : choice;
      return {
        stats: [[tr('Formato', 'Format'), chosen ? label(chosen) : tr('No reconocido', 'Not recognized')] as const, [tr('Certeza', 'Confidence'), choice !== 'auto' ? tr('Elegido por ti', 'Chosen by you') : list[0] ? level[list[0].confidence] : '—'] as const],
        tables: list.length ? [{ title: tr('Candidatos', 'Candidates'), headers: [tr('Formato', 'Format'), tr('Certeza', 'Confidence'), tr('Motivo', 'Reason')], rows: list.map((c) => [label(c.format), level[c.confidence], c.reason]) }] : [],
        links: chosen ? [...FORMATS[chosen].tools] : [],
      };
    });
  },
});
