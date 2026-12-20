import { fail, ok, type ToolResult } from '@/core/contracts';
import { checkTextSizeLimit, formatBytes, LIMITS } from '@/core/limits';
import { sanitizeSpreadsheetCell } from '@/core/security';
import { detectDelimiter } from '@/core/tabular/tabularImporter';

export type CsvDelimiter = ',' | ';' | '\t' | '|';
export type ExtraColumnsPolicy = 'pad-header' | 'merge-into-last' | 'reject';

export interface CsvRepairOptions {
  inputDelimiter: 'auto' | CsvDelimiter;
  outputDelimiter: CsvDelimiter;
  outputEol: '\n' | '\r\n';
  hasHeader: boolean;
  padShortRows: boolean;
  extraColumnsPolicy: ExtraColumnsPolicy;
  trimUnquotedCells: boolean;
  removeBlankRows: boolean;
  includeUtf8Bom: boolean;
  safeFormulaMode: boolean;
}

export interface AmbiguousRowDiagnostic {
  rowNumber: number;
  actualColumns: number;
  expectedColumns: number;
  note: string;
}

export interface CsvRepairOutput {
  detectedDelimiter: CsvDelimiter;
  detectedEncoding: string;
  expectedColumns: number;
  totalParsedRows: number;
  repairedRowsCount: number;
  ambiguousRows: AmbiguousRowDiagnostic[];
  previewRows: string[][];
  exportedCsv: string;
}

export const DEFAULT_CSV_REPAIR_OPTIONS: CsvRepairOptions = {
  inputDelimiter: 'auto',
  outputDelimiter: ',',
  outputEol: '\n',
  hasHeader: true,
  padShortRows: true,
  extraColumnsPolicy: 'pad-header',
  trimUnquotedCells: false,
  removeBlankRows: true,
  includeUtf8Bom: false,
  safeFormulaMode: true,
};

export function decodeCsvBytes(
  bytes: Uint8Array,
  forcedEncoding: 'auto' | 'utf-8' | 'windows-1252' = 'auto'
): ToolResult<{ text: string; detectedEncoding: string }> {
  if (bytes.byteLength > LIMITS.MAX_FILE_BYTES) {
    return fail(
      'CSV_FILE_TOO_LARGE',
      `El archivo supera el límite de ${formatBytes(LIMITS.MAX_FILE_BYTES)}.`
    );
  }

  const hasUtf8Bom =
    bytes.byteLength >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;

  if (forcedEncoding === 'utf-8' || hasUtf8Bom) {
    const slice = hasUtf8Bom ? bytes.subarray(3) : bytes;
    const text = new TextDecoder('utf-8').decode(slice);
    return ok({ text, detectedEncoding: hasUtf8Bom ? 'UTF-8 (BOM)' : 'UTF-8' });
  }

  if (forcedEncoding === 'windows-1252') {
    const text = new TextDecoder('windows-1252').decode(bytes);
    return ok({ text, detectedEncoding: 'Windows-1252' });
  }

  try {
    const strictUtf8 = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return ok({ text: strictUtf8, detectedEncoding: 'UTF-8' });
  } catch {
    const win1252 = new TextDecoder('windows-1252').decode(bytes);
    return ok(
      { text: win1252, detectedEncoding: 'Windows-1252 (auto)' },
      ['Se detectaron bytes fuera de UTF-8 válido y se decodificó como Windows-1252 (ANSI).']
    );
  }
}

interface ParsedCell {
  value: string;
  wasQuoted: boolean;
}

