import { fail, ok, type SqlDialect, type ToolResult } from '@/core/contracts';
import { checkTextSizeLimit, formatBytes } from '@/core/limits';
import {
  DEFAULT_SQL_IN_OPTIONS,
  F101_LIMITS,
  type InvalidNumericEntry,
  type SqlInDelimiter,
  type SqlInOptions,
  type SqlInOutput,
  type SqlInQuoteIdentifierMode,
  type SqlInWarningItem,
} from './schema';

export * from './schema';

const STRICT_NUMERIC_REGEX = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;

const PG_RESERVED_WORDS = new Set([
  'all',
  'analyse',
  'analyze',
  'and',
  'any',
  'array',
  'as',
  'asc',
  'asymmetric',
  'both',
  'case',
  'cast',
  'check',
  'collate',
  'column',
  'constraint',
  'create',
  'current_date',
  'current_role',
  'current_time',
  'current_timestamp',
  'current_user',
  'default',
  'deferrable',
  'desc',
  'distinct',
  'do',
  'else',
  'end',
  'except',
  'false',
  'fetch',
  'for',
  'foreign',
  'from',
  'grant',
  'group',
  'having',
  'in',
  'initially',
  'intersect',
  'into',
  'is',
  'join',
  'leading',
  'limit',
  'localtime',
  'localtimestamp',
  'not',
  'null',
  'offset',
  'on',
  'only',
  'or',
  'order',
  'placing',
  'primary',
  'references',
  'returning',
  'select',
  'session_user',
  'some',
  'symmetric',
  'table',
  'then',
  'to',
  'trailing',
  'true',
  'union',
  'unique',
  'update',
  'user',
  'using',
  'variadic',
  'when',
  'where',
  'window',
  'with',
]);

function hasControlCharacters(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export function detectSqlInDelimiter(normalizedInput: string): Exclude<SqlInDelimiter, 'auto'> {
  if (normalizedInput.includes('\t')) {
    return 'tab';
  }
  if (normalizedInput.includes('\n')) {
    const nonEmptyLines = normalizedInput
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    if (nonEmptyLines.length > 1) {
      const allExceptLastEndWithComma = nonEmptyLines
        .slice(0, -1)
        .every((line) => line.endsWith(','));
      if (allExceptLastEndWithComma) {
        return 'comma';
      }
      const allExceptLastEndWithSemicolon = nonEmptyLines
        .slice(0, -1)
        .every((line) => line.endsWith(';'));
      if (allExceptLastEndWithSemicolon) {
        return 'semicolon';
      }
    }
    return 'newline';
  }
  if (normalizedInput.includes(';')) {
    return 'semicolon';
  }
  if (normalizedInput.includes(',')) {
    return 'comma';
  }
  return 'newline';
}

function splitByDelimiter(
  normalizedInput: string,
  delimiter: Exclude<SqlInDelimiter, 'auto'>
): string[] {
  switch (delimiter) {
    case 'newline':
      return normalizedInput.split('\n');
    case 'comma':
      return normalizedInput.split(/[,\n]/);
    case 'semicolon':
      return normalizedInput.split(/[;\n]/);
    case 'tab':
      return normalizedInput.split(/[\t\n]/);
  }
}

export function formatSqlIdentifier(
  rawColumnName: string,
  dialect: SqlDialect,
  quoteMode: SqlInQuoteIdentifierMode
): ToolResult<string | null> {
  const trimmed = rawColumnName.trim();
  if (trimmed.length === 0) {
    return ok(null);
  }
  if (hasControlCharacters(trimmed)) {
    return fail(
      'INVALID_COLUMN_NAME',
      'Column name cannot contain control characters.',
      { columnName: rawColumnName }
    );
  }

  const parts = trimmed.split('.');
  const formattedParts: string[] = [];

  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (part.length === 0) {
      return fail(
        'INVALID_COLUMN_NAME',
        'Column identifier contains an empty qualified segment.',
        { columnName: rawColumnName }
      );
    }

    if (dialect === 'sqlserver') {
      const escaped = part.replace(/\]/g, ']]');
      formattedParts.push(`[${escaped}]`);
    } else {
      const isBareValid =
        quoteMode === 'auto' &&
        /^[a-z_][a-z0-9_$]*$/.test(part) &&
        !PG_RESERVED_WORDS.has(part);
      if (isBareValid) {
        formattedParts.push(part);
      } else {
        const escaped = part.replace(/"/g, '""');
        formattedParts.push(`"${escaped}"`);
      }
    }
  }

  return ok(formattedParts.join('.'));
}

