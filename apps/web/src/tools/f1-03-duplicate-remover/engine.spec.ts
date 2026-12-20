import { describe, expect, it } from 'vitest';
import { DEFAULT_DUPLICATE_REMOVER_OPTIONS, removeDuplicates } from './engine';

describe('F1-03 Duplicate Remover Engine', () => {
  it('defaults modifyOutputWhitespace to false and NEVER modifies leading/trailing spaces unless authorized', () => {
    expect(DEFAULT_DUPLICATE_REMOVER_OPTIONS.modifyOutputWhitespace).toBe(false);

    const input = ['  alpha  ', 'alpha', '\tbeta   ', '   gamma\t'].join('\n');
    const res = removeDuplicates(input, {
      trimForComparison: true,
      modifyOutputWhitespace: false,
      keep: 'first',
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.keptLines).toEqual(['  alpha  ', '\tbeta   ', '   gamma\t']);
    expect(res.data.outputText).toBe('  alpha  \n\tbeta   \n   gamma\t');
    expect(res.data.stats.originalLineCount).toBe(4);
    expect(res.data.stats.uniqueLineCount).toBe(3);
    expect(res.data.stats.removedDuplicateCount).toBe(1);
    expect(res.data.removedItems).toEqual([{ lineNumber: 2, line: 'alpha' }]);

    const trimmedAuthorized = removeDuplicates(input, {
      trimForComparison: true,
      modifyOutputWhitespace: true,
      keep: 'first',
    });
    expect(trimmedAuthorized.ok).toBe(true);
    if (trimmedAuthorized.ok) {
      expect(trimmedAuthorized.data.keptLines).toEqual(['alpha', 'beta', 'gamma']);
    }
  });

  it('supports keeping first vs last occurrence accurately while preserving exact spacing', () => {
    const input = ['  item-1', 'ITEM-1  ', 'item-2', '  ITEM-1\t'].join('\n');

    const keepFirst = removeDuplicates(input, {
      keep: 'first',
      caseSensitive: false,
      trimForComparison: true,
      modifyOutputWhitespace: false,
    });
    expect(keepFirst.ok).toBe(true);
    if (keepFirst.ok) {
      expect(keepFirst.data.keptLines).toEqual(['  item-1', 'item-2']);
      expect(keepFirst.data.stats.removedDuplicateCount).toBe(2);
    }

    const keepLast = removeDuplicates(input, {
      keep: 'last',
      caseSensitive: false,
      trimForComparison: true,
      modifyOutputWhitespace: false,
    });
    expect(keepLast.ok).toBe(true);
    if (keepLast.ok) {
      expect(keepLast.data.keptLines).toEqual(['item-2', '  ITEM-1\t']);
      expect(keepLast.data.stats.removedDuplicateCount).toBe(2);
    }
  });

  it('deduplicates tabular rows by composite key columns and preserves header row', () => {
    const csv = [
      'id,department,status',
      '101,"Sales, North",pending',
      '102,"Ops",active',
      '101,"Sales, North",approved',
      '101,"Sales, South",open',
    ].join('\n');

    const res = removeDuplicates(csv, {
      mode: 'tabular',
      columnDelimiter: 'comma',
      hasHeader: true,
      keyColumns: [1, 2],
      keep: 'last',
      modifyOutputWhitespace: false,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.headerLine).toBe('id,department,status');
    expect(res.data.keptLines).toEqual([
      '102,"Ops",active',
      '101,"Sales, North",approved',
      '101,"Sales, South",open',
    ]);
    expect(res.data.stats).toEqual({
      originalLineCount: 4,
      evaluatedLineCount: 4,
      uniqueLineCount: 3,
      removedDuplicateCount: 1,
      ignoredEmptyCount: 0,
      hasHeaderRow: true,
    });
  });

  it('validates invalid key columns and handles sorting, empty lines, and Unicode', () => {
    const badCols = removeDuplicates('a\tb\n1\t2', {
      mode: 'tabular',
      keyColumns: [],
    });
    expect(badCols.ok).toBe(false);
    if (!badCols.ok) {
      expect(badCols.code).toBe('INVALID_KEY_COLUMNS');
    }

    const unicodeSorted = removeDuplicates('Zürich\n\nMéxico\nZürich\n   \nÁvila', {
      ignoreEmptyLines: true,
      trimForComparison: true,
      sortOrder: 'asc',
    });
    expect(unicodeSorted.ok).toBe(true);
    if (unicodeSorted.ok) {
      expect(unicodeSorted.data.stats.originalLineCount).toBe(6);
      expect(unicodeSorted.data.stats.ignoredEmptyCount).toBe(2);
      expect(unicodeSorted.data.stats.uniqueLineCount).toBe(3);
      expect(unicodeSorted.data.stats.removedDuplicateCount).toBe(1);
    }
  });
});
