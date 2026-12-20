import { describe, expect, it } from 'vitest';
import { decodeCsvBytes, repairCsvText } from './engine';
import { F120_SAMPLE_BROKEN_CSV } from './samples';

describe('F1-20 CSV Repairer Engine', () => {
  it('preserves escaped quotes, multiline quoted cells, and empty columns while reporting ambiguous rows', () => {
    const res = repairCsvText(F120_SAMPLE_BROKEN_CSV, {
      inputDelimiter: 'auto',
      outputDelimiter: ',',
      padShortRows: true,
      extraColumnsPolicy: 'merge-into-last',
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.detectedDelimiter).toBe(';');
    expect(res.data.ambiguousRows).toHaveLength(2); // row 3 short, row 4 extra
    // Multiline cell and inner double quotes preserved
    expect(res.data.previewRows[1]?.[2]).toContain('Nota con "comillas" y\nsalto interno');
    // Empty middle column preserved
    expect(res.data.previewRows[2]?.[2]).toBe('');
    expect(res.data.exportedCsv).toContain('"Nota con ""comillas"" y\nsalto interno"');
  });

  it('auto-detects Windows-1252 non-UTF8 bytes accurately and mitigates formula injection in safe mode', () => {
    // 'México' in Windows-1252: M(0x4d), é(0xe9), x(0x78), i(0x69), c(0x63), o(0x6f)
    const win1252Bytes = new Uint8Array([0x4d, 0xe9, 0x78, 0x69, 0x63, 0x6f]);
    const decoded = decodeCsvBytes(win1252Bytes, 'auto');
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.data.text).toBe('México');
      expect(decoded.data.detectedEncoding).toContain('Windows-1252');
    }

    const formulaCsv = 'col,formula\nok,=SUM(A1:A5)';
    const safeRes = repairCsvText(formulaCsv, { safeFormulaMode: true });
    expect(safeRes.ok).toBe(true);
    if (safeRes.ok) {
      expect(safeRes.data.exportedCsv).toContain("'=SUM(A1:A5)");
    }
  });
});
