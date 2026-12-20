import type { SqlDialect } from '@/core/contracts';
import { LIMITS } from '@/core/limits';

export type SqlInDelimiter = 'auto' | 'newline' | 'comma' | 'semicolon' | 'tab';
export type SqlInValueMode = 'text' | 'numeric';
export type SqlInOperator = 'IN' | 'NOT IN';
export type SqlInSortOrder = 'preserve' | 'asc' | 'desc';
export type SqlInNullHandling = 'detect_warn' | 'emit_is_null' | 'treat_as_literal';
export type SqlInQuoteIdentifierMode = 'auto' | 'always';

export interface SqlInOptions {
  delimiter: SqlInDelimiter;
  valueMode: SqlInValueMode;
  operator: SqlInOperator;
  deduplicate: boolean;
  sortOrder: SqlInSortOrder;
  trimItems: boolean;
  ignoreEmpty: boolean;
  nullHandling: SqlInNullHandling;
  columnName: string;
  dialect: SqlDialect;
  quoteIdentifiers: SqlInQuoteIdentifierMode;
  /** 0 = single line; >= 1 = wrap N items per line */
  itemsPerLine: number;
}

export const DEFAULT_SQL_IN_OPTIONS: SqlInOptions = {
  delimiter: 'auto',
  valueMode: 'text',
  operator: 'IN',
  deduplicate: true,
  sortOrder: 'preserve',
  trimItems: true,
  ignoreEmpty: true,
  nullHandling: 'detect_warn',
  columnName: '',
  dialect: 'postgresql',
  quoteIdentifiers: 'auto',
  itemsPerLine: 5,
};

export const F101_LIMITS = {
  MAX_TEXT_BYTES: LIMITS.MAX_TEXT_BYTES,
  MAX_ITEMS: LIMITS.MAX_SQL_ROWS,
  LARGE_LIST_WARNING_THRESHOLD: 1_000,
} as const;

export type SqlInWarningCode =
  | 'NULL_THREE_VALUED_LOGIC'
  | 'NULL_CONVERTED_TO_PREDICATE'
  | 'NULL_QUOTED_AS_TEXT'
  | 'LARGE_IN_CLAUSE';

export interface SqlInWarningItem {
  code: SqlInWarningCode;
  params?: Record<string, string | number>;
}

export interface InvalidNumericEntry {
  index: number;
  value: string;
}

export interface SqlInOutput {
  sql: string;
  formattedItems: string[];
  detectedDelimiter: Exclude<SqlInDelimiter, 'auto'>;
  qualifiedColumn: string | null;
  hasNullToken: boolean;
  nullCount: number;
  totalParsedCount: number;
  uniqueValueCount: number;
  duplicatesRemovedCount: number;
  finalItemCount: number;
  warningItems: SqlInWarningItem[];
}
