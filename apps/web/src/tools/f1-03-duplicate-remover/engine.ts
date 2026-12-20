import { fail, ok, type ToolResult } from '@/core/contracts';
import { checkTextSizeLimit, formatBytes } from '@/core/limits';
import {
  DEFAULT_DUPLICATE_REMOVER_OPTIONS,
  F103_LIMITS,
  type DedupeColumnDelimiter,
  type DuplicateRemoverOptions,
  type DuplicateRemoverOutput,
  type DuplicateRemoverWarningItem,
  type RemovedDuplicateEntry,
} from './schema';

export * from './schema';

export function getDelimiterChar(delimiter: DedupeColumnDelimiter): string {
  switch (delimiter) {
    case 'tab':
      return '\t';
    case 'comma':
      return ',';
    case 'semicolon':
      return ';';
    case 'pipe':
      return '|';
  }
}

export function parseDelimitedRow(line: string, delimiterChar: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i] ?? '';
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"' && current.length === 0) {
      inQuotes = true;
    } else if (ch === delimiterChar) {
      cells.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

function buildLineKey(
  line: string,
  options: DuplicateRemoverOptions,
  delimiterChar: string
): { key: string; missingColumn: boolean } {
  if (options.mode === 'lines') {
    const compared = options.trimForComparison ? line.trim() : line;
    const key = options.caseSensitive ? compared : compared.toLowerCase();
    return { key, missingColumn: false };
  }

  const cells = parseDelimitedRow(line, delimiterChar);
  let missingColumn = false;
  const keySegments: string[] = [];

  for (const colIdx of options.keyColumns) {
    if (colIdx > cells.length) {
      missingColumn = true;
    }
    const rawCell = cells[colIdx - 1] ?? '';
    const compared = options.trimForComparison ? rawCell.trim() : rawCell;
    const normalized = options.caseSensitive ? compared : compared.toLowerCase();
    // Length-prefixed encoding prevents any separator collision deterministically
    keySegments.push(`${normalized.length}:${normalized}`);
  }

  return {
    key: keySegments.join('|'),
    missingColumn,
  };
}

function formatOutputLine(line: string, modifyOutputWhitespace: boolean): string {
  if (!modifyOutputWhitespace) {
    return line;
  }
  return line.trim();
}

export function removeDuplicates(
  rawInput: string,
  partialOptions: Partial<DuplicateRemoverOptions> = {}
): ToolResult<DuplicateRemoverOutput> {
  const options: DuplicateRemoverOptions = {
    ...DEFAULT_DUPLICATE_REMOVER_OPTIONS,
    ...partialOptions,
    keyColumns:
      partialOptions.keyColumns !== undefined
        ? [...partialOptions.keyColumns]
        : [...DEFAULT_DUPLICATE_REMOVER_OPTIONS.keyColumns],
  };

  const maxBytes =
    options.mode === 'tabular' ? F103_LIMITS.MAX_TABULAR_BYTES : F103_LIMITS.MAX_TEXT_BYTES;
  const sizeCheck = checkTextSizeLimit(rawInput, maxBytes);
  if (!sizeCheck.allowed) {
    return fail(
      'INPUT_TOO_LARGE',
      `Input size (${formatBytes(sizeCheck.bytes)}) exceeds maximum allowed limit (${formatBytes(sizeCheck.maxBytes)}).`,
      { bytes: sizeCheck.bytes, maxBytes: sizeCheck.maxBytes }
    );
  }

  if (options.mode === 'tabular') {
    if (
      options.keyColumns.length === 0 ||
      options.keyColumns.some((c) => !Number.isInteger(c) || c < 1)
    ) {
      return fail(
        'INVALID_KEY_COLUMNS',
        'Select at least one valid 1-based column number for tabular deduplication.'
      );
    }
  }

  if (rawInput.length === 0) {
    return ok({
      outputText: '',
      headerLine: null,
      keptLines: [],
      removedItems: [],
      detectedColumns: [],
      stats: {
        originalLineCount: 0,
        evaluatedLineCount: 0,
        uniqueLineCount: 0,
        removedDuplicateCount: 0,
        ignoredEmptyCount: 0,
        hasHeaderRow: false,
      },
      warningItems: [],
    });
  }

  // Normalize line endings (\r\n and \r -> \n) without touching any horizontal spaces or tabs
  const normalizedText = rawInput.replace(/\r\n|\r/g, '\n');
  const allLines = normalizedText.split('\n');

  if (allLines.length > F103_LIMITS.MAX_ROWS) {
    return fail(
      'TOO_MANY_ROWS',
      `Input contains ${allLines.length} lines, exceeding the maximum limit of ${F103_LIMITS.MAX_ROWS}.`,
      { count: allLines.length, maxRows: F103_LIMITS.MAX_ROWS }
    );
  }

  const delimiterChar = getDelimiterChar(options.columnDelimiter);
  let headerLine: string | null = null;
  let startIdx = 0;
  let detectedColumns: string[] = [];

  if (options.mode === 'tabular' && allLines.length > 0) {
    const firstRowCells = parseDelimitedRow(allLines[0] ?? '', delimiterChar);
    if (options.hasHeader) {
      headerLine = formatOutputLine(allLines[0] ?? '', options.modifyOutputWhitespace);
      detectedColumns = firstRowCells.map((c, idx) => {
        const trimmed = c.trim();
        return trimmed.length > 0 ? trimmed : `Col ${idx + 1}`;
      });
      startIdx = 1;
    } else {
      detectedColumns = firstRowCells.map((_, idx) => `Col ${idx + 1}`);
    }
  }

  const originalDataLineCount = allLines.length - startIdx;
  let ignoredEmptyCount = 0;
  let missingKeyRowCount = 0;

  interface CandidateLine {
    lineNumber: number;
    rawLine: string;
    key: string;
  }

  const candidates: CandidateLine[] = [];

  for (let i = startIdx; i < allLines.length; i++) {
    const rawLine = allLines[i] ?? '';
    const isEmptyCandidate = options.trimForComparison
      ? rawLine.trim().length === 0
      : rawLine.length === 0;

    if (options.ignoreEmptyLines && isEmptyCandidate) {
      ignoredEmptyCount++;
      continue;
    }

    const { key, missingColumn } = buildLineKey(rawLine, options, delimiterChar);
    if (missingColumn) {
      missingKeyRowCount++;
    }

    candidates.push({
      lineNumber: i + 1,
      rawLine,
      key,
    });
  }

  const keptCandidates: CandidateLine[] = [];
  const removedItems: RemovedDuplicateEntry[] = [];

  if (options.keep === 'first') {
    const seenKeys = new Set<string>();
    for (const candidate of candidates) {
      if (seenKeys.has(candidate.key)) {
        removedItems.push({
          lineNumber: candidate.lineNumber,
          line: candidate.rawLine,
        });
      } else {
        seenKeys.add(candidate.key);
        keptCandidates.push(candidate);
      }
    }
  } else {
    const lastIndexByKey = new Map<string, number>();
    for (let idx = 0; idx < candidates.length; idx++) {
      const candidate = candidates[idx];
      if (candidate) {
        lastIndexByKey.set(candidate.key, idx);
      }
    }

    for (let idx = 0; idx < candidates.length; idx++) {
      const candidate = candidates[idx];
      if (!candidate) continue;
      if (lastIndexByKey.get(candidate.key) === idx) {
        keptCandidates.push(candidate);
      } else {
        removedItems.push({
          lineNumber: candidate.lineNumber,
          line: candidate.rawLine,
        });
      }
    }
  }

  if (options.sortOrder !== 'none') {
    keptCandidates.sort((a, b) => {
      let cmp = 0;
      if (a.key < b.key) cmp = -1;
      else if (a.key > b.key) cmp = 1;
      else if (a.rawLine < b.rawLine) cmp = -1;
      else if (a.rawLine > b.rawLine) cmp = 1;
      return options.sortOrder === 'asc' ? cmp : -cmp;
    });
  }

  const keptLines = keptCandidates.map((c) =>
    formatOutputLine(c.rawLine, options.modifyOutputWhitespace)
  );

  const finalLines = headerLine !== null ? [headerLine, ...keptLines] : keptLines;
  const outputText = finalLines.join('\n');

  const warnings: string[] = [];
  const warningItems: DuplicateRemoverWarningItem[] = [];

  if (missingKeyRowCount > 0) {
    const maxCol = Math.max(...options.keyColumns);
    warningItems.push({
      code: 'MISSING_KEY_COLUMNS',
      params: { count: missingKeyRowCount, maxCol },
    });
    warnings.push(
      `${missingKeyRowCount} row(s) had fewer than ${maxCol} columns; missing key cells were compared as empty values.`
    );
  }

  return ok(
    {
      outputText,
      headerLine,
      keptLines,
      removedItems,
      detectedColumns,
      stats: {
        originalLineCount: originalDataLineCount,
        evaluatedLineCount: candidates.length,
        uniqueLineCount: keptLines.length,
        removedDuplicateCount: removedItems.length,
        ignoredEmptyCount,
        hasHeaderRow: headerLine !== null,
      },
      warningItems,
    },
    warnings
  );
}
