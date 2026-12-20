import { describe, expect, it } from 'vitest';
import { parseTabularText } from '@/core/tabular/tabularImporter';
import { buildAutoColumnMappings, compareTables } from './engine';
import { F117_SAMPLE_TABLE_A, F117_SAMPLE_TABLE_B } from './samples';

describe('F1-17 Table Comparator Engine', () => {
  it('classifies added, removed, modified, unchanged, and isolates duplicate key conflicts without arbitrary cross-join', () => {
    const a = parseTabularText(F117_SAMPLE_TABLE_A, { hasHeader: true });
    const b = parseTabularText(F117_SAMPLE_TABLE_B, { hasHeader: true });
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;

    const mappings = buildAutoColumnMappings(a.data, b.data);
    const res = compareTables(a.data, b.data, {
      mappings,
      trimWhitespace: true,
      caseSensitive: true,
      numericEquivalence: true,
      treatEmptyEqualsNull: true,
      safeSpreadsheetExport: true,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.unchangedCount).toBe(1); // P-100
    expect(res.data.modified.map((m) => m.keyDisplay)).toEqual(['codigo=P-200']);
    expect(res.data.modified[0]?.changes[0]).toEqual({
      column: 'stock',
      valueA: '8',
      valueB: '15',
    });
    expect(res.data.removed.map((r) => r.keyDisplay)).toEqual(['codigo=P-300']);
    expect(res.data.added.map((n) => n.keyDisplay)).toEqual(['codigo=P-400']);
    expect(res.data.keyConflicts.map((k) => k.keyDisplay)).toEqual(['codigo=P-999']);
  });
});
