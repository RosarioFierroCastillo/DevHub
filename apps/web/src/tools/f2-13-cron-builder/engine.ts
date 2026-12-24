import { fail, ok, type ToolResult } from '@/core/contracts';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { inspectInstantInZone, isValidIanaTimeZone } from '@/tools/f1-15-timezone-converter/engine';

export type CronDialect = 'unix' | 'quartz';

interface DayRule {
  kind: 'last' | 'last-weekday' | 'nearest-weekday' | 'last-dow' | 'nth-dow';
  value: number;
  nth: number;
}
export interface CronSchedule {
  dialect: CronDialect;
  seconds: number[];
  minutes: number[];
  hours: number[];
  days: Set<number>;
  months: Set<number>;
  /** 0 = Sunday in both dialects after normalization */
  weekdays: Set<number>;
  years: Set<number> | null;
  dayRules: DayRule[];
  dayRestricted: boolean;
  weekdayRestricted: boolean;
}

const MONTHS = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
const DAYS = 'SUN MON TUE WED THU FRI SAT'.split(' ');

class CronError extends Error {}

function parseField(text: string, min: number, max: number, names: string[], base: number, label: string, tr: Tr): number[] {
  const bad = () => new CronError(tr(`Campo '${label}' no válido: ${text}`, `Invalid '${label}' field: ${text}`));
  const value = (s: string): number => {
    const named = names.indexOf(s.toUpperCase());
    if (named >= 0) return named + base;
    if (!/^\d{1,4}$/.test(s)) throw bad();
    const n = Number(s);
    if (n < min || n > max) throw bad();
    return n;
  };
  const out = new Set<number>();
  for (const part of text.split(',')) {
    const [range = '', stepText, extra] = part.split('/');
    if (extra !== undefined || (stepText !== undefined && !/^[1-9]\d{0,3}$/.test(stepText))) throw bad();
    const step = Number(stepText ?? 1);
    let from = min;
    let to = max;
    if (range !== '*') {
      const ends = range.split('-');
      if (ends.length > 2) throw bad();
      from = value(ends[0]!);
      to = ends.length === 2 ? value(ends[1]!) : stepText !== undefined ? max : from;
    }
    if (from <= to) for (let n = from; n <= to; n += step) out.add(n);
    // Quartz wraps ranges such as FRI-MON; Vixie cron does not
    else if (names === DAYS && base === 1) for (let n = from; n <= to + 7; n += step) out.add(((n - 1) % 7) + 1);
    else throw bad();
  }
  return [...out].sort((a, b) => a - b);
}

