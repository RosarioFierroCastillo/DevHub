// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { projectStorage } from './engine';

const base = { initial: 100, model: 'linear', growth: 10, months: 12, compression: 2, fullBackups: 2, incrementals: 10, changeRate: 5 } as const;

describe('F2-24 storage calculator', () => {
  it('projects linear and compound growth with retention', () => {
    const l = projectStorage(base);
    expect(l.ok && l.data[12]).toEqual({ month: 12, data: 220, backups: 275, total: 495 });
    const c = projectStorage({ ...base, model: 'compound', months: 2 });
    expect(c.ok && c.data[2]!.data).toBeCloseTo(121);
  });
  it('supports zero growth and no backups', () => {
    const r = projectStorage({ ...base, growth: 0, fullBackups: 0, incrementals: 0 });
    expect(r.ok && r.data[12]!.total).toBe(100);
  });
  it('rejects invalid assumptions', () => {
    for (const bad of [{ initial: 0 }, { growth: -1 }, { months: 1.5 }, { months: 241 }, { compression: 0.5 }, { changeRate: 101 }, { fullBackups: NaN }]) expect(projectStorage({ ...base, ...bad }).ok).toBe(false);
  });
});
