import { describe, expect, it } from 'vitest';
import { parseTabularText, parseTabularXlsxBytes } from '@/core/tabular/tabularImporter';
import { buildSimpleXlsxBytes } from '@/core/tabular/xlsxReader';
import { buildDefaultUpdateColumns, generateSqlUpdate } from './engine';

describe('F1-06 Excel/CSV to SQL UPDATE Engine', () => {
  it('generates safe UPDATE statements with simple or composite WHERE keys and transaction wrapper', () => {
    const xlsx = buildSimpleXlsxBytes([
      {
        name: 'Precios',
        rows: [
          ['sucursal', 'sku', 'precio'],
          ['MTY', 'A-10', '150.25'],
          ['GDL', 'A-10', '155.00'],
        ],
      },
    ]);
    const parsed = parseTabularXlsxBytes(xlsx, { hasHeader: true });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const cols = buildDefaultUpdateColumns(parsed.data);
    cols[0] = { ...cols[0]!, role: 'key' };
    cols[1] = { ...cols[1]!, role: 'key' };
    cols[2] = { ...cols[2]!, role: 'set', dataType: 'decimal' };

    const res = generateSqlUpdate(parsed.data, {
      tableName: 'inventario.precios',
      dialect: 'postgresql',
      columns: cols,
      emptyCellPolicy: 'null',
      wrapInTransaction: true,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.statementCount).toBe(2);
    expect(res.data.sql).toContain('WHERE "sucursal" = \'MTY\' AND "sku" = \'A-10\';');
    expect(res.warnings.length).toBeGreaterThan(0);
  });

  it('never emits UPDATE without WHERE and rejects empty, NULL, or duplicate keys', () => {
    const dupCsv = 'id,nombre\n10,Ana\n10,Luis';
    const dupParsed = parseTabularText(dupCsv, { hasHeader: true });
    expect(dupParsed.ok).toBe(true);
    if (!dupParsed.ok) return;

    const dupRes = generateSqlUpdate(dupParsed.data, {
      tableName: 'usuarios',
      dialect: 'postgresql',
      columns: buildDefaultUpdateColumns(dupParsed.data),
      emptyCellPolicy: 'null',
      wrapInTransaction: false,
    });
    expect(dupRes.ok).toBe(false);
    if (!dupRes.ok) expect(dupRes.code).toBe('DUPLICATE_KEY');

    const emptyKeyCsv = 'id,nombre\n,Ana';
    const emptyParsed = parseTabularText(emptyKeyCsv, { hasHeader: true });
    expect(emptyParsed.ok).toBe(true);
    if (!emptyParsed.ok) return;

    const emptyRes = generateSqlUpdate(emptyParsed.data, {
      tableName: 'usuarios',
      dialect: 'postgresql',
      columns: buildDefaultUpdateColumns(emptyParsed.data),
      emptyCellPolicy: 'null',
      wrapInTransaction: false,
    });
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) expect(emptyRes.code).toBe('EMPTY_OR_NULL_KEY');

    const noKeyCols = buildDefaultUpdateColumns(dupParsed.data).map((c) => ({
      ...c,
      role: 'set' as const,
    }));
    const noKeyRes = generateSqlUpdate(dupParsed.data, {
      tableName: 'usuarios',
      dialect: 'postgresql',
      columns: noKeyCols,
      emptyCellPolicy: 'null',
      wrapInTransaction: false,
    });
    expect(noKeyRes.ok).toBe(false);
    if (!noKeyRes.ok) expect(noKeyRes.code).toBe('MISSING_KEY_COLUMNS');
  });
});
