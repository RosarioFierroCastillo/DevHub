import { fail, ok, type ToolResult } from '@/core/contracts';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { parseLocalDate } from '@/tools/f2-03-sql-dates-where/engine';

const DAY = 86_400_000;
export const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function slaDowntime(percent: number, periodSeconds: number, tr: Tr = ES): ToolResult<{ allowed: number; required: number }> {
  if (!(percent >= 0 && percent <= 100)) return fail('PERCENT', tr('El porcentaje va de 0 a 100.', 'Percentage ranges from 0 to 100.'));
  if (!(periodSeconds > 0)) return fail('PERIOD', tr('El periodo debe ser mayor que 0.', 'Period must be greater than 0.'));
  const allowed = (periodSeconds * (100 - percent)) / 100;
  return ok({ allowed, required: periodSeconds - allowed });
}

export function slaAchieved(downtimeSeconds: number, periodSeconds: number, tr: Tr = ES): ToolResult<number> {
  if (!(periodSeconds > 0) || !(downtimeSeconds >= 0) || downtimeSeconds > periodSeconds) return fail('DOWNTIME', tr('La caída debe estar entre 0 y la duración del periodo.', 'Downtime must be between 0 and the period length.'));
  return ok(100 * (1 - downtimeSeconds / periodSeconds));
}

export interface WorkCalendar {
  /** 0 = Sunday */
  weekend: Set<number>;
  holidays: Set<string>;
}

export function parseCalendar(weekend: string, holidays: string, tr: Tr = ES): ToolResult<WorkCalendar> {
  const days = new Set<number>();
  for (const x of weekend.split(',').filter(Boolean)) days.add(Number(x));
  const set = new Set<string>();
  for (const line of holidays.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean)) {
    const d = parseLocalDate(line.split(/\s/)[0]!);
    if (!d) return fail('HOLIDAY', tr(`Día inhábil no válido: '${line}'. Usa AAAA-MM-DD.`, `Invalid holiday: '${line}'. Use YYYY-MM-DD.`));
    set.add(iso(d.getTime()));
  }
  return ok({ weekend: days, holidays: set });
}

export const isWorkday = (ms: number, c: WorkCalendar) => !c.weekend.has(new Date(ms).getUTCDay()) && !c.holidays.has(iso(ms));
const MAX_SPAN = 366 * 200;

export interface DayCount {
  calendar: number;
  business: number;
  weekend: number;
  holidays: number;
}

/** Counts [from, to], or (from, to] when the start day is excluded */
export function countDays(fromText: string, toText: string, includeStart: boolean, c: WorkCalendar, tr: Tr = ES): ToolResult<DayCount> {
  const from = parseLocalDate(fromText);
  const to = parseLocalDate(toText);
  if (!from || !to) return fail('DATE', tr('Indica dos fechas válidas.', 'Enter two valid dates.'));
  if (to < from) return fail('ORDER', tr('La fecha final es anterior a la inicial.', 'End date precedes start date.'));
  if ((to.getTime() - from.getTime()) / DAY > MAX_SPAN) return fail('SPAN', tr('El periodo máximo es de 200 años.', 'The maximum period is 200 years.'));
  const r: DayCount = { calendar: 0, business: 0, weekend: 0, holidays: 0 };
  for (let t = from.getTime() + (includeStart ? 0 : DAY); t <= to.getTime(); t += DAY) {
    r.calendar++;
    if (c.weekend.has(new Date(t).getUTCDay())) r.weekend++;
    else if (c.holidays.has(iso(t))) r.holidays++;
    else r.business++;
  }
  return ok(r);
}

export function addBusinessDays(fromText: string, days: number, c: WorkCalendar, tr: Tr = ES): ToolResult<string> {
  const from = parseLocalDate(fromText);
  if (!from) return fail('DATE', tr('Indica una fecha válida.', 'Enter a valid date.'));
  if (!Number.isInteger(days) || Math.abs(days) > 50_000) return fail('DAYS', tr('Los días deben ser un entero de -50,000 a 50,000.', 'Days must be an integer from -50,000 to 50,000.'));
  if (c.weekend.size >= 7) return fail('CALENDAR', tr('El calendario no tiene días hábiles.', 'The calendar has no business days.'));
  let t = from.getTime();
  for (let left = Math.abs(days); left > 0; ) {
    t += Math.sign(days) * DAY;
    if (isWorkday(t, c)) left--;
  }
  return ok(iso(t));
}

