import Papa from 'papaparse';
import { fail, ok, type ToolResult } from '@/core/contracts';
import { sanitizeSpreadsheetCell } from '@/core/security';
import { isExplicitNullToken, type TabularDataset } from '@/core/tabular/tabularImporter';

export interface ColumnMappingPair {
  colA: string;
  colB: string;
  isKey: boolean;
}

export interface TableCompareOptions {
  mappings: ColumnMappingPair[];
  trimWhitespace: boolean;
  caseSensitive: boolean;
  numericEquivalence: boolean;
  treatEmptyEqualsNull: boolean;
  safeSpreadsheetExport: boolean;
}

export interface CellDiff {
  column: string;
  valueA: string;
  valueB: string;
}

export interface ModifiedRowDiff {
  keyDisplay: string;
  rowNumberA: number;
  rowNumberB: number;
  changes: CellDiff[];
}

export interface SingleSideRow {
  keyDisplay: string;
  rowNumber: number;
  values: Record<string, string>;
}

export interface KeyConflictEntry {
  keyDisplay: string;
  rowsInA: number[];
  rowsInB: number[];
}

export interface TableCompareOutput {
  added: SingleSideRow[];
  removed: SingleSideRow[];
  modified: ModifiedRowDiff[];
  unchangedCount: number;
  keyConflicts: KeyConflictEntry[];
  reportCsv: string;
  reportJson: string;
}

export function buildAutoColumnMappings(
  dsA: TabularDataset,
  dsB: TabularDataset
): ColumnMappingPair[] {
  const bByLower = new Map<string, string>();
  for (const col of dsB.columns) {
    bByLower.set(col.name.toLowerCase(), col.name);
  }

  const pairs: ColumnMappingPair[] = [];
  for (const colA of dsA.columns) {
    const matchedB = bByLower.get(colA.name.toLowerCase());
    if (matchedB) {
      pairs.push({
        colA: colA.name,
        colB: matchedB,
        isKey: pairs.length === 0,
      });
    }
  }
  return pairs;
}

function normalizeForCompare(
  raw: string,
  opts: Pick<
    TableCompareOptions,
    'trimWhitespace' | 'caseSensitive' | 'numericEquivalence' | 'treatEmptyEqualsNull'
  >
): string {
  let val = opts.trimWhitespace ? raw.trim() : raw;
  if (opts.treatEmptyEqualsNull && isExplicitNullToken(val)) {
    val = '';
  }
  if (opts.numericEquivalence && /^[+-]?\d+(\.\d+)?$/.test(val.trim())) {
    const num = Number(val.trim());
    if (Number.isFinite(num)) {
      return `#num:${num}`;
    }
  }
  return opts.caseSensitive ? val : val.toLowerCase();
}

