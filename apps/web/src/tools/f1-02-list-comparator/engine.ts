import { fail, ok, type ToolResult } from '@/core/contracts';
import { checkTextSizeLimit, formatBytes } from '@/core/limits';
import {
  DEFAULT_LIST_COMPARATOR_OPTIONS,
  F102_LIMITS,
  type ListComparatorInput,
  type ListComparatorOptions,
  type ListComparatorOutput,
  type ListDelimiter,
  type ListDuplicateItem,
  type ListSortOrder,
} from './schema';

export * from './schema';

interface IndexedBucket {
  displayValue: string;
  count: number;
}

function splitListItems(raw: string, delimiter: ListDelimiter): string[] {
  if (raw.length === 0) return [];
  const normalized = raw.replace(/\r\n|\r/g, '\n');
  switch (delimiter) {
    case 'newline':
      return normalized.split('\n');
    case 'comma':
      return normalized.split(/[,\n]/);
    case 'semicolon':
      return normalized.split(/[;\n]/);
    case 'tab':
      return normalized.split(/[\t\n]/);
  }
}

function buildListMap(
  raw: string,
  options: ListComparatorOptions
): { total: number; map: Map<string, IndexedBucket>; exceededLimit: boolean } {
  const rawTokens = splitListItems(raw, options.delimiter);
  const map = new Map<string, IndexedBucket>();
  let total = 0;

  for (const rawToken of rawTokens) {
    const item = options.trimWhitespace ? rawToken.trim() : rawToken;
    if (options.ignoreEmptyLines && item.length === 0) {
      continue;
    }
    total++;
    if (total > F102_LIMITS.MAX_ITEMS_PER_LIST) {
      return { total, map, exceededLimit: true };
    }

    const key = options.caseSensitive ? item : item.toLowerCase();
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(key, { displayValue: item, count: 1 });
    }
  }

  return { total, map, exceededLimit: false };
}

function compareStringsDeterministic(
  a: string,
  b: string,
  caseSensitive: boolean
): number {
  const ka = caseSensitive ? a : a.toLowerCase();
  const kb = caseSensitive ? b : b.toLowerCase();
  if (ka < kb) return -1;
  if (ka > kb) return 1;
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function applySortOrder(
  items: string[],
  sortOrder: ListSortOrder,
  caseSensitive: boolean
): string[] {
  if (sortOrder === 'preserve') {
    return items;
  }
  const copy = [...items];
  copy.sort((a, b) => {
    const cmp = compareStringsDeterministic(a, b, caseSensitive);
    return sortOrder === 'asc' ? cmp : -cmp;
  });
  return copy;
}

function applyDuplicateSort(
  items: ListDuplicateItem[],
  sortOrder: ListSortOrder,
  caseSensitive: boolean
): ListDuplicateItem[] {
  if (sortOrder === 'preserve') {
    return items;
  }
  const copy = [...items];
  copy.sort((a, b) => {
    const cmp = compareStringsDeterministic(a.value, b.value, caseSensitive);
    return sortOrder === 'asc' ? cmp : -cmp;
  });
  return copy;
}

export function compareLists(
  input: ListComparatorInput,
  partialOptions: Partial<ListComparatorOptions> = {}
): ToolResult<ListComparatorOutput> {
  const options: ListComparatorOptions = {
    ...DEFAULT_LIST_COMPARATOR_OPTIONS,
    ...partialOptions,
  };

  const checkA = checkTextSizeLimit(input.listA, F102_LIMITS.MAX_TEXT_BYTES);
  if (!checkA.allowed) {
    return fail(
      'LIST_A_TOO_LARGE',
      `List A size (${formatBytes(checkA.bytes)}) exceeds maximum limit (${formatBytes(checkA.maxBytes)}).`,
      { list: 'A', bytes: checkA.bytes, maxBytes: checkA.maxBytes }
    );
  }

  const checkB = checkTextSizeLimit(input.listB, F102_LIMITS.MAX_TEXT_BYTES);
  if (!checkB.allowed) {
    return fail(
      'LIST_B_TOO_LARGE',
      `List B size (${formatBytes(checkB.bytes)}) exceeds maximum limit (${formatBytes(checkB.maxBytes)}).`,
      { list: 'B', bytes: checkB.bytes, maxBytes: checkB.maxBytes }
    );
  }

  const parsedA = buildListMap(input.listA, options);
  if (parsedA.exceededLimit) {
    return fail(
      'TOO_MANY_ITEMS_A',
      `List A exceeds maximum item limit of ${F102_LIMITS.MAX_ITEMS_PER_LIST}.`,
      { list: 'A', maxItems: F102_LIMITS.MAX_ITEMS_PER_LIST }
    );
  }

  const parsedB = buildListMap(input.listB, options);
  if (parsedB.exceededLimit) {
    return fail(
      'TOO_MANY_ITEMS_B',
      `List B exceeds maximum item limit of ${F102_LIMITS.MAX_ITEMS_PER_LIST}.`,
      { list: 'B', maxItems: F102_LIMITS.MAX_ITEMS_PER_LIST }
    );
  }

  const commonRaw: string[] = [];
  const onlyARaw: string[] = [];
  const onlyBRaw: string[] = [];
  const unionRaw: string[] = [];
  const duplicatesARaw: ListDuplicateItem[] = [];
  const duplicatesBRaw: ListDuplicateItem[] = [];

  for (const [key, bucketA] of parsedA.map.entries()) {
    unionRaw.push(bucketA.displayValue);
    if (bucketA.count > 1) {
      duplicatesARaw.push({ value: bucketA.displayValue, count: bucketA.count });
    }
    if (parsedB.map.has(key)) {
      commonRaw.push(bucketA.displayValue);
    } else {
      onlyARaw.push(bucketA.displayValue);
    }
  }

  for (const [key, bucketB] of parsedB.map.entries()) {
    if (bucketB.count > 1) {
      duplicatesBRaw.push({ value: bucketB.displayValue, count: bucketB.count });
    }
    if (!parsedA.map.has(key)) {
      onlyBRaw.push(bucketB.displayValue);
      unionRaw.push(bucketB.displayValue);
    }
  }

  const common = applySortOrder(commonRaw, options.sortOrder, options.caseSensitive);
  const onlyA = applySortOrder(onlyARaw, options.sortOrder, options.caseSensitive);
  const onlyB = applySortOrder(onlyBRaw, options.sortOrder, options.caseSensitive);
  const union = applySortOrder(unionRaw, options.sortOrder, options.caseSensitive);
  const duplicatesA = applyDuplicateSort(
    duplicatesARaw,
    options.sortOrder,
    options.caseSensitive
  );
  const duplicatesB = applyDuplicateSort(
    duplicatesBRaw,
    options.sortOrder,
    options.caseSensitive
  );

  const uniqueA = parsedA.map.size;
  const uniqueB = parsedB.map.size;

  return ok({
    common,
    onlyA,
    onlyB,
    union,
    duplicatesA,
    duplicatesB,
    counts: {
      totalA: parsedA.total,
      uniqueA,
      duplicateDistinctA: duplicatesA.length,
      duplicateExtraA: parsedA.total - uniqueA,
      totalB: parsedB.total,
      uniqueB,
      duplicateDistinctB: duplicatesB.length,
      duplicateExtraB: parsedB.total - uniqueB,
      commonCount: common.length,
      onlyACount: onlyA.length,
      onlyBCount: onlyB.length,
      unionCount: union.length,
    },
  });
}
