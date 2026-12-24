import type { SqlDialect } from '@/core/contracts';
import { defineSchemaTool, mapResult, type FieldDef } from '@/core/schema/schemaTool';
import type { DateRange } from './engine';

const dialect: FieldDef = {
  key: 'dialect', kind: 'select', label: ['Motor', 'Engine'],
  options: [['postgresql', ['PostgreSQL', 'PostgreSQL']], ['sqlserver', ['SQL Server', 'SQL Server']]],
};

export const f203aTool = defineSchemaTool({
  id: 'F2-03A',
  slug: 'fechas-sql',
  category: 'sql-data',
  phase: 2,
  title: ['Fechas SQL', 'SQL dates'],
  description: ['Genera literales de fecha seguros y rangos por día, mes, año o periodo.', 'Generates safe date literals and day, month, year or custom ranges.'],
  keywords: ['fecha', 'date', 'timestamp', 'rango', 'sql', 'between'],
  icon: 'CalendarRange',
  required: ['from'],
  fields: [
    dialect,
    { key: 'column', kind: 'text', label: ['Columna', 'Column'], default: 'fecha' },
    { key: 'range', kind: 'select', label: ['Rango', 'Range'], options: [['day', ['Día completo', 'Whole day']], ['month', ['Mes completo', 'Whole month']], ['year', ['Año completo', 'Whole year']], ['between', ['Entre dos fechas', 'Between two dates']], ['instant', ['Momento exacto', 'Exact instant']]] },
    { key: 'from', kind: 'datetime', label: ['Fecha', 'Date'] },
    { key: 'to', kind: 'datetime', label: ['Fecha final', 'End date'], showIf: (v) => v.str('range') === 'between' },
  ],
  sample: () => ({ range: 'month', from: '2026-02-10T08:30', column: 'pedidos.creado' }),
  run: async (v, { tr }) => {
    const { generateSqlDates } = await import('./engine');
    return mapResult(
      generateSqlDates({ dialect: v.str('dialect') as SqlDialect, column: v.str('column'), range: v.str('range') as DateRange, from: v.str('from'), to: v.str('to') }, tr),
      (rows) => ({ text: rows.map(([k, sql]) => `-- ${k}\n${sql}`).join('\n\n') })
    );
  },
});

const connector = [['AND', ['Y (AND)', 'AND']], ['OR', ['O (OR)', 'OR']]] as const;

export const f203bTool = defineSchemaTool({
  id: 'F2-03B',
  slug: 'generador-where',
  category: 'sql-data',
  phase: 2,
  title: ['Generador de WHERE', 'WHERE clause builder'],
  description: ['Construye condiciones con operadores permitidos, paréntesis y valores escapados. No ejecuta nada.', 'Builds conditions with allowed operators, parentheses and escaped values. Nothing is executed.'],
  keywords: ['where', 'filtro', 'condicion', 'like', 'in', 'between', 'sql'],
  icon: 'Filter',
  required: ['conditions'],
  fileName: 'where.sql',
  fields: [
    dialect,
    { key: 'inner', kind: 'select', label: ['Dentro de cada grupo', 'Inside each group'], options: connector, default: 'AND' },
    { key: 'outer', kind: 'select', label: ['Entre grupos', 'Between groups'], options: connector, default: 'AND' },
    { key: 'conditions', kind: 'textarea', label: ['Condiciones', 'Conditions'],
      help: ['Una por línea: columna | operador | valor. Una línea vacía inicia otro grupo entre paréntesis. Usa "00123" para forzar texto.', 'One per line: column | operator | value. A blank line starts another parenthesized group. Use "00123" to force text.'] },
  ],
  sample: () => ({ inner: 'OR', conditions: "estado | = | Activo\nestado | = | En pausa\n\ntotal | BETWEEN | 100, 500\n\ncliente | CONTAINS | O'Neil 50%\n\nbaja | IS NULL" }),
  run: async (v, { tr }) => {
    const { generateWhere } = await import('./engine');
    return mapResult(
      generateWhere(v.str('conditions'), { dialect: v.str('dialect') as SqlDialect, inner: v.str('inner') as 'AND' | 'OR', outer: v.str('outer') as 'AND' | 'OR' }, tr),
      (text) => ({ text })
    );
  },
});