export function compareTables(
  dsA: TabularDataset,
  dsB: TabularDataset,
  options: TableCompareOptions
): ToolResult<TableCompareOutput> {
  const activeMappings = options.mappings.filter(
    (m) => m.colA.trim().length > 0 && m.colB.trim().length > 0
  );
  if (activeMappings.length === 0) {
    return fail('NO_COLUMN_MAPPINGS', 'Configura al menos un par de columnas mapeadas entre A y B.');
  }

  const keyMappings = activeMappings.filter((m) => m.isKey);
  if (keyMappings.length === 0) {
    return fail('NO_KEY_COLUMNS', 'Selecciona al menos una columna clave para cruzar las tablas.');
  }

  const idxMapA = new Map<string, number>();
  dsA.columns.forEach((c) => idxMapA.set(c.name, c.index));
  const idxMapB = new Map<string, number>();
  dsB.columns.forEach((c) => idxMapB.set(c.name, c.index));

  for (const m of activeMappings) {
    if (!idxMapA.has(m.colA)) {
      return fail('UNKNOWN_COL_A', `La columna '${m.colA}' no existe en la Tabla A.`);
    }
    if (!idxMapB.has(m.colB)) {
      return fail('UNKNOWN_COL_B', `La columna '${m.colB}' no existe en la Tabla B.`);
    }
  }

  interface IndexedRow {
    rowNumber: number;
    rawRow: string[];
    displayKey: string;
  }

  const groupedA = new Map<string, IndexedRow[]>();
  const groupedB = new Map<string, IndexedRow[]>();

  for (let i = 0; i < dsA.rows.length; i++) {
    const r = dsA.rows[i] ?? [];
    const normParts = keyMappings.map((k) =>
      normalizeForCompare(r[idxMapA.get(k.colA) ?? 0] ?? '', options)
    );
    const dispParts = keyMappings.map((k) => `${k.colA}=${r[idxMapA.get(k.colA) ?? 0] ?? ''}`);
    const normKey = JSON.stringify(normParts);
    const bucket = groupedA.get(normKey) ?? [];
    bucket.push({ rowNumber: i + 1, rawRow: r, displayKey: dispParts.join(' | ') });
    groupedA.set(normKey, bucket);
  }

  for (let i = 0; i < dsB.rows.length; i++) {
    const r = dsB.rows[i] ?? [];
    const normParts = keyMappings.map((k) =>
      normalizeForCompare(r[idxMapB.get(k.colB) ?? 0] ?? '', options)
    );
    const dispParts = keyMappings.map((k) => `${k.colB}=${r[idxMapB.get(k.colB) ?? 0] ?? ''}`);
    const normKey = JSON.stringify(normParts);
    const bucket = groupedB.get(normKey) ?? [];
    bucket.push({ rowNumber: i + 1, rawRow: r, displayKey: dispParts.join(' | ') });
    groupedB.set(normKey, bucket);
  }

  const allKeys = new Set<string>([...groupedA.keys(), ...groupedB.keys()]);
  const added: SingleSideRow[] = [];
  const removed: SingleSideRow[] = [];
  const modified: ModifiedRowDiff[] = [];
  const keyConflicts: KeyConflictEntry[] = [];
  let unchangedCount = 0;

  for (const key of allKeys) {
    const rowsA = groupedA.get(key) ?? [];
    const rowsB = groupedB.get(key) ?? [];

    // CRITICAL SPEC RULE: Never arbitrarily cross-join duplicate keys!
    if (rowsA.length > 1 || rowsB.length > 1) {
      const label = rowsA[0]?.displayKey ?? rowsB[0]?.displayKey ?? key;
      keyConflicts.push({
        keyDisplay: label,
        rowsInA: rowsA.map((x) => x.rowNumber),
        rowsInB: rowsB.map((x) => x.rowNumber),
      });
      continue;
    }

    const onlyA = rowsA[0];
    const onlyB = rowsB[0];

    if (onlyA && !onlyB) {
      const values: Record<string, string> = {};
      for (const m of activeMappings) {
        values[m.colA] = onlyA.rawRow[idxMapA.get(m.colA) ?? 0] ?? '';
      }
      removed.push({
        keyDisplay: onlyA.displayKey,
        rowNumber: onlyA.rowNumber,
        values,
      });
    } else if (!onlyA && onlyB) {
      const values: Record<string, string> = {};
      for (const m of activeMappings) {
        values[m.colB] = onlyB.rawRow[idxMapB.get(m.colB) ?? 0] ?? '';
      }
      added.push({
        keyDisplay: onlyB.displayKey,
        rowNumber: onlyB.rowNumber,
        values,
      });
    } else if (onlyA && onlyB) {
      const changes: CellDiff[] = [];
      for (const m of activeMappings) {
        if (m.isKey) continue;
        const valA = onlyA.rawRow[idxMapA.get(m.colA) ?? 0] ?? '';
        const valB = onlyB.rawRow[idxMapB.get(m.colB) ?? 0] ?? '';
        if (normalizeForCompare(valA, options) !== normalizeForCompare(valB, options)) {
          changes.push({
            column: m.colA === m.colB ? m.colA : `${m.colA} -> ${m.colB}`,
            valueA: valA,
            valueB: valB,
          });
        }
      }

      if (changes.length > 0) {
        modified.push({
          keyDisplay: onlyA.displayKey,
          rowNumberA: onlyA.rowNumber,
          rowNumberB: onlyB.rowNumber,
          changes,
        });
      } else {
        unchangedCount++;
      }
    }
  }

  const warnings: string[] = [];
  if (keyConflicts.length > 0) {
    warnings.push(
      `Se aislaron ${keyConflicts.length} clave(s) con duplicados en A o B sin cruzarlas arbitrariamente.`
    );
  }

  // Build safe CSV & JSON report
  const csvRows: string[][] = [
    ['status', 'key', 'column', 'value_a', 'value_b', 'row_a', 'row_b'],
  ];
  for (const item of added) {
    csvRows.push([
      'ADDED',
      sanitizeSpreadsheetCell(item.keyDisplay, options.safeSpreadsheetExport),
      '*',
      '',
      sanitizeSpreadsheetCell(JSON.stringify(item.values), options.safeSpreadsheetExport),
      '',
      String(item.rowNumber),
    ]);
  }
  for (const item of removed) {
    csvRows.push([
      'REMOVED',
      sanitizeSpreadsheetCell(item.keyDisplay, options.safeSpreadsheetExport),
      '*',
      sanitizeSpreadsheetCell(JSON.stringify(item.values), options.safeSpreadsheetExport),
      '',
      String(item.rowNumber),
      '',
    ]);
  }
  for (const item of modified) {
    for (const ch of item.changes) {
      csvRows.push([
        'MODIFIED',
        sanitizeSpreadsheetCell(item.keyDisplay, options.safeSpreadsheetExport),
        sanitizeSpreadsheetCell(ch.column, options.safeSpreadsheetExport),
        sanitizeSpreadsheetCell(ch.valueA, options.safeSpreadsheetExport),
        sanitizeSpreadsheetCell(ch.valueB, options.safeSpreadsheetExport),
        String(item.rowNumberA),
        String(item.rowNumberB),
      ]);
    }
  }
  for (const conflict of keyConflicts) {
    csvRows.push([
      'KEY_CONFLICT',
      sanitizeSpreadsheetCell(conflict.keyDisplay, options.safeSpreadsheetExport),
      '',
      `rows:${conflict.rowsInA.join('|')}`,
      `rows:${conflict.rowsInB.join('|')}`,
      '',
      '',
    ]);
  }

  const reportCsv = Papa.unparse(csvRows);
  const reportJson = JSON.stringify(
    {
      summary: {
        added: added.length,
        removed: removed.length,
        modified: modified.length,
        unchanged: unchangedCount,
        keyConflicts: keyConflicts.length,
      },
      added,
      removed,
      modified,
      keyConflicts,
    },
    null,
    2
  );

  return ok(
    {
      added,
      removed,
      modified,
      unchangedCount,
      keyConflicts,
      reportCsv,
      reportJson,
    },
    warnings
  );
}
