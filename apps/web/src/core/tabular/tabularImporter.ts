import Papa from 'papaparse';
import type { SqlDialect, ToolResult } from '@/core/contracts';
import { fail, ok } from '@/core/contracts';
import { checkTextSizeLimit, formatBytes, LIMITS } from '@/core/limits';
import { readSafeXlsx } from '@/core/tabular/xlsxReader';

export type TabularSourceFormat = 'csv' | 'tsv' | 'json' | 'xlsx';

export type InferredColumnType =
  | 'text'
  | 'integer'
  | 'decimal'
  | 'boolean'
  | 'date'
  | 'timestamp'
  | 'uuid';

export interface TabularColumnMeta {
  index: number;
  name: string;
  inferredType: InferredColumnType;
}

export interface TabularDataset {
  format: TabularSourceFormat;
  sheetNames: string[];
  activeSheet: string | null;
  columns: TabularColumnMeta[];
  rows: string[][];
}

export interface ParseTabularOptions {
  hasHeader: boolean;
  delimiter?: 'auto' | ',' | ';' | '\t' | '|';
  sheetName?: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const INT_RE = /^[+-]?(0|[1-9]\d{0,17})$/;
const DEC_RE = /^[+-]?\d+\.\d+$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_TS_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:?\d{2})?$/;

export function isExplicitNullToken(raw: string): boolean {
  const trimmed = raw.trim();
  return trimmed === 'NULL' || trimmed === 'null' || trimmed === '\\N';
}

export function inferColumnType(values: string[]): InferredColumnType {
  const nonEmpty = values.filter((v) => v.trim().length > 0 && !isExplicitNullToken(v));
  if (nonEmpty.length === 0) return 'text';

  if (nonEmpty.every((v) => /^(true|false)$/i.test(v.trim()))) return 'boolean';
  if (nonEmpty.every((v) => INT_RE.test(v.trim()))) return 'integer';
  if (nonEmpty.every((v) => INT_RE.test(v.trim()) || DEC_RE.test(v.trim()))) return 'decimal';
  if (nonEmpty.every((v) => ISO_DATE_RE.test(v.trim()))) return 'date';
  if (nonEmpty.every((v) => ISO_TS_RE.test(v.trim()))) return 'timestamp';
  if (nonEmpty.every((v) => UUID_RE.test(v.trim()))) return 'uuid';
  return 'text';
}

function buildDatasetFromGrid(
  grid: string[][],
  hasHeader: boolean,
  format: TabularSourceFormat,
  sheetNames: string[] = [],
  activeSheet: string | null = null,
  warnings: string[] = []
): ToolResult<TabularDataset> {
  // Trim trailing completely empty rows
  let end = grid.length;
  while (end > 0 && (grid[end - 1]?.every((c) => c === '') ?? true)) {
    end--;
  }
  const cleanGrid = grid.slice(0, end);
  if (cleanGrid.length === 0) {
    return fail('TABULAR_EMPTY', 'El conjunto de datos tabular está vacío.');
  }

  const maxCols = cleanGrid.reduce((acc, r) => Math.max(acc, r.length), 0);
  if (maxCols === 0) {
    return fail('TABULAR_NO_COLUMNS', 'No se detectaron columnas en la entrada.');
  }

  const rawHeaders = hasHeader
    ? (cleanGrid[0] ?? [])
    : Array.from({ length: maxCols }, (_, idx) => `col_${idx + 1}`);

  const dataRows = (hasHeader ? cleanGrid.slice(1) : cleanGrid).map((r) => {
    const normalized = r.slice(0, maxCols);
    while (normalized.length < maxCols) normalized.push('');
    return normalized;
  });

  if (dataRows.length === 0) {
    return fail('TABULAR_NO_DATA_ROWS', 'La tabla contiene encabezados pero ninguna fila de datos.');
  }

  if (dataRows.length > LIMITS.MAX_TABULAR_ROWS) {
    return fail(
      'TABULAR_ROW_LIMIT',
      `La tabla contiene ${dataRows.length} filas y supera el límite de ${LIMITS.MAX_TABULAR_ROWS} filas.`
    );
  }

  const usedNames = new Map<string, number>();
  const columns: TabularColumnMeta[] = Array.from({ length: maxCols }, (_, idx) => {
    const candidate = (rawHeaders[idx] ?? '').trim() || `col_${idx + 1}`;
    const count = usedNames.get(candidate) ?? 0;
    usedNames.set(candidate, count + 1);
    const uniqueName = count === 0 ? candidate : `${candidate}_${count + 1}`;
    if (count > 0) {
      warnings.push(`Encabezado duplicado '${candidate}' renombrado a '${uniqueName}'.`);
    }
    const sampleVals = dataRows.slice(0, 500).map((r) => r[idx] ?? '');
    return {
      index: idx,
      name: uniqueName,
      inferredType: inferColumnType(sampleVals),
    };
  });

  return ok(
    {
      format,
      sheetNames,
      activeSheet,
      columns,
      rows: dataRows,
    },
    warnings
  );
}