export function parseCron(expression: string, dialect: CronDialect, tr: Tr = ES): ToolResult<CronSchedule> {
  const parts = expression.trim().split(/\s+/);
  const quartz = dialect === 'quartz';
  if (quartz ? parts.length !== 6 && parts.length !== 7 : parts.length !== 5) {
    return fail('FIELDS', quartz
      ? tr('Quartz usa 6 o 7 campos: segundos minutos horas día mes día-semana [año].', 'Quartz uses 6 or 7 fields: seconds minutes hours day month weekday [year].')
      : tr('Unix usa 5 campos: minutos horas día mes día-semana.', 'Unix uses 5 fields: minutes hours day month weekday.'));
  }
  const [sec, min, hour, dom, mon, dow, year] = (quartz ? parts : ['0', ...parts]) as [string, string, string, string, string, string, string?];
  const dayRules: DayRule[] = [];
  try {
    if (quartz && (dom === '?') === (dow === '?')) {
      throw new CronError(tr("En Quartz, usa '?' en día del mes o en día de la semana, pero no en ambos.", "In Quartz, use '?' in either day-of-month or day-of-week, not both."));
    }
    const num = (s: string, a: number, b: number) => parseField(s, a, b, [], 0, s, tr);
    let days: number[] = [];
    let m: RegExpExecArray | null;
    if (!quartz || dom !== '?') {
      if (quartz && dom === 'L') dayRules.push({ kind: 'last', value: 0, nth: 0 });
      else if (quartz && dom === 'LW') dayRules.push({ kind: 'last-weekday', value: 0, nth: 0 });
      else if (quartz && (m = /^(\d{1,2})W$/.exec(dom))) dayRules.push({ kind: 'nearest-weekday', value: num(m[1]!, 1, 31)[0]!, nth: 0 });
      else days = parseField(dom, 1, 31, [], 0, tr('día del mes', 'day of month'), tr);
    }
    let weekdays: number[] = [];
    if (!quartz || dow !== '?') {
      const label = tr('día de la semana', 'day of week');
      const single = (s: string) => parseField(s, 1, 7, DAYS, 1, label, tr)[0]! - 1;
      if (quartz && (m = /^(\w+)#([1-5])$/.exec(dow))) dayRules.push({ kind: 'nth-dow', value: single(m[1]!), nth: Number(m[2]) });
      else if (quartz && (m = /^([1-7]|[A-Z]{3})L$/i.exec(dow))) dayRules.push({ kind: 'last-dow', value: single(m[1]!), nth: 0 });
      else if (quartz) weekdays = parseField(dow, 1, 7, DAYS, 1, label, tr).map((d) => d - 1);
      else weekdays = parseField(dow, 0, 7, DAYS, 0, label, tr).map((d) => d % 7);
    }
    return ok({
      dialect,
      seconds: parseField(sec, 0, 59, [], 0, tr('segundos', 'seconds'), tr),
      minutes: parseField(min, 0, 59, [], 0, tr('minutos', 'minutes'), tr),
      hours: parseField(hour, 0, 23, [], 0, tr('horas', 'hours'), tr),
      days: new Set(days),
      months: new Set(parseField(mon, 1, 12, MONTHS, 1, tr('mes', 'month'), tr)),
      weekdays: new Set(weekdays),
      years: year === undefined || year === '*' ? null : new Set(parseField(year, 1970, 2099, [], 0, tr('año', 'year'), tr)),
      dayRules,
      // Vixie cron treats a field as unrestricted only when it starts with *
      dayRestricted: quartz ? dom !== '?' : !dom.startsWith('*'),
      weekdayRestricted: quartz ? dow !== '?' : !dow.startsWith('*'),
    });
  } catch (err) {
    if (err instanceof CronError) return fail('FIELD', err.message);
    throw err;
  }
}

function matchesDay(s: CronSchedule, y: number, mo: number, d: number): boolean {
  if (!s.months.has(mo) || (s.years && !s.years.has(y))) return false;
  const dow = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const weekdayNear = (target: number): number => {
    const w = new Date(Date.UTC(y, mo - 1, target)).getUTCDay();
    if (w === 6) return target === 1 ? 3 : target - 1;
    if (w === 0) return target === last ? target - 2 : target + 1;
    return target;
  };
  for (const r of s.dayRules) {
    if (r.kind === 'last') return d === last;
    if (r.kind === 'last-weekday') return d === weekdayNear(last);
    if (r.kind === 'nearest-weekday') return r.value <= last && d === weekdayNear(r.value);
    if (r.kind === 'last-dow') return dow === r.value && d + 7 > last;
    return dow === r.value && Math.ceil(d / 7) === r.nth;
  }
  const dayOk = s.days.has(d);
  const dowOk = s.weekdays.has(dow);
  if (s.dialect === 'quartz') return s.dayRestricted ? dayOk : dowOk;
  // Unix: when both are restricted, either one is enough
  return s.dayRestricted && s.weekdayRestricted ? dayOk || dowOk : dayOk && dowOk;
}

/** Resolves a wall-clock time; null when it falls in a DST gap. Ambiguous times use the first occurrence. */
export function wallToEpoch(wallUtc: number, zone: string): number | null {
  const offsets = [wallUtc - 86_400_000, wallUtc + 86_400_000].map((t) => inspectInstantInZone(t, zone).offsetMs);
  const candidates = [...new Set(offsets)].map((o) => wallUtc - o).filter((t) => t + inspectInstantInZone(t, zone).offsetMs === wallUtc);
  return candidates.length ? Math.min(...candidates) : null;
}

export interface CronRuns {
  runs: Array<{ utc: string; local: string }>;
  skippedByDst: number;
}

export function nextRuns(s: CronSchedule, fromMs: number, zone: string, count: number, tr: Tr = ES): ToolResult<CronRuns> {
  if (!isValidIanaTimeZone(zone)) return fail('ZONE', tr('La zona horaria no es válida.', 'The time zone is not valid.'));
  if (!Number.isFinite(fromMs)) return fail('REFERENCE', tr('La fecha de referencia no es válida.', 'The reference date is not valid.'));
  if (!Number.isInteger(count) || count < 1 || count > 100) return fail('COUNT', tr('Muestra entre 1 y 100 ejecuciones.', 'Show between 1 and 100 runs.'));
  const { wall } = inspectInstantInZone(fromMs, zone);
  const runs: CronRuns['runs'] = [];
  let skippedByDst = 0;
  let day = Date.UTC(wall.year, wall.month - 1, wall.day);
  const dayEnd = day + 366 * 28 * 86_400_000; // covers a full leap/weekday cycle
  for (; day <= dayEnd && runs.length < count; day += 86_400_000) {
    const d = new Date(day);
    if (!matchesDay(s, d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())) continue;
    outer: for (const h of s.hours) {
      for (const m of s.minutes) {
        // Skips whole minutes already in the past to avoid needless zone lookups
        if (day + (h * 60 + m + 1) * 60_000 + 14 * 3_600_000 < fromMs) continue;
        for (const sec of s.seconds) {
          const wallUtc = day + ((h * 60 + m) * 60 + sec) * 1000;
          const t = wallToEpoch(wallUtc, zone);
          if (t === null) {
            skippedByDst++;
            continue;
          }
          if (t <= fromMs) continue;
          const local = new Date(wallUtc).toISOString().slice(0, 19).replace('T', ' ');
          runs.push({ utc: new Date(t).toISOString().slice(0, 19) + 'Z', local });
          if (runs.length >= count) break outer;
        }
      }
    }
  }
  if (runs.length === 0) return fail('NEVER', tr('La expresión no tiene ejecuciones futuras.', 'The expression has no future runs.'));
  return ok({ runs, skippedByDst }, [
    ...(skippedByDst ? [tr(`${skippedByDst} hora(s) no existen por el cambio de horario y se omitieron; algunos sistemas las ejecutan después.`, `${skippedByDst} time(s) do not exist due to daylight saving and were skipped; some systems run them later.`)] : []),
    tr('En horas repetidas por cambio de horario se muestra la primera. Confirma el comportamiento de tu programador.', 'For times repeated by daylight saving, the first one is shown. Check how your scheduler behaves.'),
  ]);
}

export type CronPreset = 'custom' | 'minutes' | 'hourly' | 'daily' | 'weekly' | 'monthly';

export function buildCron(p: { preset: CronPreset; every: number; time: string; weekday: string; day: number }, dialect: CronDialect, tr: Tr = ES): ToolResult<string> {
  const q = dialect === 'quartz';
  const t = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(p.time.trim());
  if (!t) return fail('TIME', tr('La hora debe tener el formato HH:MM.', 'Time must be HH:MM.'));
  const [h, m] = [Number(t[1]), Number(t[2])];
  const make = (min: string, hour: string, dom: string, dow: string) =>
    q ? `0 ${min} ${hour} ${dow !== '*' ? '?' : dom} * ${dow !== '*' ? dow : '?'}` : `${min} ${hour} ${dom} * ${dow}`;
  if (p.preset === 'minutes') {
    if (!Number.isInteger(p.every) || p.every < 1 || p.every > 59) return fail('EVERY', tr('El intervalo va de 1 a 59 minutos.', 'The interval ranges from 1 to 59 minutes.'));
    return ok(make(`*/${p.every}`, '*', '*', '*'), 60 % p.every ? [tr(`60 no es múltiplo de ${p.every}: el último intervalo de cada hora será más corto.`, `60 is not a multiple of ${p.every}: the last interval of each hour is shorter.`)] : []);
  }
  if (p.preset === 'hourly') return ok(make(String(m), '*', '*', '*'));
  if (p.preset === 'daily') return ok(make(String(m), String(h), '*', '*'));
  if (p.preset === 'weekly') return ok(make(String(m), String(h), '*', p.weekday));
  if (!Number.isInteger(p.day) || p.day < 1 || p.day > 31) return fail('DAY', tr('El día va de 1 a 31.', 'Day ranges from 1 to 31.'));
  return ok(make(String(m), String(h), String(p.day), '*'), p.day > 28 ? [tr('Los meses que no tienen ese día se omiten.', 'Months without that day are skipped.')] : []);
}

/** Text only; nothing is registered or executed */
export function schedulerText(expression: string, dialect: CronDialect, command: string, zone: string, tr: Tr = ES): ToolResult<string> {
  if (/[\r\n]/.test(command)) return fail('COMMAND', tr('El comando debe ocupar una sola línea.', 'The command must be a single line.'));
  if (dialect === 'quartz') {
    return ok(`CronScheduleBuilder.cronSchedule(${JSON.stringify(expression)})\n    .inTimeZone(TimeZone.getTimeZone(${JSON.stringify(zone)}))`);
  }
  // cron turns an unescaped % into a newline
  return ok(`CRON_TZ=${zone}\n${expression} ${command.trim().replace(/(?<!\\)%/g, '\\%') || '/ruta/al/script.sh'}`, [
    tr('CRON_TZ solo funciona en algunas versiones de cron (por ejemplo, cronie).', 'CRON_TZ only works in some cron versions (for example, cronie).'),
  ]);
}
