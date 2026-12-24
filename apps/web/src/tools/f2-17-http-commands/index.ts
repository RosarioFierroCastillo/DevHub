import { ok } from '@/core/contracts';
import { defineSchemaTool, mapResult, type ToolValues } from '@/core/schema/schemaTool';
import { COMMANDS, type CommandParam } from './commands';

export const f217aTool = defineSchemaTool({
  id: 'F2-17A', slug: 'diccionario-http', category: 'ops-diagnostics', phase: 2,
  title: ['Diccionario de códigos HTTP', 'HTTP status dictionary'],
  description: ['Consulta qué significa cada código HTTP y qué revisar.', 'Look up what each HTTP status code means and what to check.'],
  keywords: ['http', 'status', 'error', '404', '500', '502', 'codigos'],
  icon: 'BookOpen',
  fields: [{ key: 'query', kind: 'text', label: ['Buscar código o texto', 'Search code or text'], placeholder: '404, 5xx, proxy', help: ['Usa 4xx o 5xx para ver una familia completa.', 'Use 4xx or 5xx to see a whole family.'] }],
  sample: () => ({ query: '5xx' }),
  run: async (v, { tr }) => {
    const [{ searchHttp }, { HTTP_CATALOG_VERSION }] = await Promise.all([import('./engine'), import('./catalog')]);
    return ok({
      stats: [[tr('Versión del catálogo', 'Catalog version'), HTTP_CATALOG_VERSION] as const],
      tables: [{ headers: [tr('Código', 'Code'), tr('Nombre', 'Name'), tr('Significado', 'Meaning')], rows: searchHttp(v.str('query')).map(([c, n, es, en]) => [String(c), n, tr(es, en)]) }],
    });
  },
});

const needs = (key: CommandParam['key'], kinds: CommandParam['kind'][]) => (v: ToolValues) =>
  COMMANDS.find((c) => c.id === v.str('command'))?.params.some((p) => p.key === key && kinds.includes(p.kind)) ?? false;

export const f217bTool = defineSchemaTool({
  id: 'F2-17B', slug: 'comandos-ampliados', category: 'ops-diagnostics', phase: 2,
  title: ['Comandos ampliados de Windows', 'Extended Windows commands'],
  description: ['Más plantillas de CMD, PowerShell y Robocopy, con advertencias. Solo genera texto.', 'More CMD, PowerShell and Robocopy templates, with warnings. It only generates text.'],
  keywords: ['cmd', 'powershell', 'robocopy', 'comandos', 'servicio', 'disco', 'respaldo'],
  icon: 'Terminal', fileName: 'comando.txt',
  fields: [
    { key: 'command', kind: 'select', label: ['Comando', 'Command'], options: COMMANDS.map((c) => [c.id, [`${c.title[0]} (${c.shell === 'cmd' ? 'CMD' : 'PowerShell'})`, `${c.title[1]} (${c.shell === 'cmd' ? 'CMD' : 'PowerShell'})`]] as const) },
    { key: 'a', kind: 'text', label: ['Carpeta, servicio o equipo', 'Folder, service or host'], showIf: needs('a', ['path', 'name', 'host']) },
    { key: 'b', kind: 'text', label: ['Destino', 'Destination'], showIf: needs('b', ['path']) },
    { key: 'n', kind: 'number', label: ['Cantidad, días, reintentos o puerto', 'Count, days, retries or port'], default: '10', showIf: needs('n', ['int']) },
  ],
  sample: () => ({ command: 'robocopy-mirror', a: 'C:\\Datos\\Reportes', b: 'D:\\Respaldo\\Reportes' }),
  run: async (v, { tr }) => {
    const { buildCommand } = await import('./engine');
    if (!v.str('a') && needs('a', ['path', 'name', 'host'])(v)) return ok({ stats: [[tr('Siguiente paso', 'Next step'), tr('Completa los datos del comando.', 'Fill in the command details.')] as const] });
    return mapResult(buildCommand(v.str('command'), { a: v.str('a'), b: v.str('b'), n: v.num('n') }, tr), (text) => ({ text }));
  },
});
