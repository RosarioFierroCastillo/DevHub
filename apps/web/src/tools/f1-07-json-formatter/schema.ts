import { LIMITS } from '@/core/limits';

export type JsonFormatMode = 'pretty' | 'minify';
export type JsonIndentOption = 2 | 4 | 'tab';
export type DuplicateKeyPolicy = 'reject' | 'preserve-warn';
export type LargeNumberPolicy = 'preserve-warn' | 'reject';

export interface JsonFormatterOptions {
  mode: JsonFormatMode;
  indent: JsonIndentOption;
  sortKeys: boolean;
  duplicateKeyPolicy: DuplicateKeyPolicy;
  largeNumberPolicy: LargeNumberPolicy;
}

export const DEFAULT_JSON_FORMATTER_OPTIONS: JsonFormatterOptions = {
  mode: 'pretty',
  indent: 2,
  sortKeys: false,
  duplicateKeyPolicy: 'reject',
  largeNumberPolicy: 'preserve-warn',
};

export const JSON_FORMATTER_LIMITS = {
  MAX_INPUT_BYTES: LIMITS.MAX_TEXT_BYTES,
  MAX_NESTING_DEPTH: 512,
} as const;

export interface JsonPosition {
  line: number;
  column: number;
  offset: number;
}

export interface DuplicateKeyIssue {
  path: string;
  key: string;
  line: number;
  column: number;
  offset: number;
  firstLine: number;
  firstColumn: number;
}

export interface LargeNumberIssue {
  path: string;
  raw: string;
  line: number;
  column: number;
  offset: number;
  reason: 'unsafe-integer' | 'float-precision';
}

export interface JsonFormatStats {
  inputBytes: number;
  outputBytes: number;
  nodeCount: number;
  maxDepth: number;
  objectCount: number;
  arrayCount: number;
  duplicateKeysCount: number;
  largeNumbersCount: number;
}

export interface JsonFormatterOutput {
  formatted: string;
  stats: JsonFormatStats;
  duplicateKeys: DuplicateKeyIssue[];
  largeNumbers: LargeNumberIssue[];
}

export interface JsonErrorDetails {
  position?: JsonPosition;
  path?: string;
  key?: string;
  raw?: string;
  firstPosition?: { line: number; column: number };
  bytes?: number;
  maxBytes?: number;
}
