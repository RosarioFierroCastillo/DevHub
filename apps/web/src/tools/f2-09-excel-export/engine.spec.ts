// @vitest-environment node
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readSafeXlsx } from '@/core/tabular/xlsxReader';
import { safeSheetNames } from '@/core/tabular/xlsxWriter';
import { csvToExcel, isSafeExcelNumber, jsonToExcel } from './engine';

const base = { sheetName: 'Datos', fileName: 'x', types: 'auto' as const };

describe('F2-09 Excel export', () => {
  it('round-trips CSV through the reader without formulas', () => {
    const r = csvToExcel('codigo,valor\n007,=1+1\n12345678901234567,2.5', { ...base, hasHeader: true });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(readSafeXlsx(r.data.bytes).sheets.Datos).toEqual([['codigo', 'valor'], ['007', '=1+1'], ['12345678901234567', '2.5']]);
    const parts = unzipSync(r.data.bytes);
    expect(Object.keys(parts)).toEqual(expect.arrayContaining(['[Content_Types].xml', '_rels/.rels', 'xl/styles.xml']));
    expect(strFromU8(parts['xl/worksheets/sheet1.xml']!)).not.toContain('<f>');
  });
  it('creates a sheet per array, flattens objects and keeps types', () => {
    const r = jsonToExcel('{"a":[{"x":{"y":1},"ok":true}],"b":[{"z":"&<"}]}', { ...base, flatten: true });
    if (!r.ok) throw new Error(r.message);
    const wb = readSafeXlsx(r.data.bytes);
    expect(wb.sheetNames).toEqual(['a', 'b']);
    expect(wb.sheets.a?.[0]).toEqual(['x.y', 'ok']);
    expect(wb.sheets.b).toEqual([['z'], ['&<']]);
  });
  it('rejects unrepresentable numbers, scalars and oversized cells', () => {
    expect(jsonToExcel('[{"a":12345678901234567890}]', { ...base, flatten: true }).ok).toBe(false);
    expect(jsonToExcel('[1,2]', { ...base, flatten: true }).ok).toBe(false);
    expect(jsonToExcel(JSON.stringify([{ a: 'x'.repeat(40_000) }]), { ...base, flatten: true }).ok).toBe(false);
  });
  it('detects numbers Excel can hold and builds unique sheet names', () => {
    expect(['0', '-1.5', '123456789012345'].every(isSafeExcelNumber)).toBe(true);
    expect(['007', '1e5', '1234567890123456', ''].some(isSafeExcelNumber)).toBe(false);
    const names = safeSheetNames(['a/b', 'A_b', '', 'x'.repeat(40)]);
    expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(4);
    expect(names.every((n) => n.length > 0 && n.length <= 31)).toBe(true);
  });
});
