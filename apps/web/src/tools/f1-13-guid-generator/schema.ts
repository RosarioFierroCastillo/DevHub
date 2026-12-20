import { LIMITS } from '@/core/limits';

export type GuidCasing = 'lower' | 'upper';

export type GuidFormat =
  | 'standard'
  | 'no-hyphens'
  | 'braces'
  | 'parentheses'
  | 'urn'
  | 'sql-single-quotes';

export type GuidSeparator = 'newline' | 'comma' | 'semicolon';

export interface GuidOptions {
  count: number;
  casing: GuidCasing;
  format: GuidFormat;
  separator: GuidSeparator;
}

export interface GuidGenerationOutput {
  items: string[];
  rawUuids: string[];
  formattedText: string;
  count: number;
  casing: GuidCasing;
  format: GuidFormat;
  separator: GuidSeparator;
}

export const GUID_LIMITS = {
  MIN_COUNT: 1,
  MAX_COUNT: LIMITS.MAX_SECRET_BATCH_COUNT,
} as const;

export const DEFAULT_GUID_OPTIONS: GuidOptions = {
  count: 10,
  casing: 'lower',
  format: 'standard',
  separator: 'newline',
};
