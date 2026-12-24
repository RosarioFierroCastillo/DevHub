import { defineSchemaTool, mapResult } from '@/core/schema/schemaTool';
import type { ErrorArea } from './catalog';

const AREAS: ErrorArea[] = ['SQL Server', 'PostgreSQL', 'IIS', '.NET', 'Windows', 'Linux'];

export const f309Tool = defineSchemaTool({
  id: 'F3-09', slug: 'analizador-errores', category: 'ops-diagnostics', phase: 3,
  title: ['Analizador de errores', 'Error analyzer'],
  description: ['Reconoce errores de SQL, IIS, .NET, Windows y Linux, y sugiere causas y pasos con referencias.', 'Recognizes SQL, IIS, .NET, Windows and Linux errors, and suggests causes and steps with references.'],
  keywords: ['error', 'excepcion', 'diagnostico', 'codigo', 'stack trace', '0x80070005', '18456', '500.19'],
  icon: 'Stethoscope', required: ['text'], fileName: 'diagnostico.txt',
  fields: [
    { key: 'area', kind: 'select', label: ['Origen', 'Source'], options: [['all', ['Todos', 'All']], ...AREAS.map((a) => [a, [a, a]] as const)] },
    { key: 'text', kind: 'textarea', label: ['Mensaje de error o log', 'Error message or log'], upload: '.txt,.log' },
  ],
  sample: () => ({ text: 'Msg 1205, Level 13, State 51, Line 1\nTransaction (Process ID 52) was deadlocked on lock resources with another process and has been chosen as the deadlock victim.\nSystem.NullReferenceException: Object reference not set to an instance of an object.\n   at Tienda.Pedidos.Calcular() in Pedidos.cs:line 42' }),
  run: async (v, { tr }) => {
    const [{ analyzeErrors }, { ERROR_CATALOG_VERSION, ERROR_RULES }] = await Promise.all([import('./engine'), import('./catalog')]);
    const certainty = { 3: tr('Código o mensaje específico', 'Specific code or message'), 2: tr('Mensaje característico', 'Characteristic message'), 1: tr('Código genérico', 'Generic code') };
    return mapResult(analyzeErrors(v.str('text'), v.str('area') as ErrorArea | 'all', tr), (list) => ({
      stats: [
        [tr('Resultado', 'Result'), list.length ? tr(`${list.length} error(es) reconocido(s)`, `${list.length} error(s) recognized`) : tr('No identificado', 'Not identified')] as const,
        [tr('Catálogo', 'Catalog'), tr(`Versión ${ERROR_CATALOG_VERSION}, ${ERROR_RULES.length} reglas`, `Version ${ERROR_CATALOG_VERSION}, ${ERROR_RULES.length} rules`)] as const,
      ],
      tables: list.map(({ rule, line, count, evidence }) => ({
        title: `${rule.area}: ${tr(...rule.title)}`,
        headers: [tr('Dato', 'Field'), tr('Detalle', 'Detail')],
        rows: [
          [tr('Posibles causas', 'Possible causes'), tr(...rule.causes)],
          [tr('Qué verificar', 'What to check'), tr(...rule.steps)],
          [tr('Encontrado en', 'Found at'), tr(`Línea ${line} (${count} vez/veces): ${evidence}`, `Line ${line} (${count} time(s)): ${evidence}`)],
          [tr('Regla', 'Rule'), `${rule.id}, ${certainty[rule.priority]}`],
          [tr('Referencia', 'Reference'), rule.ref],
        ],
      })),
    }));
  },
});
