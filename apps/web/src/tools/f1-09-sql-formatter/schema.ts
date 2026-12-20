import type { SqlDialect } from '@/core/contracts';
import { LIMITS } from '@/core/limits';

export type SqlIndentOption = 2 | 4 | 'tab';
export type SqlKeywordCase = 'upper' | 'lower' | 'preserve';

export interface SqlFormatterOptions {
  dialect: SqlDialect;
  indent: SqlIndentOption;
  keywordCase: SqlKeywordCase;
  statementSeparatorNewline: boolean;
  compactMode: boolean;
}

export type SqlTokenKind =
  | 'whitespace'
  | 'string'
  | 'dollar-string'
  | 'quoted-ident'
  | 'bracket-ident'
  | 'line-comment'
  | 'block-comment'
  | 'number'
  | 'parameter'
  | 'operator'
  | 'punctuation'
  | 'word';

export interface SqlToken {
  kind: SqlTokenKind;
  raw: string;
  upper: string;
  line: number;
  column: number;
}

export interface SqlFormatOutput {
  formattedSql: string;
  dialect: SqlDialect;
  statementCount: number;
  tokenCount: number;
  lineCount: number;
}

export const SQL_FORMATTER_LIMITS = {
  MAX_BYTES: LIMITS.MAX_TEXT_BYTES,
} as const;

export const DEFAULT_SQL_FORMATTER_OPTIONS: SqlFormatterOptions = {
  dialect: 'postgresql',
  indent: 2,
  keywordCase: 'upper',
  statementSeparatorNewline: true,
  compactMode: false,
};
