import { describe, expect, it } from 'vitest';
import { F101_LIMITS, generateSqlIn } from './engine';

describe('F1-01 SQL IN Clause Generator Engine', () => {
  it('escapes single quotes accurately in text mode', () => {
    const res = generateSqlIn("O'Reilly\nD'Artagnan's Book\nPlain", {
      delimiter: 'newline',
      valueMode: 'text',
      itemsPerLine: 0,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.sql).toBe("IN ('O''Reilly', 'D''Artagnan''s Book', 'Plain')");
  });

  it('rejects empty or whitespace-only input and never generates empty IN ()', () => {
    const emptyRes = generateSqlIn('');
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) {
      expect(emptyRes.code).toBe('EMPTY_INPUT');
    }

    const spacesRes = generateSqlIn('   \n  \t \r\n   ');
    expect(spacesRes.ok).toBe(false);
    if (!spacesRes.ok) {
      expect(spacesRes.code).toBe('EMPTY_INPUT');
    }

    const commasRes = generateSqlIn(', , ,', { delimiter: 'comma' });
    expect(commasRes.ok).toBe(false);
    if (!commasRes.ok) {
      expect(commasRes.code).toBe('EMPTY_INPUT');
    }
  });

  it('validates numeric mode strictly and lists offending values without partial output', () => {
    const badRes = generateSqlIn('100\n205.5\n12abc\n-42\n$99', {
      valueMode: 'numeric',
      delimiter: 'newline',
    });

    expect(badRes.ok).toBe(false);
    if (!badRes.ok) {
      expect(badRes.code).toBe('INVALID_NUMERIC_VALUES');
      expect(badRes.message).toContain('12abc');
      expect(badRes.message).toContain('$99');
    }

    const validRes = generateSqlIn('100, -42.5, 0, 9007199254740993, 9007199254740992', {
      valueMode: 'numeric',
      delimiter: 'comma',
      sortOrder: 'asc',
      itemsPerLine: 0,
    });

    expect(validRes.ok).toBe(true);
    if (!validRes.ok) return;
    expect(validRes.data.sql).toBe(
      'IN (-42.5, 0, 100, 9007199254740992, 9007199254740993)'
    );
  });

  it('preserves original order when requested and deduplicates optional duplicates', () => {
    const input = 'zeta\nalpha\nmu\nalpha\nbeta\nzeta';
    const dedupPreserve = generateSqlIn(input, {
      deduplicate: true,
      sortOrder: 'preserve',
      itemsPerLine: 0,
    });

    expect(dedupPreserve.ok).toBe(true);
    if (!dedupPreserve.ok) return;
    expect(dedupPreserve.data.sql).toBe("IN ('zeta', 'alpha', 'mu', 'beta')");
    expect(dedupPreserve.data.duplicatesRemovedCount).toBe(2);

    const keepAllPreserve = generateSqlIn(input, {
      deduplicate: false,
      sortOrder: 'preserve',
      itemsPerLine: 0,
    });
    expect(keepAllPreserve.ok).toBe(true);
    if (!keepAllPreserve.ok) return;
    expect(keepAllPreserve.data.sql).toBe(
      "IN ('zeta', 'alpha', 'mu', 'alpha', 'beta', 'zeta')"
    );
  });

  it('formats column names properly for PostgreSQL and SQL Server dialects and NOT IN', () => {
    const pgBare = generateSqlIn('10, 20', {
      valueMode: 'numeric',
      columnName: 'orders.customer_id',
      dialect: 'postgresql',
      operator: 'NOT IN',
      itemsPerLine: 0,
    });
    expect(pgBare.ok).toBe(true);
    if (pgBare.ok) {
      expect(pgBare.data.sql).toBe('orders.customer_id NOT IN (10, 20)');
    }

    const pgQuoted = generateSqlIn('10, 20', {
      valueMode: 'numeric',
      columnName: 'public.Order Items.User',
      dialect: 'postgresql',
      itemsPerLine: 0,
    });
    expect(pgQuoted.ok).toBe(true);
    if (pgQuoted.ok) {
      expect(pgQuoted.data.sql).toBe('public."Order Items"."User" IN (10, 20)');
    }

    const mssql = generateSqlIn('10, 20', {
      valueMode: 'numeric',
      columnName: 'dbo.Orders.OrderId',
      dialect: 'sqlserver',
      operator: 'IN',
      itemsPerLine: 0,
    });
    expect(mssql.ok).toBe(true);
    if (mssql.ok) {
      expect(mssql.data.sql).toBe('[dbo].[Orders].[OrderId] IN (10, 20)');
    }
  });

  it('detects NULL tokens and warns about three-valued logic or emits safe IS NULL predicates', () => {
    const warnMode = generateSqlIn('active\nnull\npending', {
      nullHandling: 'detect_warn',
      operator: 'NOT IN',
      columnName: 'status',
      itemsPerLine: 0,
    });

    expect(warnMode.ok).toBe(true);
    if (warnMode.ok) {
      expect(warnMode.data.hasNullToken).toBe(true);
      expect(warnMode.data.sql).toBe("status NOT IN ('active', NULL, 'pending')");
      expect(
        warnMode.data.warningItems.some((w) => w.code === 'NULL_THREE_VALUED_LOGIC')
      ).toBe(true);
      expect(warnMode.warnings.length).toBeGreaterThan(0);
    }

    const predicateIn = generateSqlIn('active\nNULL\npending', {
      nullHandling: 'emit_is_null',
      operator: 'IN',
      columnName: 'status',
      itemsPerLine: 0,
    });
    expect(predicateIn.ok).toBe(true);
    if (predicateIn.ok) {
      expect(predicateIn.data.sql).toBe("(status IN ('active', 'pending') OR status IS NULL)");
    }

    const predicateNotIn = generateSqlIn('active\nNULL', {
      nullHandling: 'emit_is_null',
      operator: 'NOT IN',
      columnName: 'status',
      itemsPerLine: 0,
    });
    expect(predicateNotIn.ok).toBe(true);
    if (predicateNotIn.ok) {
      expect(predicateNotIn.data.sql).toBe("(status NOT IN ('active') AND status IS NOT NULL)");
    }

    const onlyNullPredicate = generateSqlIn('NULL\nnull', {
      nullHandling: 'emit_is_null',
      operator: 'IN',
      columnName: 'deleted_at',
      itemsPerLine: 0,
    });
    expect(onlyNullPredicate.ok).toBe(true);
    if (onlyNullPredicate.ok) {
      expect(onlyNullPredicate.data.sql).toBe('deleted_at IS NULL');
    }
  });

  it('warns on lists larger than 1,000 items and enforces MAX_SQL_ROWS (50,000)', () => {
    const thousandAndFive = Array.from({ length: 1005 }, (_, i) => String(i + 1)).join('\n');
    const largeRes = generateSqlIn(thousandAndFive, {
      valueMode: 'numeric',
      itemsPerLine: 0,
    });
    expect(largeRes.ok).toBe(true);
    if (largeRes.ok) {
      expect(largeRes.data.warningItems.some((w) => w.code === 'LARGE_IN_CLAUSE')).toBe(true);
    }

    const overMax = Array.from(
      { length: F101_LIMITS.MAX_ITEMS + 1 },
      (_, i) => String(i)
    ).join('\n');
    const blockedRes = generateSqlIn(overMax, { valueMode: 'numeric' });
    expect(blockedRes.ok).toBe(false);
    if (!blockedRes.ok) {
      expect(blockedRes.code).toBe('TOO_MANY_ITEMS');
    }
  });

  it('supports Unicode values, auto delimiter detection, line wrapping, and determinism', () => {
    const unicodeInput = 'México;São Paulo;München;東京';
    const r1 = generateSqlIn(unicodeInput, {
      delimiter: 'auto',
      itemsPerLine: 2,
    });
    const r2 = generateSqlIn(unicodeInput, {
      delimiter: 'auto',
      itemsPerLine: 2,
    });

    expect(r1).toEqual(r2);
    expect(r1.ok).toBe(true);
    if (r1.ok) {
      expect(r1.data.detectedDelimiter).toBe('semicolon');
      expect(r1.data.sql).toBe("IN (\n  'México', 'São Paulo',\n  'München', '東京'\n)");
    }
  });
});