function parseRfc4180WithDiagnostics(
  src: string,
  delimiter: CsvDelimiter
): { rows: ParsedCell[][]; quoteWarnings: string[] } {
  const cleaned = src.startsWith('\uFEFF') ? src.slice(1) : src;
  const rows: ParsedCell[][] = [];
  const quoteWarnings: string[] = [];

  let currentRow: ParsedCell[] = [];
  let cell = '';
  let inQuotes = false;
  let cellWasQuoted = false;
  let atCellStart = true;
  let i = 0;

  while (i < cleaned.length) {
    const ch = cleaned[i] ?? '';

    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      cell += ch;
      i++;
      continue;
    }

    if (atCellStart && ch === '"') {
      inQuotes = true;
      cellWasQuoted = true;
      atCellStart = false;
      i++;
      continue;
    }

    if (ch === delimiter) {
      currentRow.push({ value: cell, wasQuoted: cellWasQuoted });
      cell = '';
      cellWasQuoted = false;
      atCellStart = true;
      i++;
      continue;
    }

    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && cleaned[i + 1] === '\n') i++;
      currentRow.push({ value: cell, wasQuoted: cellWasQuoted });
      rows.push(currentRow);
      currentRow = [];
      cell = '';
      cellWasQuoted = false;
      atCellStart = true;
      i++;
      continue;
    }

    if (ch === '"') {
      quoteWarnings.push(
        `Fila ${rows.length + 1}: comilla doble sin escapar dentro de campo no entrecomillado (conservada literalmente).`
      );
    }

    cell += ch;
    atCellStart = false;
    i++;
  }

  if (inQuotes) {
    quoteWarnings.push(
      `Fila ${rows.length + 1}: comilla de apertura sin cierre al final del archivo; se cerró automáticamente.`
    );
  }

  if (currentRow.length > 0 || cell.length > 0 || cellWasQuoted) {
    currentRow.push({ value: cell, wasQuoted: cellWasQuoted });
    rows.push(currentRow);
  }

  return { rows, quoteWarnings };
}

