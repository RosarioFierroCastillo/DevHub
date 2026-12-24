// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { addBusinessDays, countDays, epochToIso, intervalBetween, isoToEpoch, parseCalendar, slaAchieved, slaDowntime } from './engine';

const cal = (h = '') => {
  const c = parseCalendar('0,6', h);
  if (!c.ok) throw new Error(c.message);
  return c.data;
};

describe('F2-25 date calculators', () => {
  it('converts SLA both ways', () => {
    const d = slaDowntime(99.9, 30 * 86400);
    expect(d.ok && d.data.allowed).toBeCloseTo(2592);
    expect(slaAchieved(2592, 30 * 86400)).toMatchObject({ data: expect.closeTo(99.9, 9) });
    expect(slaDowntime(101, 1).ok).toBe(false);
    expect(slaAchieved(10, 5).ok).toBe(false);
    expect(slaDowntime(99, NaN).ok).toBe(false);
  });
  it('counts business days with holidays, without counting weekend holidays twice', () => {
    expect(countDays('2026-04-27', '2026-05-08', true, cal('2026-05-01 x\n2026-05-02'))).toMatchObject({ data: { calendar: 12, business: 9, weekend: 2, holidays: 1 } });
    expect(countDays('2026-05-04', '2026-05-04', false, cal())).toMatchObject({ data: { calendar: 0 } });
    expect(countDays('2026-05-04', '2026-05-01', true, cal()).ok).toBe(false);
    expect(parseCalendar('', '2026-02-30').ok).toBe(false);
  });
  it('adds and subtracts business days', () => {
    expect(addBusinessDays('2026-04-30', 1, cal('2026-05-01'))).toMatchObject({ data: '2026-05-04' });
    expect(addBusinessDays('2026-05-04', -1, cal('2026-05-01'))).toMatchObject({ data: '2026-04-30' });
    expect(addBusinessDays('2026-05-02', 0, cal())).toMatchObject({ data: '2026-05-02' });
    expect(addBusinessDays('2026-05-02', 0.5, cal()).ok).toBe(false);
  });
  it('keeps epoch units explicit and round-trips', () => {
    expect(epochToIso('1767225600', 's')).toMatchObject({ data: '2026-01-01T00:00:00.000Z', warnings: [] });
    expect(epochToIso('1767225600', 'ms')).toMatchObject({ warnings: [expect.any(String)] });
    expect(epochToIso('1767225600000', 's')).toMatchObject({ warnings: [expect.any(String)] });
    expect(epochToIso('-1', 's')).toMatchObject({ data: '1969-12-31T23:59:59.000Z' });
    expect(isoToEpoch('2025-12-31T18:00:00-06:00')).toMatchObject({ data: { s: '1767225600' }, warnings: [] });
    for (const bad of ['', 'x', '1e5', '99999999999999999']) expect(epochToIso(bad, 's').ok).toBe(false);
    expect(isoToEpoch('2026-02-30').ok).toBe(false);
  });
  it('calculates calendar intervals clamping month ends', () => {
    expect(intervalBetween('2026-01-31T08:00', '2026-03-15T17:45')).toMatchObject({ data: { years: 0, months: 1, days: 15, hours: 9, minutes: 45 } });
    expect(intervalBetween('2024-02-29', '2025-02-28')).toMatchObject({ data: { years: 1, months: 0, days: 0 } });
    expect(intervalBetween('2025-01-01', '2024-01-01')).toMatchObject({ data: { totalSeconds: 366 * 86400 } });
  });
});
