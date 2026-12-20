import { LIMITS } from '@/core/limits';

export type DedupeMode = 'lines' | 'tabular';
export type DedupeColumnDelimiter = 'tab' | 'comma' | 'semicolon' | 'pipe';
export type DedupeKeepOccurrence = 'first' | 'last';
export type DedupeSortOrder = 'none' | 'asc' | 'desc';

export interface DuplicateRemoverOptions {
  mode: DedupeMode;
  columnDelimiter: DedupeColumnDelimiter;
  hasHeader: boolean;
  /** 1-based column indices used as composite key when mode === 'tabular' */
  keyColumns: number[];
  keep: DedupeKeepOccurrence;
  caseSensitive: boolean;
  trimForComparison: boolean;
  /** Must default to false: never alter leading/trailing spaces without explicit user opt-in */
  modifyOutputWhitespace: boolean;
  ignoreEmptyLines: boolean;
  sortOrder: DedupeSortOrder;
}

export const DEFAULT_DUPLICATE_REMOVER_OPTIONS: DuplicateRemoverOptions = {
  mode: 'lines',
  columnDelimiter: 'tab',
  hasHeader: true,
  keyColumns: [1],
  keep: 'first',
  caseSensitive: true,
  trimForComparison: true,
  modifyOutputWhitespace: false,
  ignoreEmptyLines: false,
  sortOrder: 'none',
};

export const F103_LIMITS = {
  MAX_TEXT_BYTES: LIMITS.MAX_TEXT_BYTES,
  MAX_TABULAR_BYTES: LIMITS.MAX_TABULAR_BYTES,
  MAX_ROWS: LIMITS.MAX_TABULAR_ROWS,
} as const;

export type DuplicateRemoverWarningCode = 'MISSING_KEY_COLUMNS';

export interface DuplicateRemoverWarningItem {
  code: DuplicateRemoverWarningCode;
  params?: Record<string, string | number>;
}

export interface RemovedDuplicateEntry {
  lineNumber: number;
  line: string;
}

export interface DuplicateRemoverStats {
  originalLineCount: number;
  evaluatedLineCount: number;
  uniqueLineCount: number;
  removedDuplicateCount: number;
  ignoredEmptyCount: number;
  hasHeaderRow: boolean;
}

export interface DuplicateRemoverOutput {
  outputText: string;
  headerLine: string | null;
  keptLines: string[];
  removedItems: RemovedDuplicateEntry[];
  detectedColumns: string[];
  stats: DuplicateRemoverStats;
  warningItems: DuplicateRemoverWarningItem[];
}