function serializeRfc4180Cell(
  raw: string,
  delimiter: CsvDelimiter,
  safeFormulaMode: boolean
): string {
  const safe = sanitizeSpreadsheetCell(raw, safeFormulaMode);
  const mustQuote =
    safe.includes(delimiter) ||
    safe.includes('"') ||
    safe.includes('\n') ||
    safe.includes('\r');
  if (!mustQuote) return safe;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function repairCsvText(
  text: string,
  partial?: Partial<CsvRepairOptions>,
  detectedEncoding: string = 'UTF-8'
): ToolResult<CsvRepairOutput> {
  const options: CsvRepairOptions = { ...DEFAULT_CSV_REPAIR_OPTIONS, ...partial };
  const sizeCheck = checkTextSizeLimit(text, LIMITS.MAX_TABULAR_BYTES);
  if (!sizeCheck.allowed) {
    return fail(
      'CSV_TOO_LARGE',
      `El texto CSV supera el límite de ${formatBytes(sizeCheck.maxBytes)}.`
    );
  }

  if (text.trim().length === 0) {
    return fail('CSV_EMPTY', 'Proporciona contenido CSV para analizar y reparar.');
  }

  const detectedDelimiter: CsvDelimiter =
    options.inputDelimiter === 'auto' ? detectDelimiter(text) : options.inputDelimiter;

  const { rows: rawRows, quoteWarnings } = parseRfc4180WithDiagnostics(text, detectedDelimiter);
  const warnings: string[] = [...quoteWarnings.slice(0, 8)];

  let workingRows = rawRows;
  if (options.removeBlankRows) {
    workingRows = workingRows.filter(
      (r) => !(r.length === 1 && (r[0]?.value ?? '').trim() === '' && !r[0]?.wasQuoted)
    );
  }

  if (workingRows.length === 0) {
    return fail('CSV_NO_ROWS', 'No quedaron filas válidas tras filtrar líneas vacías.');
  }
  if (workingRows.length > LIMITS.MAX_TABULAR_ROWS + 1) {
    return fail(
      'CSV_ROW_LIMIT',
      `El CSV excede el límite de ${LIMITS.MAX_TABULAR_ROWS} filas.`
    );
  }

  // Expected column count from header row (if hasHeader) or modal row length
  let expectedColumns = workingRows[0]?.length ?? 1;
  if (!options.hasHeader) {
    const freq = new Map<number, number>();
    for (const r of workingRows) {
      freq.set(r.length, (freq.get(r.length) ?? 0) + 1);
    }
    let bestCount = 0;
    for (const [cols, cnt] of freq.entries()) {
      if (cnt > bestCount) {
        bestCount = cnt;
        expectedColumns = cols;
      }
    }
  }

  const ambiguousRows: AmbiguousRowDiagnostic[] = [];
  let repairedRowsCount = 0;
  let maxExpandedCols = expectedColumns;

  const normalizedRows: string[][] = [];

  for (let idx = 0; idx < workingRows.length; idx++) {
    const rowCells = workingRows[idx] ?? [];
    const rowNum = idx + 1;
    let values = rowCells.map((c) =>
      !c.wasQuoted && options.trimUnquotedCells ? c.value.trim() : c.value
    );

    if (values.length < expectedColumns) {
      ambiguousRows.push({
        rowNumber: rowNum,
        actualColumns: values.length,
        expectedColumns,
        note: options.padShortRows
          ? 'Fila con menos columnas; rellenada con celdas vacías al final.'
          : 'Fila con menos columnas que el encabezado.',
      });
      if (options.padShortRows) {
        values = [...values];
        while (values.length < expectedColumns) values.push('');
        repairedRowsCount++;
      }
    } else if (values.length > expectedColumns) {
      if (options.extraColumnsPolicy === 'reject') {
        return fail(
          'CSV_EXTRA_COLUMNS',
          `La fila ${rowNum} tiene ${values.length} columnas pero se esperaban ${expectedColumns}.`
        );
      }
      if (options.extraColumnsPolicy === 'merge-into-last') {
        const head = values.slice(0, expectedColumns - 1);
        const mergedTail = values.slice(expectedColumns - 1).join(detectedDelimiter);
        values = [...head, mergedTail];
        repairedRowsCount++;
        ambiguousRows.push({
          rowNumber: rowNum,
          actualColumns: rowCells.length,
          expectedColumns,
          note: 'Columnas excedentes fusionadas en la última columna.',
        });
      } else {
        if (values.length > maxExpandedCols) maxExpandedCols = values.length;
        repairedRowsCount++;
        ambiguousRows.push({
          rowNumber: rowNum,
          actualColumns: rowCells.length,
          expectedColumns,
          note: 'Columnas excedentes conservadas extendiendo encabezados.',
        });
      }
    }

    normalizedRows.push(values);
  }

  // If extraColumnsPolicy === 'pad-header' expanded maxExpandedCols, pad all rows uniformly
  if (maxExpandedCols > expectedColumns) {
    if (options.hasHeader && normalizedRows[0]) {
      while (normalizedRows[0].length < maxExpandedCols) {
        normalizedRows[0].push(`extra_col_${normalizedRows[0].length + 1}`);
      }
    }
    for (const r of normalizedRows) {
      if (options.padShortRows) {
        while (r.length < maxExpandedCols) r.push('');
      }
    }
    warnings.push(
      `Algunas filas contenían hasta ${maxExpandedCols} columnas; se extendió la cuadrícula para no perder datos.`
    );
  }

  if (ambiguousRows.length > 0) {
    warnings.push(`Se detectaron ${ambiguousRows.length} fila(s) con estructura irregular o ambigua.`);
  }

  const csvBody = normalizedRows
    .map((row) =>
      row
        .map((cell) =>
          serializeRfc4180Cell(cell, options.outputDelimiter, options.safeFormulaMode)
        )
        .join(options.outputDelimiter)
    )
    .join(options.outputEol);

  const exportedCsv = (options.includeUtf8Bom ? '\uFEFF' : '') + csvBody;

  return ok(
    {
      detectedDelimiter,
      detectedEncoding,
      expectedColumns: maxExpandedCols,
      totalParsedRows: normalizedRows.length,
      repairedRowsCount,
      ambiguousRows,
      previewRows: normalizedRows.slice(0, 30),
      exportedCsv,
    },
    warnings
  );
}