export function escapeSqlStringLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

export function compareDecimalStrings(leftRaw: string, rightRaw: string): number {
  const parseDecimal = (raw: string) => {
    let s = raw.trim();
    let negative = false;
    if (s.startsWith('-')) {
      negative = true;
      s = s.slice(1);
    } else if (s.startsWith('+')) {
      s = s.slice(1);
    }
    const dotIdx = s.indexOf('.');
    const intRaw = dotIdx >= 0 ? s.slice(0, dotIdx) : s;
    const fracRaw = dotIdx >= 0 ? s.slice(dotIdx + 1) : '';
    const intClean = intRaw.replace(/^0+/, '') || '0';
    const fracClean = fracRaw.replace(/0+$/, '');
    const isZero = intClean === '0' && fracClean === '';
    return {
      negative: isZero ? false : negative,
      intClean,
      fracClean,
    };
  };

  const a = parseDecimal(leftRaw);
  const b = parseDecimal(rightRaw);

  if (a.negative !== b.negative) {
    return a.negative ? -1 : 1;
  }

  let cmp = 0;
  if (a.intClean.length !== b.intClean.length) {
    cmp = a.intClean.length < b.intClean.length ? -1 : 1;
  } else if (a.intClean !== b.intClean) {
    cmp = a.intClean < b.intClean ? -1 : 1;
  } else if (a.fracClean !== b.fracClean) {
    cmp = a.fracClean < b.fracClean ? -1 : 1;
  }

  return a.negative ? -cmp : cmp;
}

