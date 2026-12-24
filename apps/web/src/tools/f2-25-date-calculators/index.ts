import { ok } from '@/core/contracts';
import { defineSchemaTool, mapResult, type FieldDef } from '@/core/schema/schemaTool';
import type { EpochUnit } from './engine';

export const f225aTool = defineSchemaTool({
  id: 'F2-25A', slug: 'calculadora-sla', category: 'time-calc', phase: 2,
  title: ['Calculadora de SLA', 'SLA calculator'],
  description: ['Convierte un porcentaje de disponibilidad en tiempo de caída permitido, o al revés.', 'Converts an availability percentage to allowed downtime, or the reverse.'],
  keywords: ['sla', 'disponibilidad', 'uptime', 'downtime', '99.9'],
  icon: 'Activity',
  fields: [
    { key: 'goal', kind: 'select', label: ['Quiero calcular', 'Calculate'], options: [['downtime', ['Caída permitida', 'Allowed downtime']], ['percent', ['Porcentaje logrado', 'Achieved percentage']]] },
    { key: 'percent', kind: 'number', label: ['Disponibilidad (%)', 'Availability (%)'], default: '99.9', showIf: (v) => v.str('goal') === 'downtime' },
    { key: 'down', kind: 'number', label: ['Caída (minutos)', 'Downtime (minutes)'], default: '45', showIf: (v) => v.str('goal') === 'percent' },
    { key: 'days', kind: 'number', label: ['Periodo (días)', 'Period (days)'], default: '30', help: ['Usa los días reales del mes o 365 para un año.', 'Use the real days in the month, or 365 for a year.'] },
    { key: 'hours', kind: 'number', label: ['Horas de servicio por día', 'Service hours per day'], default: '24' },
  ],
  sample: () => ({ percent: '99.95' }),
  run: async (v, { tr }) => {
    const [e, { formatDuration }] = await Promise.all([import('./engine'), import('@/tools/f2-23-transfer-calculator/engine')]);
    const hours = v.num('hours');
    const period = hours > 0 && hours <= 24 ? v.num('days') * hours * 3600 : NaN;
    if (v.str('goal') === 'percent') return mapResult(e.slaAchieved(v.num('down') * 60, period, tr), (p) => ({ stats: [[tr('Disponibilidad', 'Availability'), `${p.toFixed(4)}%`] as const] }));
    return mapResult(e.slaDowntime(v.num('percent'), period, tr), (r) => ({
      stats: [[tr('Caída permitida', 'Allowed downtime'), r.allowed === 0 ? '0 s' : formatDuration(r.allowed, tr)] as const, [tr('Tiempo disponible requerido', 'Required uptime'), r.required === 0 ? '0 s' : formatDuration(r.required, tr)] as const],
    }));
  },
});

const calendar: FieldDef[] = [
  { key: 'weekend', kind: 'select', label: ['Descanso semanal', 'Weekend'], options: [['0,6', ['Sábado y domingo', 'Saturday and Sunday']], ['0', ['Solo domingo', 'Sunday only']], ['5,6', ['Viernes y sábado', 'Friday and Saturday']], ['', ['Sin descanso', 'None']]] },
  { key: 'holidays', kind: 'textarea', rows: 5, label: ['Días inhábiles (opcional)', 'Holidays (optional)'], placeholder: '2026-05-01 Día del Trabajo', help: ['Uno por línea, AAAA-MM-DD. Agrega los de tu país o empresa.', 'One per line, YYYY-MM-DD. Add those for your country or company.'] },
];

