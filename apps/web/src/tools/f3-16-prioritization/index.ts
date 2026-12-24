import { defineSchemaTool, mapResult } from '@/core/schema/schemaTool';

const FORMATS = [['markdown', ['Markdown', 'Markdown']], ['csv', ['CSV', 'CSV']]] as const;
/** Labels only; the items live with the engine */
const TEMPLATES = [['', ['Solo mis puntos', 'Only my items']], ['deploy', ['Publicar una versión', 'Release a version']], ['server', ['Preparar un servidor', 'Set up a server']], ['review', ['Revisar código', 'Review code']], ['incident', ['Atender un incidente', 'Handle an incident']]] as const;

export const f316aTool = defineSchemaTool({
  id: 'F3-16A', slug: 'matriz-priorizacion', category: 'time-calc', phase: 3,
  title: ['Matriz de priorización', 'Prioritization matrix'],
  description: ['Ordena opciones con los criterios y pesos que tú decides.', 'Ranks options using the criteria and weights you choose.'],
  keywords: ['prioridad', 'decision', 'ponderacion', 'peso', 'matriz', 'ranking', 'priorizar'],
  icon: 'Scale', required: ['criteria', 'options'], fileName: 'prioridades.txt',
  fields: [
    { key: 'criteria', kind: 'textarea', label: ['Criterios (Nombre; peso; mayor o menor)', 'Criteria (Name; weight; higher or lower)'], rows: 4, help: ['Usa "menor" cuando un número bajo es mejor, como el costo.', 'Use "lower" when a low number is better, such as cost.'] },
    { key: 'options', kind: 'textarea', label: ['Opciones (tabla con encabezados)', 'Options (table with headers)'], rows: 7, upload: '.csv,.tsv,.txt' },
    { key: 'min', kind: 'number', label: ['Mínimo de la escala', 'Scale minimum'], default: '1' },
    { key: 'max', kind: 'number', label: ['Máximo de la escala', 'Scale maximum'], default: '5' },
    { key: 'format', kind: 'select', label: ['Exportar como', 'Export as'], options: FORMATS },
  ],
  sample: () => ({ criteria: 'Impacto; 50; mayor\nUrgencia; 30; mayor\nEsfuerzo; 20; menor', options: 'Opción,Impacto,Urgencia,Esfuerzo\nRenovar certificados,4,5,1\nNuevo reporte,3,2,3\nMigrar servidor,5,3,5' }),
  run: async (v, { tr }) => {
    const [{ prioritize }, { markdownTable, toCsv }] = await Promise.all([import('./engine'), import('@/core/text/export')]);
    return mapResult(prioritize(v.str('criteria'), v.str('options'), { min: v.num('min'), max: v.num('max') }, tr), ({ criteria, ranking }) => {
      const headers = ['#', tr('Opción', 'Option'), tr('Puntaje (0 a 100)', 'Score (0 to 100)'), ...criteria.map((c) => c.name)];
      const rows = ranking.map((r) => [String(r.position), r.name, `${r.score.toFixed(2)}${r.tied ? ' *' : ''}`, ...r.values.map(String)]);
      return { tables: [{ headers, rows }], text: v.str('format') === 'csv' ? toCsv([headers, ...rows]) : markdownTable(headers, rows) };
    });
  },
});

export const f316bTool = defineSchemaTool({
  id: 'F3-16B', slug: 'listas-verificacion', category: 'text-code', phase: 3,
  title: ['Listas de verificación', 'Checklists'],
  description: ['Arma una lista desde una plantilla o con tus puntos, revisa el avance y expórtala.', 'Build a list from a template or your own items, check progress and export it.'],
  keywords: ['checklist', 'lista', 'verificacion', 'tareas', 'despliegue', 'plantilla'],
  icon: 'ClipboardCheck', fileName: 'lista.txt',
  fields: [
    { key: 'template', kind: 'select', label: ['Plantilla', 'Template'], options: TEMPLATES },
    { key: 'skip', kind: 'text', label: ['Quitar puntos de la plantilla (números)', 'Remove template items (numbers)'], placeholder: '2, 5', showIf: (v) => v.str('template') !== '' },
    { key: 'items', kind: 'textarea', label: ['Tus puntos (uno por línea)', 'Your items (one per line)'], rows: 10, upload: '.md,.txt', help: ['Empieza con "x " lo que ya está hecho y con "# " cada sección.', 'Start finished items with "x " and each section with "# ".'] },
    { key: 'format', kind: 'select', label: ['Exportar como', 'Export as'], options: FORMATS },
  ],
  sample: () => ({ template: 'deploy', skip: '5', items: '# Antes de empezar\nx Avisar a soporte\nx Confirmar horario\nProbar el acceso remoto' }),
  run: async (v, { tr }) => {
    if (!v.str('template') && !v.str('items').trim()) return { ok: true, data: {}, warnings: [] };
    const [{ checklistTemplate, parseChecklist }, { toCsv }] = await Promise.all([import('./engine'), import('@/core/text/export')]);
    const skip = new Set((v.str('skip').match(/\d+/g) ?? []).map(Number));
    // Line 0 is the template title
    const base = checklistTemplate(v.str('template'), tr).split('\n').filter((_, i) => i === 0 || !skip.has(i)).join('\n');
    return mapResult(parseChecklist(`${v.str('items')}\n${base}`, tr), (items) => {
      const done = items.filter((i) => i.done).length;
      const headers = ['#', tr('Sección', 'Section'), tr('Punto', 'Item'), tr('Estado', 'Status')];
      const rows = items.map((i, n) => [String(n + 1), i.group, i.text, i.done ? tr('Hecho', 'Done') : tr('Pendiente', 'Pending')]);
      const groups = [...new Set(items.map((i) => i.group))];
      const md = groups.map((g) => [...(g ? [`## ${g}`, ''] : []), ...items.filter((i) => i.group === g).map((i) => `- [${i.done ? 'x' : ' '}] ${i.text}`)].join('\n')).join('\n\n');
      return { stats: [[tr('Avance', 'Progress'), `${done} / ${items.length} (${Math.floor((done / items.length) * 100)}%)`] as const], tables: [{ headers, rows }], text: v.str('format') === 'csv' ? toCsv([headers, ...rows]) : md };
    });
  },
});
