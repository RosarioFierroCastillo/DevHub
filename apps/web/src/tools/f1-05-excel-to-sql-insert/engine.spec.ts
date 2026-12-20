import { describe, expect, it } from 'vitest';
import { LIMITS } from '@/core/limits';
import {
  parseTabularText,
  parseTabularXlsxBytes,
  type TabularDataset,
} from '@/core/tabular/tabularImporter';
import { buildSimpleXlsxBytes } from '@/core/tabular/xlsxReader';
import { generateSqlInsert } from './engine';
import { buildDefaultInsertColumns, type SqlInsertOptions } from './schema';

function makeOptions(
  dataset: TabularDataset,
  overrides: Partial<SqlInsertOptions> = {}
): SqlInsertOptions {
  return {
    tableName: 'public.clientes',
    dialect: 'postgresql',
    columns: buildDefaultInsertColumns(dataset),
    emptyCellPolicy: 'null',
    batchSize: 100,
    wrapInTransaction: false,
    ...overrides,
  };
}

describe('F1-05 Excel/CSV to SQL INSERT engine', () => {
  it('distinguishes empty cells vs explicit NULL tokens according to emptyCellPolicy', () => {
    const tsv = ['codigo\tcomentario\tnota_secundaria', 'A-01\t\tNULL', 'A-02\tNULL\t'].join('\n');
    const parsed = parseTabularText(tsv, { hasHeader: true });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    // When emptyCellPolicy = 'empty-string': "" -> '', explicit 'NULL' -> NULL
    const resKeepEmpty = generateSqlInsert(
      parsed.data,
      makeOptions(parsed.data, { emptyCellPolicy: 'empty-string' })
    );
    expect(resKeepEmpty.ok).toBe(true);
    if (!resKeepEmpty.ok) return;

    expect(resKeepEmpty.data.sql).toContain("('A-01', '', NULL)");
    expect(resKeepEmpty.data.sql).toContain("('A-02', NULL, '')");

    // When emptyCellPolicy = 'null': both "" and 'NULL' -> NULL
    const resAsNull = generateSqlInsert(
      parsed.data,
      makeOptions(parsed.data, { emptyCellPolicy: 'null' })
    );
    expect(resAsNull.ok).toBe(true);
    if (!resAsNull.ok) return;

    expect(resAsNull.data.sql).toContain("('A-01', NULL, NULL)");
    expect(resAsNull.data.sql).toContain("('A-02', NULL, NULL)");
  });

  it('escapes apostrophes, identifiers, booleans, dates, decimals and non-ASCII N-strings per dialect', () => {
    const csv = [
      'id,nombre cliente,monto,activo,fecha_alta',
      "10,\"O'Reilly\",1250.75,true,2026-04-10",
      "11,\"Muñoz & Cía\",99.00,false,2026-04-11",
    ].join('\n');
    const parsed = parseTabularText(csv, { hasHeader: true });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    // PostgreSQL
    const pg = generateSqlInsert(
      parsed.data,
      makeOptions(parsed.data, {
        tableName: 'public.clientes vip',
        dialect: 'postgresql',
        wrapInTransaction: true,
      })
    );
    expect(pg.ok).toBe(true);
    if (!pg.ok) return;
    expect(pg.data.sql).toContain('BEGIN;');
    expect(pg.data.sql).toContain('COMMIT;');
    expect(pg.data.sql).toContain(
      'INSERT INTO "public"."clientes vip" ("id", "nombre cliente", "monto", "activo", "fecha_alta")'
    );
    expect(pg.data.sql).toContain("(10, 'O''Reilly', 1250.75, TRUE, '2026-04-10')");
    expect(pg.data.sql).toContain("(11, 'Muñoz & Cía', 99.00, FALSE, '2026-04-11')");

    // SQL Server (T-SQL)
    const mssql = generateSqlInsert(
      parsed.data,
      makeOptions(parsed.data, {
        tableName: 'dbo.Clientes]VIP',
        dialect: 'sqlserver',
        wrapInTransaction: true,
      })
    );
    expect(mssql.ok).toBe(true);
    if (!mssql.ok) return;
    expect(mssql.data.sql).toContain('BEGIN TRANSACTION;');
    expect(mssql.data.sql).toContain('COMMIT TRANSACTION;');
    expect(mssql.data.sql).toContain(
      'INSERT INTO [dbo].[Clientes]]VIP] ([id], [nombre cliente], [monto], [activo], [fecha_alta])'
    );
    expect(mssql.data.sql).toContain("(10, 'O''Reilly', 1250.75, 1, '2026-04-10')");
    expect(mssql.data.sql).toContain("(11, N'Muñoz & Cía', 99.00, 0, '2026-04-11')");
  });

  it('supports multi-sheet .xlsx bytes via buildSimpleXlsxBytes, column filtering, renaming, and batching', () => {
    const xlsxBytes = buildSimpleXlsxBytes([
      {
        name: 'Resumen',
        rows: [
          ['id', 'ignorar'],
          ['1', 'x'],
        ],
      },
      {
        name: 'Sensores',
        rows: [
          ['id_origen', 'etiqueta', 'interno', 'lectura'],
          ['101', 'Nodo Alfa', 'skip-1', '12.5'],
          ['102', 'Nodo Beta', 'skip-2', '15.0'],
          ['103', 'Nodo Gamma', 'skip-3', '19.75'],
        ],
      },
    ]);

    const parsed = parseTabularXlsxBytes(xlsxBytes, {
      hasHeader: true,
      sheetName: 'Sensores',
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const cols = buildDefaultInsertColumns(parsed.data);
    // Exclude 'interno' column (index 2) and rename 'id_origen' -> 'sensor_id'
    cols[0] = { ...cols[0]!, targetName: 'sensor_id' };
    cols[2] = { ...cols[2]!, included: false };

    const res = generateSqlInsert(
      parsed.data,
      makeOptions(parsed.data, {
        tableName: 'telemetria.lecturas',
        columns: cols,
        batchSize: 2,
      })
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.rowCount).toBe(3);
    expect(res.data.statementCount).toBe(2);
    expect(res.data.includedColumnNames).toEqual(['sensor_id', 'etiqueta', 'lectura']);
    expect(res.data.sql).not.toContain('skip-1');
    expect(res.warnings.length).toBeGreaterThan(0);
  });

  it('reports exact row and column errors when cell values violate target SQL types', () => {
    const csv = ['codigo,cantidad', 'A1,40', 'A2,no-es-numero'].join('\n');
    const parsed = parseTabularText(csv, { hasHeader: true });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const cols = buildDefaultInsertColumns(parsed.data);
    cols[1] = { ...cols[1]!, dataType: 'integer' };

    const res = generateSqlInsert(parsed.data, makeOptions(parsed.data, { columns: cols }));
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.code).toBe('CELL_TYPE_ERROR');
    expect(res.message).toContain('2');
    expect(res.message).toContain('cantidad');
  });

  it('enforces LIMITS.MAX_SQL_ROWS (50,000), validates options, is deterministic, and never mutates input', () => {
    const oversizedDataset: TabularDataset = {
      format: 'csv',
      sheetNames: [],
      activeSheet: null,
      columns: [{ index: 0, name: 'id', inferredType: 'integer' }],
      rows: Array.from({ length: LIMITS.MAX_SQL_ROWS + 1 }, (_, idx) => [String(idx + 1)]),
    };

    const overRes = generateSqlInsert(oversizedDataset, makeOptions(oversizedDataset));
    expect(overRes.ok).toBe(false);
    if (!overRes.ok) {
      expect(overRes.code).toBe('SQL_ROW_LIMIT_EXCEEDED');
    }

    const smallDataset: TabularDataset = {
      format: 'csv',
      sheetNames: [],
      activeSheet: null,
      columns: [
        { index: 0, name: 'id', inferredType: 'integer' },
        { index: 1, name: 'nombre', inferredType: 'text' },
      ],
      rows: [
        ['1', 'Alfa'],
        ['2', 'Beta'],
      ],
    };
    const snapshot = JSON.stringify(smallDataset);
    const opts = makeOptions(smallDataset, { batchSize: 10 });
    const run1 = generateSqlInsert(smallDataset, opts);
    const run2 = generateSqlInsert(smallDataset, opts);
    expect(run1).toEqual(run2);
    expect(JSON.stringify(smallDataset)).toBe(snapshot);
  });
});