export const f225bTool = defineSchemaTool({
  id: 'F2-25B', slug: 'dias-habiles', category: 'time-calc', phase: 2,
  title: ['Fechas y días hábiles', 'Dates and business days'],
  description: ['Cuenta días hábiles entre fechas o suma días hábiles, con tus propios días inhábiles.', 'Counts business days between dates or adds business days, using your own holidays.'],
  keywords: ['dias habiles', 'business days', 'fechas', 'plazo', 'vencimiento', 'inhabiles'],
  icon: 'CalendarDays', required: ['from'],
  fields: [
    { key: 'goal', kind: 'select', label: ['Quiero', 'I want to'], options: [['count', ['Contar días entre fechas', 'Count days between dates']], ['add', ['Sumar o restar días hábiles', 'Add or subtract business days']]] },
    { key: 'from', kind: 'date', label: ['Fecha inicial', 'Start date'] },
    { key: 'to', kind: 'date', label: ['Fecha final', 'End date'], showIf: (v) => v.str('goal') === 'count' },
    { key: 'include', kind: 'checkbox', label: ['Contar también el día inicial', 'Also count the start day'], default: true, showIf: (v) => v.str('goal') === 'count' },
    { key: 'days', kind: 'number', label: ['Días hábiles', 'Business days'], default: '10', showIf: (v) => v.str('goal') === 'add' },
    ...calendar,
  ],
  sample: () => ({ from: '2026-04-27', to: '2026-05-08', holidays: '2026-05-01 Día del Trabajo' }),
  run: async (v, { tr }) => {
    const e = await import('./engine');
    const cal = e.parseCalendar(v.str('weekend'), v.str('holidays'), tr);
    if (!cal.ok) return cal;
    if (v.str('goal') === 'add') return mapResult(e.addBusinessDays(v.str('from'), v.num('days'), cal.data, tr), (d) => ({ stats: [[tr('Fecha resultante', 'Resulting date'), d] as const] }));
    return mapResult(e.countDays(v.str('from'), v.str('to'), v.bool('include'), cal.data, tr), (r) => ({
      stats: [[tr('Días hábiles', 'Business days'), String(r.business)] as const, [tr('Días naturales', 'Calendar days'), String(r.calendar)] as const, [tr('Descanso semanal', 'Weekend days'), String(r.weekend)] as const, [tr('Inhábiles', 'Holidays'), String(r.holidays)] as const],
    }));
  },
});

export const f225cTool = defineSchemaTool({
  id: 'F2-25C', slug: 'unix-timestamp', category: 'time-calc', phase: 2,
  title: ['Unix Timestamp', 'Unix timestamp'],
  description: ['Convierte entre timestamp y fecha, indicando si son segundos o milisegundos.', 'Converts between timestamp and date, stating whether it is seconds or milliseconds.'],
  keywords: ['unix', 'timestamp', 'epoch', 'segundos', 'milisegundos'],
  icon: 'Clock', required: ['value'],
  fields: [
    { key: 'mode', kind: 'select', label: ['Conversión', 'Conversion'], options: [['s', ['Segundos a fecha', 'Seconds to date']], ['ms', ['Milisegundos a fecha', 'Milliseconds to date']], ['date', ['Fecha a timestamp', 'Date to timestamp']]] },
    { key: 'value', kind: 'text', label: ['Valor', 'Value'], placeholder: '1767225600' },
  ],
  sample: () => ({ value: '1767225600' }),
  run: async (v, { tr }) => {
    const e = await import('./engine');
    if (v.str('mode') === 'date') return mapResult(e.isoToEpoch(v.str('value'), tr), (r) => ({ stats: [[tr('Segundos', 'Seconds'), r.s] as const, [tr('Milisegundos', 'Milliseconds'), r.ms] as const] }));
    return mapResult(e.epochToIso(v.str('value'), v.str('mode') as EpochUnit, tr), (d) => ({ stats: [['UTC', d] as const] }));
  },
});

export const f225dTool = defineSchemaTool({
  id: 'F2-25D', slug: 'calculadora-intervalos', category: 'time-calc', phase: 2,
  title: ['Calculadora de intervalos', 'Interval calculator'],
  description: ['Calcula el tiempo exacto entre dos fechas y horas.', 'Calculates the exact time between two dates and times.'],
  keywords: ['intervalo', 'diferencia', 'fechas', 'horas', 'edad', 'duracion'],
  icon: 'Timer', required: ['a', 'b'],
  fields: [{ key: 'a', kind: 'datetime', label: ['Desde', 'From'] }, { key: 'b', kind: 'datetime', label: ['Hasta', 'To'] }],
  sample: () => ({ a: '2026-01-31T08:00', b: '2026-03-15T17:45' }),
  run: async (v, { tr, locale }) => {
    const { intervalBetween } = await import('./engine');
    const res = intervalBetween(v.str('a'), v.str('b'), tr);
    if (!res.ok) return res;
    const r = res.data;
    const n = (x: number) => x.toLocaleString(locale, { maximumFractionDigits: 2 });
    return ok({
      stats: [
        [tr('Desglose', 'Breakdown'), tr(`${r.years} años, ${r.months} meses, ${r.days} días, ${r.hours} h, ${r.minutes} min, ${r.seconds} s`, `${r.years} years, ${r.months} months, ${r.days} days, ${r.hours} h, ${r.minutes} min, ${r.seconds} s`)] as const,
        [tr('Total en días', 'Total days'), n(r.totalSeconds / 86400)] as const, [tr('Total en horas', 'Total hours'), n(r.totalSeconds / 3600)] as const,
        [tr('Total en minutos', 'Total minutes'), n(r.totalSeconds / 60)] as const, [tr('Total en segundos', 'Total seconds'), n(r.totalSeconds)] as const,
      ],
    }, res.warnings);
  },
});