function compareCodePoints(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function formatInListBody(items: string[], itemsPerLine: number): string {
  const safeWrap = Number.isFinite(itemsPerLine) && itemsPerLine > 0 ? Math.floor(itemsPerLine) : 0;
  if (safeWrap === 0 || items.length <= safeWrap) {
    if (safeWrap === 1 && items.length > 1) {
      return `(\n  ${items.join(',\n  ')}\n)`;
    }
    return `(${items.join(', ')})`;
  }

  const lines: string[] = [];
  for (let i = 0; i < items.length; i += safeWrap) {
    const chunk = items.slice(i, i + safeWrap);
    lines.push(`  ${chunk.join(', ')}`);
  }
  return `(\n${lines.join(',\n')}\n)`;
}

export function generateSqlIn(
  rawInput: string,
  partialOptions: Partial<SqlInOptions> = {}
): ToolResult<SqlInOutput> {
  const options: SqlInOptions = {
    ...DEFAULT_SQL_IN_OPTIONS,
    ...partialOptions,
  };

  const sizeCheck = checkTextSizeLimit(rawInput, F101_LIMITS.MAX_TEXT_BYTES);
  if (!sizeCheck.allowed) {
    return fail(
      'INPUT_TOO_LARGE',
      `Input size (${formatBytes(sizeCheck.bytes)}) exceeds maximum allowed limit (${formatBytes(sizeCheck.maxBytes)}).`,
      { bytes: sizeCheck.bytes, maxBytes: sizeCheck.maxBytes }
    );
  }

  const colResult = formatSqlIdentifier(
    options.columnName,
    options.dialect,
    options.quoteIdentifiers
  );
  if (!colResult.ok) {
    return colResult;
  }
  const qualifiedColumn = colResult.data;

  const normalizedInput = rawInput.replace(/\r\n|\r/g, '\n');
  if (normalizedInput.trim().length === 0) {
    return fail('EMPTY_INPUT', 'Provide at least one value to generate a valid SQL IN clause.');
  }

  const detectedDelimiter =
    options.delimiter === 'auto' ? detectSqlInDelimiter(normalizedInput) : options.delimiter;

  const rawTokens = splitByDelimiter(normalizedInput, detectedDelimiter);
  const processedTokens: string[] = [];

  for (const rawToken of rawTokens) {
    const token = options.trimItems ? rawToken.trim() : rawToken;
    if (options.ignoreEmpty && token.trim().length === 0) {
      continue;
    }
    processedTokens.push(token);
  }

  if (processedTokens.length === 0) {
    return fail('EMPTY_INPUT', 'Provide at least one non-empty value to generate a SQL IN clause.');
  }

  if (processedTokens.length > F101_LIMITS.MAX_ITEMS) {
    return fail(
      'TOO_MANY_ITEMS',
      `List contains ${processedTokens.length} items, exceeding the safety limit of ${F101_LIMITS.MAX_ITEMS}.`,
      { count: processedTokens.length, maxItems: F101_LIMITS.MAX_ITEMS }
    );
  }

  let nullCount = 0;
  const nonNullValues: string[] = [];
  const invalidNumerics: InvalidNumericEntry[] = [];
  const orderedRecords: Array<{ kind: 'null' } | { kind: 'value'; raw: string }> = [];

  for (let idx = 0; idx < processedTokens.length; idx++) {
    const token = processedTokens[idx] ?? '';
    const isNullToken = token.trim().toUpperCase() === 'NULL';

    if (isNullToken && options.nullHandling !== 'treat_as_literal') {
      nullCount++;
      orderedRecords.push({ kind: 'null' });
      continue;
    }

    if (options.valueMode === 'numeric') {
      const numericCandidate = token.trim();
      if (!STRICT_NUMERIC_REGEX.test(numericCandidate)) {
        invalidNumerics.push({ index: idx + 1, value: token });
        continue;
      }
      nonNullValues.push(numericCandidate);
      orderedRecords.push({ kind: 'value', raw: numericCandidate });
    } else {
      if (isNullToken) {
        nullCount++;
      }
      nonNullValues.push(token);
      orderedRecords.push({ kind: 'value', raw: token });
    }
  }

  if (invalidNumerics.length > 0) {
    const preview = invalidNumerics
      .slice(0, 8)
      .map((entry) => `#${entry.index} "${entry.value}"`)
      .join(', ');
    const suffix =
      invalidNumerics.length > 8 ? ` (+${invalidNumerics.length - 8} more)` : '';
    return fail(
      'INVALID_NUMERIC_VALUES',
      `Invalid numeric values detected (${invalidNumerics.length}): ${preview}${suffix}.`,
      {
        count: invalidNumerics.length,
        offending: invalidNumerics.slice(0, 25),
        preview: `${preview}${suffix}`,
      }
    );
  }

  if (nullCount > 0 && options.nullHandling === 'emit_is_null' && !qualifiedColumn) {
    return fail(
      'COLUMN_REQUIRED_FOR_IS_NULL',
      'A column name is required to emit explicit IS NULL / IS NOT NULL SQL predicates.'
    );
  }

  const warnings: string[] = [];
  const warningItems: SqlInWarningItem[] = [];

  // Deduplication and ordering
  let duplicatesRemovedCount = 0;
  let keptNonNullValues: string[] = [];
  let includeInlineNull = false;
  const formattedItems: string[] = [];

  if (options.nullHandling === 'detect_warn' && nullCount > 0) {
    // Keep inline SQL NULL token(s) in order or deduplicated, and warn about 3-valued logic
    const seenValues = new Set<string>();
    let seenNull = false;
    const sequence: Array<{ kind: 'null' } | { kind: 'value'; raw: string }> = [];

    for (const rec of orderedRecords) {
      if (rec.kind === 'null') {
        if (options.deduplicate) {
          if (seenNull) {
            duplicatesRemovedCount++;
            continue;
          }
          seenNull = true;
        }
        includeInlineNull = true;
        sequence.push(rec);
      } else {
        if (options.deduplicate) {
          if (seenValues.has(rec.raw)) {
            duplicatesRemovedCount++;
            continue;
          }
          seenValues.add(rec.raw);
        }
        keptNonNullValues.push(rec.raw);
        sequence.push(rec);
      }
    }

    if (options.sortOrder !== 'preserve') {
      const sortedVals = [...keptNonNullValues].sort((a, b) => {
        const cmp =
          options.valueMode === 'numeric'
            ? compareDecimalStrings(a, b)
            : compareCodePoints(a, b);
        return options.sortOrder === 'asc' ? cmp : -cmp;
      });
      for (const v of sortedVals) {
        formattedItems.push(
          options.valueMode === 'numeric' ? v : escapeSqlStringLiteral(v)
        );
      }
      const nullSlots = options.deduplicate ? (includeInlineNull ? 1 : 0) : nullCount;
      for (let n = 0; n < nullSlots; n++) {
        formattedItems.push('NULL');
      }
    } else {
      for (const rec of sequence) {
        if (rec.kind === 'null') {
          formattedItems.push('NULL');
        } else {
          formattedItems.push(
            options.valueMode === 'numeric' ? rec.raw : escapeSqlStringLiteral(rec.raw)
          );
        }
      }
    }

    warningItems.push({
      code: 'NULL_THREE_VALUED_LOGIC',
      params: { count: nullCount, operator: options.operator },
    });
    warnings.push(
      `Detected ${nullCount} literal NULL token(s). In SQL three-valued logic, "${options.operator} (..., NULL)" never matches NULL rows${options.operator === 'NOT IN' ? ' and evaluates to UNKNOWN (returning 0 rows)' : ''}. Use IS NULL / IS NOT NULL predicates instead.`
    );
  } else {
    // Either no NULLs, or emit_is_null (NULL separated into IS NULL / IS NOT NULL), or treat_as_literal
    if (options.deduplicate) {
      const seen = new Set<string>();
      for (const val of nonNullValues) {
        if (seen.has(val)) {
          duplicatesRemovedCount++;
          continue;
        }
        seen.add(val);
        keptNonNullValues.push(val);
      }
      if (options.nullHandling === 'emit_is_null' && nullCount > 1) {
        duplicatesRemovedCount += nullCount - 1;
      }
    } else {
      keptNonNullValues = [...nonNullValues];
    }

    if (options.sortOrder !== 'preserve') {
      keptNonNullValues.sort((a, b) => {
        const cmp =
          options.valueMode === 'numeric'
            ? compareDecimalStrings(a, b)
            : compareCodePoints(a, b);
        return options.sortOrder === 'asc' ? cmp : -cmp;
      });
    }

    for (const val of keptNonNullValues) {
      formattedItems.push(
        options.valueMode === 'numeric' ? val : escapeSqlStringLiteral(val)
      );
    }

    if (nullCount > 0 && options.nullHandling === 'emit_is_null') {
      warningItems.push({
        code: 'NULL_CONVERTED_TO_PREDICATE',
        params: { count: nullCount, operator: options.operator },
      });
      warnings.push(
        `Converted ${nullCount} literal NULL token(s) into an explicit ${options.operator === 'IN' ? 'OR ... IS NULL' : 'AND ... IS NOT NULL'} predicate.`
      );
    } else if (nullCount > 0 && options.nullHandling === 'treat_as_literal') {
      warningItems.push({
        code: 'NULL_QUOTED_AS_TEXT',
        params: { count: nullCount },
      });
      warnings.push(
        `Quoted ${nullCount} literal "NULL" token(s) as plain text strings ('NULL').`
      );
    }
  }

  let sql = '';
  if (options.nullHandling === 'emit_is_null' && nullCount > 0 && qualifiedColumn) {
    const nullPredicate =
      options.operator === 'IN'
        ? `${qualifiedColumn} IS NULL`
        : `${qualifiedColumn} IS NOT NULL`;
    if (formattedItems.length === 0) {
      sql = nullPredicate;
    } else {
      const listBody = formatInListBody(formattedItems, options.itemsPerLine);
      const joiner = options.operator === 'IN' ? 'OR' : 'AND';
      sql = `(${qualifiedColumn} ${options.operator} ${listBody} ${joiner} ${nullPredicate})`;
    }
  } else {
    if (formattedItems.length === 0) {
      return fail('EMPTY_INPUT', 'No valid SQL values remained after filtering.');
    }
    const listBody = formatInListBody(formattedItems, options.itemsPerLine);
    sql = qualifiedColumn
      ? `${qualifiedColumn} ${options.operator} ${listBody}`
      : `${options.operator} ${listBody}`;
  }

  const finalItemCount =
    formattedItems.length +
    (options.nullHandling === 'emit_is_null' && nullCount > 0 && formattedItems.length === 0
      ? 1
      : 0);

  if (formattedItems.length > F101_LIMITS.LARGE_LIST_WARNING_THRESHOLD) {
    warningItems.push({
      code: 'LARGE_IN_CLAUSE',
      params: {
        count: formattedItems.length,
        threshold: F101_LIMITS.LARGE_LIST_WARNING_THRESHOLD,
      },
    });
    warnings.push(
      `Generated list contains ${formattedItems.length} literals (exceeds ${F101_LIMITS.LARGE_LIST_WARNING_THRESHOLD}). Large IN clauses can hit query planner or parameter limits; consider a temporary table, VALUES CTE, or array parameter.`
    );
  }

  const uniqueDistinctSet = new Set(nonNullValues);
  const uniqueValueCount =
    uniqueDistinctSet.size +
    (nullCount > 0 && options.nullHandling !== 'treat_as_literal' ? 1 : 0);

  return ok(
    {
      sql,
      formattedItems,
      detectedDelimiter,
      qualifiedColumn,
      hasNullToken: nullCount > 0,
      nullCount,
      totalParsedCount: processedTokens.length,
      uniqueValueCount,
      duplicatesRemovedCount,
      finalItemCount,
      warningItems,
    },
    warnings
  );
}
