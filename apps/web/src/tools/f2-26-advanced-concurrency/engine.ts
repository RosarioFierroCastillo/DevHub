import { fail, ok, type ToolResult } from '@/core/contracts';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { calculateThroughput, type DurationUnit } from '@/tools/f1-12-throughput-calculator/engine';
import { parseLocalDate } from '@/tools/f2-03-sql-dates-where/engine';

export interface CapacityInput {
  items: number;
  duration: number;
  unit: DurationUnit;
  scenarios: readonly number[];
  start: string;
  opens: string;
  closes: string;
  breakMinutes: number;
  /** 0 = Sunday */
  workdays: ReadonlySet<number>;
  /** Real speed compared with the ideal, 1–100 */
  performance: number;
  /** Percent of items that must be processed again */
  rework: number;
}
export interface Scenario {
  workers: number;
  idealMinutes: number;
  adjustedMinutes: number;
  finish: string;
  workingDays: number;
}

const DAY = 86_400_000;
const minutesOf = (s: string): number | null => {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$|^24:00$/.exec(s.trim());
  return !m ? null : m[1] ? Number(m[1]) * 60 + Number(m[2]) : 1440;
};

/**
 * Ideal: ceil(N/W) x duration, running nonstop (F1-12).
 * Adjusted: adds rework, divides by performance and only advances inside the daily window.
 * The break is modelled at the middle of the window.
 */
export function planCapacity(i: CapacityInput, tr: Tr = ES): ToolResult<Scenario[]> {
  const start = parseLocalDate(i.start);
  const opens = minutesOf(i.opens);
  const closes = minutesOf(i.closes);
  if (!start) return fail('START', tr('Indica una fecha de inicio válida.', 'Enter a valid start date.'));
  if (opens === null || closes === null || closes <= opens) return fail('WINDOW', tr('El horario debe ser HH:MM y terminar después de iniciar, el mismo día.', 'Hours must be HH:MM and end after they start, on the same day.'));
  if (!(i.breakMinutes >= 0 && i.breakMinutes < closes - opens)) return fail('BREAK', tr('La pausa debe ser menor que el horario.', 'The break must be shorter than the working window.'));
  if (i.workdays.size === 0) return fail('DAYS', tr('Elige al menos un día de operación.', 'Choose at least one working day.'));
  if (!(i.performance >= 1 && i.performance <= 100)) return fail('PERFORMANCE', tr('El rendimiento va de 1 a 100%.', 'Performance ranges from 1 to 100%.'));
  if (!(i.rework >= 0 && i.rework <= 100)) return fail('REWORK', tr('El reproceso va de 0 a 100%.', 'Rework ranges from 0 to 100%.'));
  if (i.scenarios.length === 0 || i.scenarios.length > 20) return fail('SCENARIOS', tr('Compara entre 1 y 20 escenarios.', 'Compare between 1 and 20 scenarios.'));

  const breakStart = opens + (closes - opens - i.breakMinutes) / 2;
  const segments = i.breakMinutes > 0 ? [[opens, breakStart], [breakStart + i.breakMinutes, closes]] as const : [[opens, closes]] as const;
  const out: Scenario[] = [];
  for (const workers of i.scenarios) {
    const ideal = calculateThroughput({ itemCount: i.items, durationPerItem: i.duration, unit: i.unit, workers });
    if (!ideal.ok) return ideal;
    const items = Math.ceil(Number((i.items * (1 + i.rework / 100)).toFixed(6)));
    const real = calculateThroughput({ itemCount: items, durationPerItem: i.duration, unit: i.unit, workers });
    if (!real.ok) return real;
    const adjustedMinutes = real.data.totalMinutes / (i.performance / 100);
    let left = adjustedMinutes;
    let day = Math.floor(start.getTime() / DAY) * DAY;
    const firstMinute = (start.getTime() - day) / 60_000;
    let finish = NaN;
    let workingDays = 0;
    for (let n = 0; n < 36_600 && Number.isNaN(finish); n++, day += DAY) {
      if (!i.workdays.has(new Date(day).getUTCDay())) continue;
      let used = false;
      for (const [a, b] of segments) {
        const from = n === 0 ? Math.max(a, firstMinute) : a;
        if (from >= b) continue;
        used = true;
        if (left <= b - from + 1e-9) {
          finish = day + (from + left) * 60_000;
          break;
        }
        left -= b - from;
      }
      if (used) workingDays++;
    }
    if (Number.isNaN(finish)) return fail('TOO_LONG', tr('El trabajo tardaría más de 100 años; revisa los datos.', 'The work would take more than 100 years; check the data.'));
    out.push({ workers, idealMinutes: ideal.data.totalMinutes, adjustedMinutes, finish: new Date(Math.ceil(finish / 60_000 - 1e-6) * 60_000).toISOString().slice(0, 16).replace('T', ' '), workingDays });
  }
  return ok(out, [tr('El tiempo ideal supone operación continua y perfecta. El ajustado usa tus supuestos; no incluye esperas por red, bloqueos ni días inhábiles.', 'Ideal time assumes continuous perfect operation. Adjusted time uses your assumptions; it excludes network waits, locks and holidays.')]);
}
