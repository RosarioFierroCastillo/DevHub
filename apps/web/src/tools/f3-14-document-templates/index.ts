import { defineSchemaTool, mapResult, type FieldDef, type L } from '@/core/schema/schemaTool';
import type { DocKind, DocStyle } from './engine';

const only = (...kinds: DocKind[]): FieldDef['showIf'] => (v) => kinds.includes(v.str('kind') as DocKind);
const area = (key: string, kind: DocKind, label: L, rows = 3): FieldDef => ({ key, kind: 'textarea', label, rows, showIf: only(kind) });

export const f314Tool = defineSchemaTool({
  id: 'F3-14', slug: 'plantillas-documentos', category: 'text-code', phase: 3,
  title: ['Historias, incidentes y notas de versión', 'Stories, incidents and release notes'],
  description: ['Llena un formulario y obtén el documento con formato. Usa solo lo que escribes.', 'Fill in a form and get the formatted document. It only uses what you write.'],
  keywords: ['historia de usuario', 'incidente', 'postmortem', 'release notes', 'notas de version', 'changelog', 'plantilla'],
  icon: 'FileText', fileName: 'documento.md', mimeType: 'text/markdown',
  fields: [
    { key: 'kind', kind: 'select', label: ['Documento', 'Document'], options: [['story', ['Historia de usuario', 'User story']], ['incident', ['Reporte de incidente', 'Incident report']], ['release', ['Notas de versión', 'Release notes']]] },
    { key: 'style', kind: 'select', label: ['Formato', 'Format'], options: [['markdown', ['Markdown', 'Markdown']], ['plain', ['Texto simple', 'Plain text']]] },
    { key: 'title', kind: 'text', label: ['Título o producto', 'Title or product'] },
    { key: 'role', kind: 'text', label: ['Como (usuario)', 'As (user)'], showIf: only('story') },
    { key: 'want', kind: 'text', label: ['Quiero', 'I want'], showIf: only('story') },
    { key: 'benefit', kind: 'text', label: ['Para', 'So that'], showIf: only('story') },
    area('criteria', 'story', ['Criterios de aceptación (uno por línea)', 'Acceptance criteria (one per line)'], 4),
    area('notes', 'story', ['Notas', 'Notes']),
    { key: 'severity', kind: 'select', label: ['Gravedad', 'Severity'], options: [['critical', ['Crítica', 'Critical']], ['high', ['Alta', 'High']], ['medium', ['Media', 'Medium']], ['low', ['Baja', 'Low']]], showIf: only('incident') },
    { key: 'service', kind: 'text', label: ['Servicio', 'Service'], showIf: only('incident') },
    { key: 'start', kind: 'datetime', label: ['Inicio', 'Start'], showIf: only('incident') },
    { key: 'end', kind: 'datetime', label: ['Fin (vacío si sigue abierto)', 'End (blank if still open)'], showIf: only('incident') },
    area('impact', 'incident', ['Impacto', 'Impact']),
    area('timeline', 'incident', ['Cronología (un evento por línea)', 'Timeline (one event per line)'], 4),
    area('cause', 'incident', ['Causa', 'Cause']),
    area('actions', 'incident', ['Acciones pendientes (una por línea)', 'Follow-up actions (one per line)']),
    { key: 'version', kind: 'text', label: ['Versión', 'Version'], showIf: only('release') },
    { key: 'date', kind: 'date', label: ['Fecha', 'Date'], showIf: only('release') },
    area('added', 'release', ['Novedades (una por línea)', 'Added (one per line)']),
    area('changed', 'release', ['Cambios', 'Changed']),
    area('fixed', 'release', ['Correcciones', 'Fixed']),
    area('breaking', 'release', ['Requiere atención', 'Needs attention']),
    area('known', 'release', ['Problemas conocidos', 'Known issues']),
  ],
  sample: () => ({ kind: 'incident', title: 'Pagos sin respuesta', severity: 'high', service: 'API de pagos', start: '2026-03-10T09:15', end: '2026-03-10T10:05', impact: 'No se pudieron registrar pagos con tarjeta.', timeline: '09:15 Primer reporte\n09:30 Se detectó el certificado vencido\n10:05 Servicio restablecido', cause: 'Certificado vencido en el proveedor.', actions: 'Agregar aviso 30 días antes del vencimiento\nDocumentar la renovación' }),
  run: async (v, { tr }) => {
    if (!v.str('title').trim()) return { ok: true, data: {}, warnings: [] };
    const { buildDocument } = await import('./engine');
    return mapResult(buildDocument(v.str('kind') as DocKind, (k) => v.str(k), v.str('style') as DocStyle, tr), (text) => ({ text }));
  },
});
