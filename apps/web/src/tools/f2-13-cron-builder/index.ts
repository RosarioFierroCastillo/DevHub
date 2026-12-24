import { ok } from '@/core/contracts';
import { defineSchemaTool } from '@/core/schema/schemaTool';
import type { CronDialect, CronPreset } from './engine';

export const f213Tool = defineSchemaTool({
  id: 'F2-13', slug: 'cron-builder', category: 'ops-diagnostics', phase: 2,
  title: ['Generador de expresiones cron', 'Cron expression builder'],
  description: ['Crea o revisa expresiones cron de Unix y Quartz, y calcula sus próximas ejecuciones por zona horaria.', 'Builds or checks Unix and Quartz cron expressions and calculates upcoming runs by time zone.'],
  keywords: ['cron', 'crontab', 'quartz', 'tareas programadas', 'scheduler', 'schedule'],
  icon: 'CalendarClock', fileName: 'cron.txt',
  fields: [
    { key: 'dialect', kind: 'select', label: ['Tipo de cron', 'Cron dialect'], options: [['unix', ['Unix (5 campos)', 'Unix (5 fields)']], ['quartz', ['Quartz (6 o 7 campos)', 'Quartz (6 or 7 fields)']]] },
    { key: 'preset', kind: 'select', label: ['Frecuencia', 'Frequency'], default: 'daily', options: [['minutes', ['Cada N minutos', 'Every N minutes']], ['hourly', ['Cada hora', 'Hourly']], ['daily', ['Diario', 'Daily']], ['weekly', ['Semanal', 'Weekly']], ['monthly', ['Mensual', 'Monthly']], ['custom', ['Escribir expresión', 'Write expression']]] },
    { key: 'expression', kind: 'text', label: ['Expresión', 'Expression'], default: '*/15 9-18 * * 1-5', showIf: (v) => v.str('preset') === 'custom' },
    { key: 'every', kind: 'number', label: ['Minutos', 'Minutes'], default: '15', showIf: (v) => v.str('preset') === 'minutes' },
    { key: 'time', kind: 'text', label: ['Hora (HH:MM)', 'Time (HH:MM)'], default: '02:30', showIf: (v) => !['custom', 'minutes'].includes(v.str('preset')) },
    { key: 'weekday', kind: 'select', label: ['Día de la semana', 'Weekday'], showIf: (v) => v.str('preset') === 'weekly', options: [['MON', ['Lunes', 'Monday']], ['TUE', ['Martes', 'Tuesday']], ['WED', ['Miércoles', 'Wednesday']], ['THU', ['Jueves', 'Thursday']], ['FRI', ['Viernes', 'Friday']], ['SAT', ['Sábado', 'Saturday']], ['SUN', ['Domingo', 'Sunday']]] },
    { key: 'day', kind: 'number', label: ['Día del mes', 'Day of month'], default: '1', showIf: (v) => v.str('preset') === 'monthly' },
    { key: 'zone', kind: 'text', label: ['Zona horaria', 'Time zone'], default: 'America/Mexico_City' },
    { key: 'reference', kind: 'datetime', label: ['Calcular desde (UTC)', 'Calculate from (UTC)'], help: ['Vacío usa la hora actual.', 'Empty uses the current time.'] },
    { key: 'count', kind: 'number', label: ['Ejecuciones a mostrar', 'Runs to show'], default: '10' },
    { key: 'command', kind: 'text', label: ['Comando (solo texto)', 'Command (text only)'], placeholder: '/opt/app/respaldo.sh', showIf: (v) => v.str('dialect') === 'unix' },
  ],
  sample: () => ({ preset: 'weekly', weekday: 'MON', time: '02:30', reference: '2026-01-01T00:00', command: '/opt/app/respaldo.sh $(date +%F)' }),
  run: async (v, { tr }) => {
    const e = await import('./engine');
    const dialect = v.str('dialect') as CronDialect;
    const preset = v.str('preset') as CronPreset;
    const built = preset === 'custom' ? ok(v.str('expression').trim()) : e.buildCron({ preset, every: v.num('every'), time: preset === 'minutes' ? '00:00' : v.str('time'), weekday: v.str('weekday'), day: v.num('day') }, dialect, tr);
    if (!built.ok) return built;
    const parsed = e.parseCron(built.data, dialect, tr);
    if (!parsed.ok) return parsed;
    const ref = v.str('reference');
    const zone = v.str('zone').trim();
    const runs = e.nextRuns(parsed.data, ref ? Date.parse(`${ref}Z`) : Date.now(), zone, v.num('count'), tr);
    if (!runs.ok) return runs;
    const text = e.schedulerText(built.data, dialect, v.str('command'), zone, tr);
    if (!text.ok) return text;
    return ok({
      stats: [[tr('Expresión', 'Expression'), built.data] as const],
      tables: [{ title: tr('Próximas ejecuciones', 'Upcoming runs'), headers: [tr('Hora local', 'Local time'), 'UTC'], rows: runs.data.runs.map((r) => [r.local, r.utc]) }],
      text: text.data,
    }, [...built.warnings, ...runs.warnings, ...text.warnings]);
  },
});