export function detectDelimiter(sample: string): ',' | ';' | '\t' | '|' {
  const candidates: Array<',' | ';' | '\t' | '|'> = ['\t', ',', ';', '|'];
  const lines = sample
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0)
    .slice(0, 15);
  if (lines.length === 0) return ',';

  let bestDelim: ',' | ';' | '\t' | '|' = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = lines.map((line) => {
      let inQuotes = false;
      let c = 0;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') i++;
          else inQuotes = !inQuotes;
        } else if (!inQuotes && ch === delim) {
          c++;
        }
      }
      return c;
    });

    const first = counts[0] ?? 0;
    if (first === 0) continue;
    const consistent = counts.filter((n) => n === first).length;
    const score = consistent * 10 + first;
    if (score > bestScore) {
      bestScore = score;
      bestDelim = delim;
    }
  }
  return bestDelim;
}

export function parseTabularText(
  text: string,
  options: ParseTabularOptions
): ToolResult<TabularDataset> {
  const sizeCheck = checkTextSizeLimit(text, LIMITS.MAX_TABULAR_BYTES);
  if (!sizeCheck.allowed) {
    return fail(
      'TABULAR_SIZE_EXCEEDED',
      `El texto supera el límite tabular de ${formatBytes(sizeCheck.maxBytes)}.`
    );
  }

  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return fail('TABULAR_EMPTY', 'Introduce datos CSV, TSV o JSON tabular.');
  }

  // Detect JSON array of objects
  if (trimmed.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        return fail('TABULAR_JSON_EMPTY', 'El arreglo JSON tabular está vacío o es inválido.');
      }
      if (parsed.length > LIMITS.MAX_TABULAR_ROWS) {
        return fail(
          'TABULAR_ROW_LIMIT',
          `El JSON supera el límite de ${LIMITS.MAX_TABULAR_ROWS} filas.`
        );
      }
      const keySet = new Set<string>();
      for (const row of parsed) {
        if (typeof row !== 'object' || row === null || Array.isArray(row)) {
          return fail(
            'TABULAR_JSON_NOT_OBJECTS',
            'El JSON tabular debe ser un arreglo de objetos planos.'
          );
        }
        for (const k of Object.keys(row as Record<string, unknown>)) {
          keySet.add(k);
        }
      }
      const headers = Array.from(keySet);
      const grid: string[][] = [headers];
      for (const row of parsed as Array<Record<string, unknown>>) {
        grid.push(
          headers.map((h) => {
            const v = row[h];
            if (v === null) return 'NULL';
            if (v === undefined) return '';
            if (typeof v === 'object') return JSON.stringify(v);
            return String(v);
          })
        );
      }
      return buildDatasetFromGrid(grid, true, 'json');
    } catch (err) {
      return fail(
        'TABULAR_JSON_INVALID',
        `JSON tabular inválido: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  const delim =
    options.delimiter && options.delimiter !== 'auto'
      ? options.delimiter
      : detectDelimiter(text);

  const warnings: string[] = [];
  const parsed = Papa.parse<string[]>(text, {
    delimiter: delim,
    skipEmptyLines: false,
  });

  if (parsed.errors.length > 0) {
    for (const e of parsed.errors.slice(0, 3)) {
      warnings.push(`Aviso CSV fila ${(e.row ?? 0) + 1}: ${e.message}`);
    }
  }

  const format: TabularSourceFormat = delim === '\t' ? 'tsv' : 'csv';
  return buildDatasetFromGrid(parsed.data, options.hasHeader, format, [], null, warnings);
}

export function parseTabularXlsxBytes(
  bytes: Uint8Array,
  options: ParseTabularOptions
): ToolResult<TabularDataset> {
  try {
    const wb = readSafeXlsx(bytes);
    const chosenSheet =
      options.sheetName && wb.sheetNames.includes(options.sheetName)
        ? options.sheetName
        : wb.sheetNames[0] ?? null;

    if (!chosenSheet) {
      return fail('XLSX_NO_SHEET', 'No se encontró ninguna hoja válida en el archivo XLSX.');
    }
    const grid = wb.sheets[chosenSheet] ?? [];
    return buildDatasetFromGrid(grid, options.hasHeader, 'xlsx', wb.sheetNames, chosenSheet);
  } catch (err) {
    return fail(
      'XLSX_PARSE_ERROR',
      err instanceof Error ? err.message : 'Error al leer archivo XLSX.'
    );
  }
}

export function quoteSqlIdentifier(identifier: string, dialect: SqlDialect): string {
  const parts = identifier
    .split('.')
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  if (parts.length === 0) return dialect === 'sqlserver' ? '[tabla]' : '"tabla"';

  return parts
    .map((part) => {
      if (dialect === 'sqlserver') {
        return `[${part.replace(/\]/g, ']]')}]`;
      }
      return `"${part.replace(/"/g, '""')}"`;
    })
    .join('.');
}

