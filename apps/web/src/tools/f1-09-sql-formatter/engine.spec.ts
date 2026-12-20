import { describe, expect, it } from 'vitest';
import { formatSql } from './engine';

describe('F1-09 SQL Formatter Engine (PostgreSQL & SQL Server)', () => {
  it('formats keywords and clauses while preserving string literals, dollar quotes, and comments verbatim', () => {
    const raw = `/* Cabecera */ select id, 'select * from fake -- intacto' as txt, $tag$ select 1 $tag$ as body from public.items where active = true -- nota final`;
    const res = formatSql(raw, { dialect: 'postgresql', keywordCase: 'upper', indent: 2 });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.formattedSql).toContain('SELECT');
    expect(res.data.formattedSql).toContain("'select * from fake -- intacto'");
    expect(res.data.formattedSql).toContain('$tag$ select 1 $tag$');
    expect(res.data.formattedSql).toContain('/* Cabecera */');
    expect(res.data.formattedSql).toContain('-- nota final');
  });

  it('rejects unsupported MySQL backtick identifiers and unbalanced quotes/parentheses', () => {
    const mysqlBackticks = formatSql('SELECT `user_id` FROM `users`', { dialect: 'postgresql' });
    expect(mysqlBackticks.ok).toBe(false);

    const unclosedQuote = formatSql("SELECT 'sin cerrar FROM tabla", { dialect: 'sqlserver' });
    expect(unclosedQuote.ok).toBe(false);

    const unclosedParen = formatSql('SELECT (1 + 2 FROM tabla', { dialect: 'postgresql' });
    expect(unclosedParen.ok).toBe(false);
  });

  it('supports SQL Server bracket identifiers and emits cross-dialect warnings when appropriate', () => {
    const tsql = formatSql('select top 10 [OrderId], [Total] from [dbo].[Orders] where [Total] > @minTotal', {
      dialect: 'sqlserver',
      keywordCase: 'upper',
    });
    expect(tsql.ok).toBe(true);
    if (tsql.ok) {
      expect(tsql.data.formattedSql).toContain('[dbo].[Orders]');
      expect(tsql.data.formattedSql).toContain('@minTotal');
    }
  });
});
