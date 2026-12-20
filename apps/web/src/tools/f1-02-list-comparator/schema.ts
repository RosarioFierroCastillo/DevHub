import { LIMITS } from '@/core/limits';

export type ListSortOrder = 'preserve' | 'asc' | 'desc';
export type ListDelimiter = 'newline' | 'comma' | 'semicolon' | 'tab';

export interface ListComparatorInput {
  listA: string;
  listB: string;
}

export interface ListComparatorOptions {
  trimWhitespace: boolean;
  caseSensitive: boolean;
  sortOrder: ListSortOrder;
  ignoreEmptyLines: boolean;
  delimiter: ListDelimiter;
}

export const DEFAULT_LIST_COMPARATOR_OPTIONS: ListComparatorOptions = {
  trimWhitespace: true,
  caseSensitive: true,
  sortOrder: 'preserve',
  ignoreEmptyLines: true,
  delimiter: 'newline',
};

export const F102_LIMITS = {
  MAX_TEXT_BYTES: LIMITS.MAX_TEXT_BYTES,
  MAX_ITEMS_PER_LIST: LIMITS.MAX_TABULAR_ROWS,
} as const;

export interface ListDuplicateItem {
  value: string;
  count: number;
}

export interface ListComparatorCounts {
  totalA: number;
  uniqueA: number;
  duplicateDistinctA: number;
  duplicateExtraA: number;
  totalB: number;
  uniqueB: number;
  duplicateDistinctB: number;
  duplicateExtraB: number;
  commonCount: number;
  onlyACount: number;
  onlyBCount: number;
  unionCount: number;
}

export interface ListComparatorOutput {
  common: string[];
  onlyA: string[];
  onlyB: string[];
  union: string[];
  duplicatesA: ListDuplicateItem[];
  duplicatesB: ListDuplicateItem[];
  counts: ListComparatorCounts;
}
