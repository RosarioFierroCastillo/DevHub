// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { buildCron, nextRuns, parseCron, schedulerText, type CronDialect } from './engine';

const runs = (expr: string, from: string, n = 3, dialect: CronDialect = 'unix', zone = 'UTC') => {
  const p = parseCron(expr, dialect);
  if (!p.ok) throw new Error(p.message);
  const r = nextRuns(p.data, Date.parse(from), zone, n);
  if (!r.ok) throw new Error(r.message);
  return r.data.runs.map((x) => x.utc.slice(0, 19));
};

describe('F2-13 cron', () => {
  it('computes Unix runs strictly after the reference', () => {
    expect(runs('*/15 9-10 * * 1-5', '2026-01-02T10:45:00Z')).toEqual(['2026-01-05T09:00:00', '2026-01-05T09:15:00', '2026-01-05T09:30:00']);
    expect(runs('0 0 29 2 *', '2026-01-01T00:00:00Z', 2)).toEqual(['2028-02-29T00:00:00', '2032-02-29T00:00:00']);
  });
  it('applies the Unix either-day rule and Sunday as 0 or 7', () => {
    expect(runs('0 0 13 * FRI', '2026-01-01T00:00:00Z')).toEqual(['2026-01-02T00:00:00', '2026-01-09T00:00:00', '2026-01-13T00:00:00']);
    expect(runs('0 0 * * 7', '2026-01-01T00:00:00Z', 1)).toEqual(runs('0 0 * * 0', '2026-01-01T00:00:00Z', 1));
  });
  it('numbers Quartz weekdays from Sunday=1 and supports L, W and #', () => {
    expect(runs('0 0 12 ? * 2', '2026-01-01T00:00:00Z', 1, 'quartz')).toEqual(['2026-01-05T12:00:00']);
    expect(runs('0 0 0 L * ?', '2026-02-01T00:00:00Z', 1, 'quartz')).toEqual(['2026-02-28T00:00:00']);
    expect(runs('0 0 0 LW 2 ?', '2026-02-01T00:00:00Z', 1, 'quartz')).toEqual(['2026-02-27T00:00:00']);
    expect(runs('0 0 0 1W 8 ?', '2026-07-01T00:00:00Z', 1, 'quartz')).toEqual(['2026-08-03T00:00:00']);
    expect(runs('0 0 0 ? * 6#3', '2026-01-01T00:00:00Z', 1, 'quartz')).toEqual(['2026-01-16T00:00:00']);
    expect(runs('0 0 0 ? * 6L', '2026-01-01T00:00:00Z', 1, 'quartz')).toEqual(['2026-01-30T00:00:00']);
  });
  it('skips DST gaps and uses the first repeated hour', () => {
    const p = parseCron('30 2 * * *', 'unix');
    if (!p.ok) throw new Error();
    const r = nextRuns(p.data, Date.parse('2026-03-07T08:00:00Z'), 'America/New_York', 1);
    expect(r).toMatchObject({ ok: true, data: { skippedByDst: 1, runs: [{ utc: '2026-03-09T06:30:00Z' }] } });
    expect(runs('30 1 1 11 *', '2026-10-30T00:00:00Z', 1, 'unix', 'America/New_York')).toEqual(['2026-11-01T05:30:00']);
  });
  it('keeps dialects separate and rejects invalid expressions', () => {
    for (const bad of ['* * * *', '60 * * * *', '* * * * 8', '5-1 * * * *', '*/0 * * * *', '* * L * *', '* * * * ?']) expect(parseCron(bad, 'unix').ok, bad).toBe(false);
    for (const bad of ['* * * * *', '0 0 0 1 * 1', '0 0 0 ? * ?', '0 0 0 ? * 0']) expect(parseCron(bad, 'quartz').ok, bad).toBe(false);
    const never = parseCron('0 0 31 2 *', 'unix');
    expect(never.ok && nextRuns(never.data, 0, 'UTC', 1).ok).toBe(false);
    expect(never.ok && nextRuns(never.data, 0, 'Marte/Base', 1).ok).toBe(false);
  });
  it('builds valid presets for both dialects and escapes %', () => {
    for (const d of ['unix', 'quartz'] as const) {
      for (const preset of ['minutes', 'hourly', 'daily', 'weekly', 'monthly'] as const) {
        const b = buildCron({ preset, every: 7, time: '23:05', weekday: 'SUN', day: 31 }, d);
        expect(b.ok && parseCron(b.data, d).ok).toBe(true);
      }
    }
    expect(schedulerText('* * * * *', 'unix', 'date +%F', 'UTC')).toMatchObject({ data: 'CRON_TZ=UTC\n* * * * * date +\\%F' });
    expect(schedulerText('* * * * *', 'unix', 'a\nb', 'UTC').ok).toBe(false);
  });
});
