import { describe, expect, it } from 'vitest';
import { calculateThroughput } from './engine';

describe('F1-12 Throughput & Concurrency Calculator Engine', () => {
  it('computes mandatory specification acceptance vectors: 5000 x 20 min with W=1 -> 100000 min and W=10 -> 10000 min', () => {
    const w1 = calculateThroughput({
      itemCount: 5000,
      durationPerItem: 20,
      unit: 'min',
      workers: 1,
    });
    expect(w1.ok).toBe(true);
    if (w1.ok) {
      expect(w1.data.totalDurationInUnit).toBe(100_000);
      expect(w1.data.waves).toBe(5000);
    }

    const w10 = calculateThroughput({
      itemCount: 5000,
      durationPerItem: 20,
      unit: 'min',
      workers: 10,
    });
    expect(w10.ok).toBe(true);
    if (w10.ok) {
      expect(w10.data.totalDurationInUnit).toBe(10_000);
      expect(w10.data.waves).toBe(500);
    }
  });

  it('applies discrete indivisible ceil(N / W) * duration formula on non-divisible batches', () => {
    const res = calculateThroughput({
      itemCount: 11,
      durationPerItem: 5,
      unit: 'min',
      workers: 10,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.waves).toBe(2);
      expect(res.data.totalDurationInUnit).toBe(10);
      expect(res.data.workerUtilizationPercent).toBeCloseTo(55, 5);
    }
  });

  it('rejects non-integer, zero, or negative workers and invalid durations', () => {
    expect(
      calculateThroughput({ itemCount: 100, durationPerItem: 5, unit: 's', workers: 0 }).ok
    ).toBe(false);
    expect(
      calculateThroughput({ itemCount: 100, durationPerItem: 5, unit: 's', workers: -2 }).ok
    ).toBe(false);
    expect(
      calculateThroughput({ itemCount: 100, durationPerItem: 5, unit: 's', workers: 2.5 }).ok
    ).toBe(false);
    expect(
      calculateThroughput({ itemCount: 100, durationPerItem: 0, unit: 's', workers: 2 }).ok
    ).toBe(false);
  });
});
