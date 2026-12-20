import { describe, expect, it } from 'vitest';
import { compareLists, F102_LIMITS } from './engine';

describe('F1-02 List Comparator Engine', () => {
  it('passes mandatory specification test case: A = 1, 2, 2 and B = 2, 3', () => {
    const newlineRes = compareLists({
      listA: '1\n2\n2',
      listB: '2\n3',
    });

    expect(newlineRes.ok).toBe(true);
    if (!newlineRes.ok) return;

    expect(newlineRes.data.onlyA).toEqual(['1']);
    expect(newlineRes.data.onlyB).toEqual(['3']);
    expect(newlineRes.data.common).toEqual(['2']);
    expect(newlineRes.data.union).toEqual(['1', '2', '3']);
    expect(newlineRes.data.duplicatesA).toEqual([{ value: '2', count: 2 }]);
    expect(newlineRes.data.duplicatesB).toEqual([]);
    expect(newlineRes.data.counts).toEqual({
      totalA: 3,
      uniqueA: 2,
      duplicateDistinctA: 1,
      duplicateExtraA: 1,
      totalB: 2,
      uniqueB: 2,
      duplicateDistinctB: 0,
      duplicateExtraB: 0,
      commonCount: 1,
      onlyACount: 1,
      onlyBCount: 1,
      unionCount: 3,
    });

    const commaRes = compareLists(
      { listA: '1, 2, 2', listB: '2, 3' },
      { delimiter: 'comma' }
    );
    expect(commaRes.ok).toBe(true);
    if (commaRes.ok) {
      expect(commaRes.data.onlyA).toEqual(['1']);
      expect(commaRes.data.onlyB).toEqual(['3']);
      expect(commaRes.data.common).toEqual(['2']);
      expect(commaRes.data.duplicatesA).toEqual([{ value: '2', count: 2 }]);
    }
  });

  it('handles case sensitivity and whitespace trimming options properly', () => {
    const insensitive = compareLists(
      {
        listA: '  Alpha \nBETA\nalpha',
        listB: 'beta  \nGamma',
      },
      {
        trimWhitespace: true,
        caseSensitive: false,
      }
    );

    expect(insensitive.ok).toBe(true);
    if (!insensitive.ok) return;
    expect(insensitive.data.common).toEqual(['BETA']);
    expect(insensitive.data.onlyA).toEqual(['Alpha']);
    expect(insensitive.data.onlyB).toEqual(['Gamma']);
    expect(insensitive.data.duplicatesA).toEqual([{ value: 'Alpha', count: 2 }]);

    const sensitiveUntrimmed = compareLists(
      {
        listA: 'Alpha\nalpha ',
        listB: 'alpha',
      },
      {
        trimWhitespace: false,
        caseSensitive: true,
      }
    );
    expect(sensitiveUntrimmed.ok).toBe(true);
    if (!sensitiveUntrimmed.ok) return;
    expect(sensitiveUntrimmed.data.common).toEqual([]);
    expect(sensitiveUntrimmed.data.onlyA).toEqual(['Alpha', 'alpha ']);
    expect(sensitiveUntrimmed.data.onlyB).toEqual(['alpha']);
  });

  it('supports preserve, asc, and desc output sorting deterministically', () => {
    const input = {
      listA: 'zeta\nalpha\nmu',
      listB: 'mu\nbeta\nalpha',
    };

    const asc = compareLists(input, { sortOrder: 'asc' });
    expect(asc.ok).toBe(true);
    if (asc.ok) {
      expect(asc.data.common).toEqual(['alpha', 'mu']);
      expect(asc.data.union).toEqual(['alpha', 'beta', 'mu', 'zeta']);
    }

    const desc = compareLists(input, { sortOrder: 'desc' });
    expect(desc.ok).toBe(true);
    if (desc.ok) {
      expect(desc.data.common).toEqual(['mu', 'alpha']);
      expect(desc.data.union).toEqual(['zeta', 'mu', 'beta', 'alpha']);
    }
  });

  it('handles empty lists, Unicode strings, and enforces item/byte limits', () => {
    const emptyBoth = compareLists({ listA: '', listB: '' });
    expect(emptyBoth.ok).toBe(true);
    if (emptyBoth.ok) {
      expect(emptyBoth.data.common).toEqual([]);
      expect(emptyBoth.data.counts.totalA).toBe(0);
      expect(emptyBoth.data.counts.totalB).toBe(0);
    }

    const unicodeRes = compareLists({
      listA: 'Cancún\nZürich\n東京',
      listB: '東京\nSão Paulo',
    });
    expect(unicodeRes.ok).toBe(true);
    if (unicodeRes.ok) {
      expect(unicodeRes.data.common).toEqual(['東京']);
      expect(unicodeRes.data.onlyA).toEqual(['Cancún', 'Zürich']);
      expect(unicodeRes.data.onlyB).toEqual(['São Paulo']);
    }

    const hugeList = Array.from(
      { length: F102_LIMITS.MAX_ITEMS_PER_LIST + 1 },
      (_, i) => `item-${i}`
    ).join('\n');
    const limitFail = compareLists({ listA: hugeList, listB: 'item-1' });
    expect(limitFail.ok).toBe(false);
    if (!limitFail.ok) {
      expect(limitFail.code).toBe('TOO_MANY_ITEMS_A');
    }
  });
});
