// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { calculateTransfer, formatDuration } from './engine';

const base = { goal: 'time', size: 1, sizeUnit: 'GB', rate: 8, rateUnit: 'Mb', seconds: 0, efficiency: 100 } as const;

describe('F2-23 transfer calculator', () => {
  it('separates bits from bytes and SI from IEC', () => {
    expect(calculateTransfer(base)).toMatchObject({ data: { seconds: 1000 } });
    expect(calculateTransfer({ ...base, rateUnit: 'MB' })).toMatchObject({ data: { seconds: 125 } });
    expect(calculateTransfer({ ...base, sizeUnit: 'GiB' })).toMatchObject({ data: { seconds: 1073.741824 } });
    expect(calculateTransfer({ ...base, efficiency: 50 })).toMatchObject({ data: { seconds: 2000 } });
  });
  it('solves for rate and size consistently', () => {
    const r = calculateTransfer({ ...base, goal: 'rate', seconds: 1000, efficiency: 80 });
    expect(r.ok && r.data.nominalRate).toBeCloseTo(1e7);
    const s = calculateTransfer({ ...base, goal: 'size', seconds: 1000 });
    expect(s.ok && s.data.sizeBits).toBe(8e9);
  });
  it('rejects zero, negative, missing and invalid efficiency', () => {
    for (const bad of [{ size: 0 }, { size: NaN }, { rate: -1 }, { efficiency: 0 }, { efficiency: 101 }, { goal: 'rate' as const }]) expect(calculateTransfer({ ...base, ...bad }).ok).toBe(false);
  });
  it('formats durations', () => {
    expect(formatDuration(90061)).toBe('1 d 1 h 1 min 1 s');
    expect(formatDuration(0.25)).toBe('250 ms');
  });
});