export type EpochUnit = 's' | 'ms';

export function epochToIso(text: string, unit: EpochUnit, tr: Tr = ES): ToolResult<string> {
  const s = text.trim();
  if (!/^-?\d{1,16}(\.\d{1,3})?$/.test(s)) return fail('EPOCH', tr('El timestamp debe ser un número.', 'The timestamp must be a number.'));
  const ms = Math.round(Number(s) * (unit === 's' ? 1000 : 1));
  if (Math.abs(ms) > 8.64e15) return fail('EPOCH', tr('El timestamp está fuera del rango de fechas. ¿Elegiste la unidad correcta?', 'The timestamp is outside the date range. Is the unit correct?'));
  const year = new Date(ms).getUTCFullYear();
  return ok(new Date(ms).toISOString(), year < 1971 || year > 2200 ? [tr(`El resultado cae en el año ${year}: comprueba si son segundos o milisegundos.`, `The result falls in year ${year}: check whether it is seconds or milliseconds.`)] : []);
}

/** Requires an explicit offset, or treats the text as UTC and says so */
export function isoToEpoch(text: string, tr: Tr = ES): ToolResult<{ s: string; ms: string }> {
  const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(?::(\d{2})(\.\d{1,3})?)?)?\s*(Z|[+-]\d{2}:\d{2})?$/i.exec(text.trim());
  if (!m || !parseLocalDate(`${m[1]}T${m[2] ?? '00:00'}:${m[3] ?? '00'}`)) return fail('DATE', tr('Usa una fecha como 2026-01-31T10:30:00-06:00.', 'Use a date like 2026-01-31T10:30:00-06:00.'));
  const ms = Date.parse(`${m[1]}T${m[2] ?? '00:00'}:${m[3] ?? '00'}${m[4] ?? ''}${(m[5] ?? 'Z').toUpperCase()}`);
  if (Number.isNaN(ms)) return fail('DATE', tr('La fecha o el desfase no son válidos.', 'The date or offset is not valid.'));
  return ok({ s: String(ms / 1000), ms: String(ms) }, m[5] ? [] : [tr('Sin desfase horario: se interpretó como UTC.', 'No offset: interpreted as UTC.')]);
}

export interface Interval {
  totalSeconds: number;
  years: number;
  months: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function addMonthsClamped(ms: number, months: number): number {
  const d = new Date(ms);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d.getTime();
}

export function intervalBetween(aText: string, bText: string, tr: Tr = ES): ToolResult<Interval> {
  const a = parseLocalDate(aText);
  const b = parseLocalDate(bText);
  if (!a || !b) return fail('DATE', tr('Indica dos fechas válidas.', 'Enter two valid dates.'));
  const from = Math.min(a.getTime(), b.getTime());
  const to = Math.max(a.getTime(), b.getTime());
  let months = (new Date(to).getUTCFullYear() - new Date(from).getUTCFullYear()) * 12 + new Date(to).getUTCMonth() - new Date(from).getUTCMonth();
  if (addMonthsClamped(from, months) > to) months--;
  let rest = (to - addMonthsClamped(from, months)) / 1000;
  const take = (n: number) => {
    const q = Math.floor(rest / n);
    rest -= q * n;
    return q;
  };
  return ok({ totalSeconds: (to - from) / 1000, years: Math.floor(months / 12), months: months % 12, days: take(86400), hours: take(3600), minutes: take(60), seconds: rest }, [
    ...(a > b ? [tr('La primera fecha es posterior; se muestra la diferencia sin signo.', 'The first date is later; the unsigned difference is shown.')] : []),
    tr('No considera cambios de horario: ambas fechas se toman en la misma zona.', 'Daylight saving is not considered: both dates are taken in the same zone.'),
  ]);
}
