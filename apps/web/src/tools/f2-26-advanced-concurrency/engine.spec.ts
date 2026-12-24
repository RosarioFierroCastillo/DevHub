// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { planCapacity } from './engine';

const week = new Set([1, 2, 3, 4, 5]);
const base = { items: 60, duration: 10, unit: 'min', scenarios: [1], start: '2026-01-02T09:00', opens: '09:00', closes: '18:00', breakMinutes: 60, workdays: week, performance: 100, rework: 0 } as const;

describe('F2-26 advanced concurrency', () => {
  it('spreads work over the schedule, break and weekend', () => {
    // 600 min on Friday 2026-01-02 with 480 useful minutes → 120 min on Monday
    expect(planCapacity(base)).toMatchObject({ data: [{ idealMinutes: 600, adjustedMinutes: 600, finish: '2026-01-05 11:00', workingDays: 2 }] });
    expect(planCapacity({ ...base, items: 48 })).toMatchObject({ data: [{ finish: '2026-01-02 18:00', workingDays: 1 }] });
    expect(planCapacity({ ...base, items: 25 })).toMatchObject({ data: [{ finish: '2026-01-02 14:10' }] });
  });
  it('separates ideal from adjusted and compares scenarios', () => {
    const r = planCapacity({ ...base, scenarios: [1, 2], performance: 50, rework: 10 });
    expect(r).toMatchObject({ data: [{ idealMinutes: 600, adjustedMinutes: 1320 }, { idealMinutes: 300, adjustedMinutes: 660 }] });
  });
  it('starts at the next valid window', () => {
    expect(planCapacity({ ...base, items: 1, start: '2026-01-03T22:00' })).toMatchObject({ data: [{ finish: '2026-01-05 09:10', workingDays: 1 }] });
    expect(planCapacity({ ...base, items: 1, start: '2026-01-02T23:00' })).toMatchObject({ data: [{ finish: '2026-01-05 09:10' }] });
    expect(planCapacity({ ...base, items: 144, opens: '00:00', closes: '24:00', breakMinutes: 0, start: '2026-01-05' })).toMatchObject({ data: [{ finish: '2026-01-06 00:00' }] });
  });
  it('rejects contradictory assumptions', () => {
    for (const bad of [{ closes: '08:00' }, { breakMinutes: 540 }, { workdays: new Set<number>() }, { performance: 0 }, { rework: -1 }, { scenarios: [] }, { scenarios: [0] }, { start: 'x' }, { items: 1e12 }]) {
      expect(planCapacity({ ...base, ...bad }).ok, JSON.stringify(bad)).toBe(false);
    }
  });
});
