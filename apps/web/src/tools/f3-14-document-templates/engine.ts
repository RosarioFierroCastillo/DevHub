import { fail, ok, type ToolResult } from '@/core/contracts';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { nonEmptyLines } from '@/core/text/export';

export type DocKind = 'story' | 'incident' | 'release';
export type DocStyle = 'markdown' | 'plain';

interface Doc {
  title: string;
  facts: Array<[label: string, value: string]>;
  /** Sections keep the user's words; lists become bullets */
  sections: Array<{ title: string; lines: string[]; style: 'text' | 'list' | 'check' }>;
}

function render(d: Doc, style: DocStyle): string {
  const md = style === 'markdown';
  const mark = { text: '', list: '- ', check: md ? '- [ ] ' : '[ ] ' };
  const heading = (s: string, level: number) => (md ? [`${'#'.repeat(level)} ${s}`] : [s.toUpperCase(), (level === 1 ? '=' : '-').repeat(s.length)]);
  return [
    ...heading(d.title, 1), '',
    ...d.facts.map(([k, v]) => (md ? `- **${k}:** ${v}` : `${k}: ${v}`)),
    ...d.sections.flatMap((s, i) => [...(i > 0 || d.facts.length ? [''] : []), ...heading(s.title, 2), '', ...s.lines.map((l) => mark[s.style] + l)]),
  ].join('\n');
}

const local = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s);
  return m ? Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!) : Number.NaN;
};

export function buildDocument(kind: DocKind, get: (key: string) => string, style: DocStyle, tr: Tr = ES): ToolResult<string> {
  const v = (k: string) => get(k).trim();
  const required = (keys: Array<[string, string]>) => keys.filter(([k]) => !v(k)).map(([, label]) => label);
  const empty: string[] = [];
  const section = (key: string, title: string, s: Doc['sections'][number]['style']): Doc['sections'] => {
    const lines = s === 'text' ? v(key).split(/\r?\n/) : nonEmptyLines(v(key));
    if (!v(key)) {
      empty.push(title);
      return [];
    }
    return [{ title, lines, style: s }];
  };
  const facts = (list: Array<[string, string]>) => list.filter(([label, value]) => value || (empty.push(label), false));
  const need = (missing: string[]) => (missing.length ? fail<string>('MISSING', tr(`Falta: ${missing.join(', ')}.`, `Missing: ${missing.join(', ')}.`)) : null);
  let doc: Doc;

  if (kind === 'story') {
    const bad = need(required([['title', tr('título', 'title')], ['role', tr('usuario', 'user')], ['want', tr('qué necesita', 'what they need')], ['benefit', tr('para qué', 'why')]]));
    if (bad) return bad;
    doc = {
      title: v('title'), facts: [],
      sections: [
        { title: tr('Historia', 'Story'), style: 'text', lines: [tr(`Como ${v('role')}, quiero ${v('want')}, para ${v('benefit')}.`, `As ${v('role')}, I want ${v('want')}, so that ${v('benefit')}.`)] },
        ...section('criteria', tr('Criterios de aceptación', 'Acceptance criteria'), 'check'),
        ...section('notes', tr('Notas', 'Notes'), 'text'),
      ],
    };
  } else if (kind === 'incident') {
    const bad = need(required([['title', tr('título', 'title')], ['start', tr('inicio', 'start')], ['impact', tr('impacto', 'impact')]]));
    if (bad) return bad;
    const [from, to] = [local(v('start')), local(v('end'))];
    if (Number.isNaN(from) || (v('end') && Number.isNaN(to))) return fail('DATE', tr('La fecha no es válida.', 'The date is not valid.'));
    if (to < from) return fail('RANGE', tr('El fin debe ser posterior al inicio.', 'The end must be after the start.'));
    const minutes = Math.round((to - from) / 60_000);
    const show = (s: string) => s.slice(0, 16).replace('T', ' ');
    doc = {
      title: tr(`Incidente: ${v('title')}`, `Incident: ${v('title')}`),
      facts: [
        [tr('Gravedad', 'Severity'), { critical: tr('Crítica', 'Critical'), high: tr('Alta', 'High'), medium: tr('Media', 'Medium'), low: tr('Baja', 'Low') }[v('severity')] ?? ''],
        [tr('Estado', 'Status'), v('end') ? tr('Resuelto', 'Resolved') : tr('Abierto', 'Open')],
        [tr('Inicio', 'Start'), show(v('start'))],
        ...(v('end') ? ([[tr('Fin', 'End'), show(v('end'))], [tr('Duración', 'Duration'), `${Math.floor(minutes / 60)} h ${minutes % 60} min`]] as Array<[string, string]>) : []),
        ...facts([[tr('Servicio', 'Service'), v('service')]]),
      ],
      sections: [
        ...section('impact', tr('Impacto', 'Impact'), 'text'),
        ...section('timeline', tr('Cronología', 'Timeline'), 'list'),
        ...section('cause', tr('Causa', 'Cause'), 'text'),
        ...section('actions', tr('Acciones pendientes', 'Follow-up actions'), 'check'),
      ],
    };
  } else {
    const bad = need(required([['title', tr('producto', 'product')], ['version', tr('versión', 'version')]]));
    if (bad) return bad;
    const sections = [
      ...section('added', tr('Novedades', 'Added'), 'list'),
      ...section('changed', tr('Cambios', 'Changed'), 'list'),
      ...section('fixed', tr('Correcciones', 'Fixed'), 'list'),
      ...section('breaking', tr('Requiere atención', 'Needs attention'), 'list'),
      ...section('known', tr('Problemas conocidos', 'Known issues'), 'list'),
    ];
    if (sections.length === 0) return fail('EMPTY', tr('Agrega al menos un cambio.', 'Add at least one change.'));
    doc = { title: `${v('title')} ${v('version')}`, facts: facts([[tr('Fecha', 'Date'), v('date')]]), sections };
  }
  return ok(render(doc, style), empty.length ? [tr(`Sin llenar, no aparece en el documento: ${empty.join(', ')}.`, `Left blank, not shown in the document: ${empty.join(', ')}.`)] : []);
}