export type EmptyCellPolicy = 'null' | 'empty-string';

export function formatSqlLiteral(
  rawCell: string,
  colType: InferredColumnType,
  dialect: SqlDialect,
  emptyPolicy: EmptyCellPolicy
): { ok: true; sql: string } | { ok: false; error: string } {
  if (isExplicitNullToken(rawCell)) {
    return { ok: true, sql: 'NULL' };
  }

  if (rawCell === '') {
    if (emptyPolicy === 'null' || colType !== 'text') {
      return { ok: true, sql: 'NULL' };
    }
    return { ok: true, sql: "''" };
  }

  const trimmed = rawCell.trim();

  if (colType === 'integer') {
    if (!INT_RE.test(trimmed)) {
      return { ok: false, error: `Valor entero inválido '${rawCell}'` };
    }
    return { ok: true, sql: trimmed };
  }

  if (colType === 'decimal') {
    const normalized = trimmed.replace(',', '.');
    if (!INT_RE.test(normalized) && !DEC_RE.test(normalized)) {
      return { ok: false, error: `Valor decimal inválido '${rawCell}'` };
    }
    return { ok: true, sql: normalized };
  }

  if (colType === 'boolean') {
    const lower = trimmed.toLowerCase();
    const isTrue = lower === 'true' || lower === '1' || lower === 'yes' || lower === 'si' || lower === 'sí';
    const isFalse = lower === 'false' || lower === '0' || lower === 'no';
    if (!isTrue && !isFalse) {
      return { ok: false, error: `Valor booleano inválido '${rawCell}'` };
    }
    if (dialect === 'sqlserver') {
      return { ok: true, sql: isTrue ? '1' : '0' };
    }
    return { ok: true, sql: isTrue ? 'TRUE' : 'FALSE' };
  }

  if (colType === 'date') {
    if (!ISO_DATE_RE.test(trimmed)) {
      return { ok: false, error: `Fecha inválida '${rawCell}' (esperado YYYY-MM-DD)` };
    }
    return { ok: true, sql: `'${trimmed}'` };
  }

  if (colType === 'timestamp') {
    if (!ISO_TS_RE.test(trimmed) && !ISO_DATE_RE.test(trimmed)) {
      return { ok: false, error: `Fecha/hora inválida '${rawCell}' (esperado ISO 8601)` };
    }
    return { ok: true, sql: `'${trimmed.replace(/'/g, "''")}'` };
  }

  if (colType === 'uuid') {
    if (!UUID_RE.test(trimmed)) {
      return { ok: false, error: `UUID inválido '${rawCell}'` };
    }
    return { ok: true, sql: `'${trimmed.toLowerCase()}'` };
  }

  // Default: text literal (preserve exact string, escape single quotes, N'...' for non-ASCII in SQL Server)
  const escaped = rawCell.replace(/'/g, "''");
  const hasNonAscii = /[^\x20-\x7E\r\n\t]/.test(rawCell);
  if (dialect === 'sqlserver' && hasNonAscii) {
    return { ok: true, sql: `N'${escaped}'` };
  }
  return { ok: true, sql: `'${escaped}'` };
}
