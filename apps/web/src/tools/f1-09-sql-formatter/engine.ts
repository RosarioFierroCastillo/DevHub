import { fail, ok, type SqlDialect, type ToolResult } from '@/core/contracts';
import { checkTextSizeLimit, formatBytes } from '@/core/limits';
import {
  DEFAULT_SQL_FORMATTER_OPTIONS,
  SQL_FORMATTER_LIMITS,
  type SqlFormatOutput,
  type SqlFormatterOptions,
  type SqlKeywordCase,
  type SqlToken,
} from './schema';

const SQL_KEYWORDS = new Set<string>([
  'ADD',
  'ALL',
  'ALTER',
  'AND',
  'ANY',
  'AS',
  'ASC',
  'AUTHORIZATION',
  'BACKUP',
  'BEGIN',
  'BETWEEN',
  'BIGINT',
  'BINARY',
  'BIT',
  'BOOLEAN',
  'BREAK',
  'BROWSE',
  'BULK',
  'BY',
  'CASCADE',
  'CASE',
  'CAST',
  'CATCH',
  'CHAR',
  'CHARACTER',
  'CHECK',
  'CHECKPOINT',
  'CLOSE',
  'CLUSTERED',
  'COALESCE',
  'COLLATE',
  'COLUMN',
  'COMMIT',
  'COMPUTE',
  'CONFLICT',
  'CONSTRAINT',
  'CONTAINS',
  'CONTINUE',
  'CONVERT',
  'COUNT',
  'CREATE',
  'CROSS',
  'CURRENT',
  'CURRENT_DATE',
  'CURRENT_TIME',
  'CURRENT_TIMESTAMP',
  'CURRENT_USER',
  'CURSOR',
  'DATABASE',
  'DATE',
  'DATETIME',
  'DATETIME2',
  'DATETIMEOFFSET',
  'DEALLOCATE',
  'DEC',
  'DECIMAL',
  'DECLARE',
  'DEFAULT',
  'DELETE',
  'DENY',
  'DESC',
  'DISTINCT',
  'DO',
  'DOUBLE',
  'DROP',
  'DUMP',
  'ELSE',
  'END',
  'ERRLVL',
  'ESCAPE',
  'EXCEPT',
  'EXEC',
  'EXECUTE',
  'EXISTS',
  'EXIT',
  'EXPLAIN',
  'EXTERNAL',
  'EXTRACT',
  'FALSE',
  'FETCH',
  'FILE',
  'FILLFACTOR',
  'FILTER',
  'FIRST',
  'FLOAT',
  'FOLLOWING',
  'FOR',
  'FOREIGN',
  'FREETEXT',
  'FROM',
  'FULL',
  'FUNCTION',
  'GENERATED',
  'GO',
  'GOTO',
  'GRANT',
  'GROUP',
  'GROUPS',
  'HAVING',
  'HOLDLOCK',
  'IDENTITY',
  'IDENTITY_INSERT',
  'IF',
  'ILIKE',
  'IN',
  'INCLUDE',
  'INDEX',
  'INNER',
  'INSERT',
  'INT',
  'INTEGER',
  'INTERSECT',
  'INTERVAL',
  'INTO',
  'IS',
  'ISNULL',
  'JOIN',
  'JSON',
  'JSONB',
  'KEY',
  'KILL',
  'LATERAL',
  'LAST',
  'LEADING',
  'LEFT',
  'LIKE',
  'LIMIT',
  'LINENO',
  'LOAD',
  'LOCAL',
  'LOCK',
  'Matched',
  'MATCHED',
  ' MATERIALIZED',
  'MATERIALIZED',
  'MAX',
  'MERGE',
  'MIN',
  'NATIONAL',
  'NATURAL',
  'NCHAR',
  'NEXT',
  'NOCHECK',
  'NOLOCK',
  'NONCLUSTERED',
  'NOT',
  'NOTHING',
  'NULL',
  'NULLIF',
  'NULLS',
  'NUMERIC',
  'NVARCHAR',
  'OF',
  'OFF',
  'OFFSET',
  'OFFSETS',
  'ON',
  'ONLY',
  'OPEN',
  'OPTION',
  'OR',
  'ORDER',
  'OUT',
  'OUTER',
  'OUTPUT',
  'OVER',
  'OVERLAPS',
  'PARTITION',
  'PERCENT',
  'PIVOT',
  'PLAN',
  'PLACING',
  'PRECEDING',
  'PRECISION',
  'PRIMARY',
  'PRINT',
  'PROC',
  'PROCEDURE',
  'PUBLIC',
  'RAISERROR',
  'RANGE',
  'READ',
  'READTEXT',
  'REAL',
  'RECONFIGURE',
  'RECURSIVE',
  'REFERENCES',
  'RELEASE',
  'RENAME',
  'REPEATABLE',
  'REPLACE',
  'REPLICATION',
  'RESTORE',
  'RESTRICT',
  'RETURN',
  'RETURNING',
  'RETURNS',
  'REVERT',
  'REVOKE',
  'RIGHT',
  'ROLLBACK',
  'ROW',
  'ROWCOUNT',
  'ROWGUIDCOL',
  'ROWS',
  'RULE',
  'SAVE',
  'SAVEPOINT',
  'SCHEMA',
  'SELECT',
  'SEQUENCE',
  'SERIAL',
  'SERIALIZABLE',
  'SESSION_USER',
  'SET',
  'SETUSER',
  'SHARE',
  'SHOW',
  'SHUTDOWN',
  'SIMILAR',
  'SMALLINT',
  'SOME',
  'SUM',
  'SYMMETRIC',
  'SYSTEM_USER',
  'TABLE',
  'TABLESAMPLE',
  'TEMP',
  'TEMPORARY',
  'TEXT',
  'TEXTSIZE',
  'THEN',
  'TIES',
  'TIME',
  'TIMESTAMP',
  'TIMESTAMPTZ',
  'TO',
  'TOP',
  'TRAILING',
  'TRAN',
  'TRANSACTION',
  'TRIGGER',
  'TRUE',
  'TRUNCATE',
  'TRY',
  'TSEQUAL',
  'UNBOUNDED',
  'UNCOMMITTED',
  'UNION',
  'UNIQUE',
  'UNIQUEIDENTIFIER',
  'UNLOGGED',
  'UNPIVOT',
  'UPDATE',
  'UPDATETEXT',
  'USE',
  'USER',
  'USING',
  'UUID',
  'VACUUM',
  'VALUES',
  'VARCHAR',
  'VARIADIC',
  'VARYING',
  'VERBOSE',
  'VIEW',
  'WAITFOR',
  'WHEN',
  'WHERE',
  'WHILE',
  'WINDOW',
  'WITH',
  'WITHIN',
  'WITHOUT',
  'WORK',
  'WRITETEXT',
  'XML',
  'ZONE',
]);

const MULTI_CHAR_OPERATORS = [
  '#>>',
  '->>',
  '<=>',
  '!~*',
  '::',
  '->',
  '#>',
  '@>',
  '<@',
  '??',
  '?|',
  '?&',
  '||',
  '<>',
  '!=',
  '>=',
  '<=',
  ':=',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '~*',
  '!~',
  '<<',
  '>>',
];

const SINGLE_CHAR_OPERATORS = new Set<string>(['=', '<', '>', '+', '-', '*', '/', '%', '&', '|', '^', '~', '!']);
const PUNCTUATION_CHARS = new Set<string>(['(', ')', ',', ';', '.']);

function isAsciiLetter(ch: string): boolean {
  return (ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z');
}

function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

function isIdentStart(ch: string): boolean {
  return isAsciiLetter(ch) || ch === '_' || ch === '#' || ch.charCodeAt(0) >= 0x80;
}

function isIdentPart(ch: string): boolean {
  return isIdentStart(ch) || isDigit(ch) || ch === '$';
}

export interface TokenizeResult {
  ok: true;
  tokens: SqlToken[];
}

export interface TokenizeError {
  ok: false;
  code: string;
  message: string;
  line: number;
  column: number;
}

/**
 * Deterministic SQL tokenizer preserving 100% verbatim literals, comments,
 * dollar-quoted strings, quoted/bracketed identifiers, parameters, numbers, and operators.
 */
export function tokenizeSql(input: string, dialect: SqlDialect): TokenizeResult | TokenizeError {
  const src = input.startsWith('\uFEFF') ? input.slice(1) : input;
  const tokens: SqlToken[] = [];
  let pos = 0;
  let line = 1;
  let col = 1;

  function advance(count: number = 1): void {
    for (let k = 0; k < count && pos < src.length; k++) {
      if (src[pos] === '\n') {
        line++;
        col = 1;
      } else {
        col++;
      }
      pos++;
    }
  }

  while (pos < src.length) {
    const startPos = pos;
    const startLine = line;
    const startCol = col;
    const ch = src[pos] ?? '';

    // 1. Whitespace
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      while (pos < src.length) {
        const w = src[pos];
        if (w === ' ' || w === '\t' || w === '\r' || w === '\n') {
          advance(1);
        } else {
          break;
        }
      }
      const raw = src.slice(startPos, pos);
      tokens.push({ kind: 'whitespace', raw, upper: '', line: startLine, column: startCol });
      continue;
    }

    // 2. Reject MySQL/MariaDB backtick identifiers explicitly
    if (ch === '`') {
      return {
        ok: false,
        code: 'UNSUPPORTED_MYSQL_BACKTICK',
        message: `Identificador con acento grave (\`...\`) detectado en línea ${startLine}, columna ${startCol}. La sintaxis de MySQL/MariaDB no está soportada en el dialecto '${dialect}' (usa comillas dobles en PostgreSQL o corchetes en SQL Server).`,
        line: startLine,
        column: startCol,
      };
    }

    // 3. Line comment -- ...
    if (ch === '-' && src[pos + 1] === '-') {
      advance(2);
      while (pos < src.length && src[pos] !== '\n') {
        advance(1);
      }
      // Trim trailing \r inside raw line comment so normalized \n formatting never duplicates CR
      let raw = src.slice(startPos, pos);
      if (raw.endsWith('\r')) {
        raw = raw.slice(0, -1);
      }
      tokens.push({ kind: 'line-comment', raw, upper: '', line: startLine, column: startCol });
      continue;
    }

    // 4. Block comment /* ... */ (supports nested comments in PostgreSQL/SQL Server)
    if (ch === '/' && src[pos + 1] === '*') {
      advance(2);
      let depth = 1;
      while (pos < src.length && depth > 0) {
        if (src[pos] === '/' && src[pos + 1] === '*') {
          depth++;
          advance(2);
        } else if (src[pos] === '*' && src[pos + 1] === '/') {
          depth--;
          advance(2);
        } else {
          advance(1);
        }
      }
      if (depth > 0) {
        return {
          ok: false,
          code: 'UNCLOSED_BLOCK_COMMENT',
          message: `Comentario de bloque '/*' sin cerrar abierto en línea ${startLine}, columna ${startCol}.`,
          line: startLine,
          column: startCol,
        };
      }
      const raw = src.slice(startPos, pos);
      tokens.push({ kind: 'block-comment', raw, upper: '', line: startLine, column: startCol });
      continue;
    }

    // 5. National / typed string literals: N'...', E'...', B'...', X'...' or plain '...'
    const nextCh = src[pos + 1];
    const isPrefixedString =
      (ch === 'N' || ch === 'n' || ch === 'E' || ch === 'e' || ch === 'B' || ch === 'b' || ch === 'X' || ch === 'x') &&
      nextCh === "'";
    if (ch === "'" || isPrefixedString) {
      const hasBackslashEscape = (ch === 'E' || ch === 'e') && nextCh === "'";
      if (isPrefixedString) {
        advance(2);
      } else {
        advance(1);
      }
      let closed = false;
      while (pos < src.length) {
        const cur = src[pos];
        if (hasBackslashEscape && cur === '\\') {
          advance(2);
          continue;
        }
        if (cur === "'") {
          if (src[pos + 1] === "'") {
            advance(2);
            continue;
          }
          advance(1);
          closed = true;
          break;
        }
        advance(1);
      }
      if (!closed) {
        return {
          ok: false,
          code: 'UNCLOSED_STRING_LITERAL',
          message: `Literal de cadena sin comilla simple de cierre abierto en línea ${startLine}, columna ${startCol}.`,
          line: startLine,
          column: startCol,
        };
      }
      const raw = src.slice(startPos, pos);
      tokens.push({ kind: 'string', raw, upper: '', line: startLine, column: startCol });
      continue;
    }

    // 6. Double-quoted identifier "..." (with "" escapes)
    if (ch === '"') {
      advance(1);
      let closed = false;
      while (pos < src.length) {
        if (src[pos] === '"') {
          if (src[pos + 1] === '"') {
            advance(2);
            continue;
          }
          advance(1);
          closed = true;
          break;
        }
        advance(1);
      }
      if (!closed) {
        return {
          ok: false,
          code: 'UNCLOSED_QUOTED_IDENTIFIER',
          message: `Identificador entre comillas dobles '"' sin cerrar abierto en línea ${startLine}, columna ${startCol}.`,
          line: startLine,
          column: startCol,
        };
      }
      const raw = src.slice(startPos, pos);
      tokens.push({ kind: 'quoted-ident', raw, upper: '', line: startLine, column: startCol });
      continue;
    }

    // 7. Bracketed identifier [...] (SQL Server or PG array slice)
    if (ch === '[') {
      // Distinguish PG array subscript like arr[1] vs SQL Server identifier [col]
      // Check previous non-whitespace token
      let prevSig: SqlToken | undefined;
      for (let i = tokens.length - 1; i >= 0; i--) {
        if (tokens[i]?.kind !== 'whitespace') {
          prevSig = tokens[i];
          break;
        }
      }
      const isPgSubscript =
        dialect === 'postgresql' &&
        prevSig !== undefined &&
        (prevSig.kind === 'word' ||
          prevSig.kind === 'quoted-ident' ||
          prevSig.raw === ')' ||
          prevSig.raw === ']') &&
        !SQL_KEYWORDS.has(prevSig.upper);

      if (isPgSubscript) {
        advance(1);
        tokens.push({ kind: 'punctuation', raw: '[', upper: '[', line: startLine, column: startCol });
        continue;
      }

      advance(1);
      let closed = false;
      while (pos < src.length) {
        if (src[pos] === ']') {
          if (src[pos + 1] === ']') {
            advance(2);
            continue;
          }
          advance(1);
          closed = true;
          break;
        }
        advance(1);
      }
      if (!closed) {
        return {
          ok: false,
          code: 'UNCLOSED_BRACKET_IDENTIFIER',
          message: `Identificador entre corchetes '[' sin cerrar abierto en línea ${startLine}, columna ${startCol}.`,
          line: startLine,
          column: startCol,
        };
      }
      const raw = src.slice(startPos, pos);
      tokens.push({ kind: 'bracket-ident', raw, upper: '', line: startLine, column: startCol });
      continue;
    }

    if (ch === ']') {
      advance(1);
      tokens.push({ kind: 'punctuation', raw: ']', upper: ']', line: startLine, column: startCol });
      continue;
    }

    // 8. Dollar-quoted strings $$...$$ or $tag$...$tag$, OR positional parameter $1
    if (ch === '$') {
      const afterDollar = src[pos + 1] ?? '';
      if (isDigit(afterDollar)) {
        advance(1);
        while (pos < src.length && isDigit(src[pos] ?? '')) {
          advance(1);
        }
        const raw = src.slice(startPos, pos);
        tokens.push({ kind: 'parameter', raw, upper: raw, line: startLine, column: startCol });
        continue;
      }

      // Match dollar tag: $$ or $[A-Za-z_][A-Za-z0-9_]*$
      let tagEnd = pos + 1;
      if (tagEnd < src.length && src[tagEnd] === '$') {
        // $$
      } else if (tagEnd < src.length && (isAsciiLetter(src[tagEnd] ?? '') || src[tagEnd] === '_')) {
        tagEnd++;
        while (
          tagEnd < src.length &&
          (isAsciiLetter(src[tagEnd] ?? '') || isDigit(src[tagEnd] ?? '') || src[tagEnd] === '_')
        ) {
          tagEnd++;
        }
      }

      if (tagEnd < src.length && src[tagEnd] === '$') {
        const delimiter = src.slice(pos, tagEnd + 1);
        advance(delimiter.length);
        const closeIdx = src.indexOf(delimiter, pos);
        if (closeIdx === -1) {
          return {
            ok: false,
            code: 'UNCLOSED_DOLLAR_STRING',
            message: `Cadena dollar-quoted '${delimiter}' sin cerrar abierta en línea ${startLine}, columna ${startCol}.`,
            line: startLine,
            column: startCol,
          };
        }
        advance(closeIdx - pos + delimiter.length);
        const raw = src.slice(startPos, pos);
        tokens.push({ kind: 'dollar-string', raw, upper: '', line: startLine, column: startCol });
        continue;
      }
    }

    // 9. Parameters @param / @@sysvar or :param (not ::)
    if (ch === '@') {
      const second = src[pos + 1] ?? '';
      if (second === '@') {
        advance(2);
        while (pos < src.length && isIdentPart(src[pos] ?? '')) {
          advance(1);
        }
        const raw = src.slice(startPos, pos);
        tokens.push({ kind: 'parameter', raw, upper: raw.toUpperCase(), line: startLine, column: startCol });
        continue;
      }
      if (isIdentStart(second) || isDigit(second)) {
        advance(1);
        while (pos < src.length && isIdentPart(src[pos] ?? '')) {
          advance(1);
        }
        const raw = src.slice(startPos, pos);
        tokens.push({ kind: 'parameter', raw, upper: raw, line: startLine, column: startCol });
        continue;
      }
    }

    if (ch === ':' && src[pos + 1] !== ':' && src[pos + 1] !== '=' && isIdentStart(src[pos + 1] ?? '')) {
      advance(1);
      while (pos < src.length && isIdentPart(src[pos] ?? '')) {
        advance(1);
      }
      const raw = src.slice(startPos, pos);
      tokens.push({ kind: 'parameter', raw, upper: raw, line: startLine, column: startCol });
      continue;
    }

    // 10. Multi-character operators (::, ->>, ->, <>, !=, >=, <=, etc.)
    let matchedOp: string | null = null;
    for (const op of MULTI_CHAR_OPERATORS) {
      if (src.startsWith(op, pos)) {
        matchedOp = op;
        break;
      }
    }
    if (matchedOp) {
      advance(matchedOp.length);
      tokens.push({ kind: 'operator', raw: matchedOp, upper: matchedOp, line: startLine, column: startCol });
      continue;
    }

    // 11. Numeric literals (integers, decimals, hex 0x..., scientific 1.5e-3)
    if (isDigit(ch) || (ch === '.' && isDigit(src[pos + 1] ?? ''))) {
      if (ch === '0' && (src[pos + 1] === 'x' || src[pos + 1] === 'X')) {
        advance(2);
        while (pos < src.length && /^[0-9a-fA-F]$/.test(src[pos] ?? '')) {
          advance(1);
        }
      } else {
        while (pos < src.length && isDigit(src[pos] ?? '')) {
          advance(1);
        }
        if (src[pos] === '.' && isDigit(src[pos + 1] ?? '')) {
          advance(1);
          while (pos < src.length && isDigit(src[pos] ?? '')) {
            advance(1);
          }
        }
        if (src[pos] === 'e' || src[pos] === 'E') {
          const expNext = src[pos + 1] ?? '';
          const expAfterSign = src[pos + 2] ?? '';
          if (isDigit(expNext)) {
            advance(1);
            while (pos < src.length && isDigit(src[pos] ?? '')) advance(1);
          } else if ((expNext === '+' || expNext === '-') && isDigit(expAfterSign)) {
            advance(2);
            while (pos < src.length && isDigit(src[pos] ?? '')) advance(1);
          }
        }
      }
      const raw = src.slice(startPos, pos);
      tokens.push({ kind: 'number', raw, upper: raw, line: startLine, column: startCol });
      continue;
    }

    // 12. Punctuation
    if (PUNCTUATION_CHARS.has(ch)) {
      advance(1);
      tokens.push({ kind: 'punctuation', raw: ch, upper: ch, line: startLine, column: startCol });
      continue;
    }

    // 13. Single-character operators (+ ? for JDBC/ODBC positional placeholder or jsonb)
    if (SINGLE_CHAR_OPERATORS.has(ch) || ch === '?') {
      advance(1);
      tokens.push({ kind: 'operator', raw: ch, upper: ch, line: startLine, column: startCol });
      continue;
    }

    // 14. Words (keywords or unquoted identifiers, including #temp / ##global_temp)
    if (isIdentStart(ch)) {
      advance(1);
      if (ch === '#' && src[pos] === '#') {
        advance(1);
      }
      while (pos < src.length && isIdentPart(src[pos] ?? '')) {
        advance(1);
      }
      const raw = src.slice(startPos, pos);
      tokens.push({ kind: 'word', raw, upper: raw.toUpperCase(), line: startLine, column: startCol });
      continue;
    }

    // Fallback: preserve any unexpected symbol without crashing
    advance(1);
    tokens.push({ kind: 'operator', raw: ch, upper: ch, line: startLine, column: startCol });
  }

  return { ok: true, tokens };
}

function validateParentheses(tokens: SqlToken[]): TokenizeError | null {
  const stack: SqlToken[] = [];
  for (const tok of tokens) {
    if (tok.kind === 'punctuation' && tok.raw === '(') {
      stack.push(tok);
    } else if (tok.kind === 'punctuation' && tok.raw === ')') {
      if (stack.length === 0) {
        return {
          ok: false,
          code: 'UNBALANCED_PARENTHESES',
          message: `Paréntesis de cierre ')' sin apertura correspondiente en línea ${tok.line}, columna ${tok.column}.`,
          line: tok.line,
          column: tok.column,
        };
      }
      stack.pop();
    }
  }
  if (stack.length > 0) {
    const unclosed = stack[stack.length - 1]!;
    return {
      ok: false,
      code: 'UNBALANCED_PARENTHESES',
      message: `Paréntesis de apertura '(' sin cerrar en línea ${unclosed.line}, columna ${unclosed.column}.`,
      line: unclosed.line,
      column: unclosed.column,
    };
  }
  return null;
}

function detectCrossDialectWarnings(tokens: SqlToken[], dialect: SqlDialect): string[] {
  const warnings = new Set<string>();
  const sig = tokens.filter(
    (t) => t.kind !== 'whitespace' && t.kind !== 'line-comment' && t.kind !== 'block-comment'
  );

  for (let i = 0; i < sig.length; i++) {
    const tok = sig[i]!;
    const prev = i > 0 ? sig[i - 1] : undefined;
    const next = i + 1 < sig.length ? sig[i + 1] : undefined;

    if (dialect === 'postgresql') {
      if (tok.kind === 'bracket-ident') {
        warnings.add(
          `Se detectó identificador con corchetes ${tok.raw} (propio de SQL Server) en modo PostgreSQL.`
        );
      }
      if (
        tok.kind === 'word' &&
        tok.upper === 'TOP' &&
        prev?.kind === 'word' &&
        (prev.upper === 'SELECT' || prev.upper === 'DISTINCT') &&
        (next?.kind === 'number' || next?.raw === '(')
      ) {
        warnings.add(
          'Se detectó cláusula SELECT TOP (propia de SQL Server) en modo PostgreSQL; PostgreSQL utiliza LIMIT.'
        );
      }
      if (tok.kind === 'word' && tok.upper === 'NOLOCK') {
        warnings.add(
          'Se detectó sugerencia NOLOCK (propia de T-SQL / SQL Server) en modo PostgreSQL.'
        );
      }
      if (tok.kind === 'word' && tok.upper === 'NVARCHAR') {
        warnings.add(
          'Se detectó tipo NVARCHAR (propio de SQL Server) en modo PostgreSQL; PostgreSQL utiliza VARCHAR o TEXT.'
        );
      }
    } else {
      // dialect === 'sqlserver'
      if (tok.kind === 'dollar-string') {
        warnings.add(
          'Se detectó cadena dollar-quoted ($$...$$, propia de PostgreSQL) en modo SQL Server.'
        );
      }
      if (tok.kind === 'operator' && tok.raw === '::') {
        warnings.add(
          "Se detectó operador de conversión '::' (propio de PostgreSQL) en modo SQL Server; T-SQL utiliza CAST o CONVERT."
        );
      }
      if (tok.kind === 'word' && tok.upper === 'ILIKE') {
        warnings.add(
          'Se detectó operador ILIKE (propio de PostgreSQL) en modo SQL Server.'
        );
      }
      if (tok.kind === 'word' && tok.upper === 'LIMIT' && next?.kind === 'number') {
        warnings.add(
          'Se detectó cláusula LIMIT (propia de PostgreSQL) en modo SQL Server; T-SQL utiliza TOP o OFFSET...FETCH.'
        );
      }
      if (tok.kind === 'word' && tok.upper === 'RETURNING') {
        warnings.add(
          'Se detectó cláusula RETURNING (propia de PostgreSQL) en modo SQL Server; T-SQL utiliza OUTPUT.'
        );
      }
      if (tok.kind === 'parameter' && tok.raw.startsWith('$')) {
        warnings.add(
          `Se detectó parámetro posicional ${tok.raw} (propio de PostgreSQL) en modo SQL Server; T-SQL utiliza @param.`
        );
      }
    }
  }

  return [...warnings];
}

function formatKeywordText(tok: SqlToken, keywordCase: SqlKeywordCase, prevDot: boolean): string {
  if (tok.kind !== 'word' || prevDot) {
    return tok.raw;
  }
  if (!SQL_KEYWORDS.has(tok.upper)) {
    return tok.raw;
  }
  if (keywordCase === 'upper') return tok.upper;
  if (keywordCase === 'lower') return tok.raw.toLowerCase();
  return tok.raw;
}

type ParenContext = 'clause' | 'inline';

const TOP_CLAUSE_STARTERS = new Set<string>([
  'SELECT',
  'FROM',
  'WHERE',
  'HAVING',
  'VALUES',
  'SET',
  'RETURNING',
  'OUTPUT',
  'LIMIT',
  'OFFSET',
  'FETCH',
  'FOR',
  'WINDOW',
  'INTO',
]);

const STATEMENT_STARTERS = new Set<string>([
  'WITH',
  'INSERT',
  'UPDATE',
  'DELETE',
  'CREATE',
  'ALTER',
  'DROP',
  'TRUNCATE',
  'MERGE',
  'BEGIN',
  'COMMIT',
  'ROLLBACK',
  'DECLARE',
  'EXEC',
  'EXECUTE',
  'GRANT',
  'REVOKE',
  'EXPLAIN',
]);

function needsSpaceBetween(prev: SqlToken, curr: SqlToken): boolean {
  if (curr.kind === 'punctuation') {
    if (curr.raw === ',' || curr.raw === ';' || curr.raw === ')' || curr.raw === '.' || curr.raw === ']') {
      return false;
    }
    if (curr.raw === '[') {
      return false;
    }
    if (curr.raw === '(') {
      // Function call: identifier/function immediately followed by '(' vs keyword followed by '('
      if (prev.kind === 'word') {
        const kwWithSpaceBeforeParen = new Set<string>([
          'IN',
          'VALUES',
          'WHERE',
          'AND',
          'OR',
          'NOT',
          'ON',
          'USING',
          'FROM',
          'JOIN',
          'AS',
          'SET',
          'SELECT',
          'EXISTS',
          'OVER',
          'FILTER',
          'WHEN',
          'THEN',
          'ELSE',
          'CASE',
          'CHECK',
          'WITH',
        ]);
        return kwWithSpaceBeforeParen.has(prev.upper);
      }
      if (prev.kind === 'operator') return true;
      if (prev.raw === ',') return true;
      return false;
    }
  }

  if (prev.kind === 'punctuation') {
    if (prev.raw === '(' || prev.raw === '.' || prev.raw === '[') {
      return false;
    }
    return true;
  }

  // PostgreSQL typecast :: has no spaces around it
  if (curr.kind === 'operator' && curr.raw === '::') return false;
  if (prev.kind === 'operator' && prev.raw === '::') return false;

  return true;
}

function formatCompactTokens(tokens: SqlToken[], keywordCase: SqlKeywordCase): string {
  const sig = tokens.filter((t) => t.kind !== 'whitespace');
  if (sig.length === 0) return '';

  let out = '';
  let prevTok: SqlToken | null = null;

  for (let i = 0; i < sig.length; i++) {
    const tok = sig[i]!;
    const prevWasDot = prevTok?.kind === 'punctuation' && prevTok.raw === '.';
    const text = formatKeywordText(tok, keywordCase, prevWasDot);

    if (prevTok !== null) {
      if (prevTok.kind === 'line-comment') {
        // A `--` line comment MUST terminate with a newline to preserve query semantics!
        out += '\n';
      } else if (needsSpaceBetween(prevTok, tok)) {
        out += ' ';
      }
    }

    out += text;
    prevTok = tok;
  }

  return out.trim();
}

export function formatSql(
  input: string,
  partialOptions?: Partial<SqlFormatterOptions>
): ToolResult<SqlFormatOutput> {
  const options: SqlFormatterOptions = {
    ...DEFAULT_SQL_FORMATTER_OPTIONS,
    ...partialOptions,
  };

  const sizeCheck = checkTextSizeLimit(input, SQL_FORMATTER_LIMITS.MAX_BYTES);
  if (!sizeCheck.allowed) {
    return fail(
      'INPUT_TOO_LARGE',
      `La consulta SQL excede el límite máximo de ${formatBytes(sizeCheck.maxBytes)} (${formatBytes(sizeCheck.bytes)}).`,
      { bytes: sizeCheck.bytes, maxBytes: sizeCheck.maxBytes }
    );
  }

  if (input.trim().length === 0) {
    return fail('EMPTY_INPUT', 'Proporciona una consulta o script SQL para formatear.');
  }

  const lexed = tokenizeSql(input, options.dialect);
  if (!lexed.ok) {
    return fail(lexed.code, lexed.message, { line: lexed.line, column: lexed.column });
  }

  const parenError = validateParentheses(lexed.tokens);
  if (parenError) {
    return fail(parenError.code, parenError.message, {
      line: parenError.line,
      column: parenError.column,
    });
  }

  const sigTokens = lexed.tokens.filter((t) => t.kind !== 'whitespace');
  if (sigTokens.length === 0) {
    return fail('EMPTY_INPUT', 'Proporciona una consulta o script SQL para formatear.');
  }

  const warnings = detectCrossDialectWarnings(lexed.tokens, options.dialect);

  // Count statements (separated by `;` or standalone `GO` batch separator in SQL Server)
  let statementCount = 0;
  let hasContentInCurrentStmt = false;
  for (const t of sigTokens) {
    if (t.kind === 'punctuation' && t.raw === ';') {
      if (hasContentInCurrentStmt) {
        statementCount++;
        hasContentInCurrentStmt = false;
      }
    } else if (options.dialect === 'sqlserver' && t.kind === 'word' && t.upper === 'GO') {
      if (hasContentInCurrentStmt) {
        statementCount++;
        hasContentInCurrentStmt = false;
      }
    } else if (t.kind !== 'line-comment' && t.kind !== 'block-comment') {
      hasContentInCurrentStmt = true;
    }
  }
  if (hasContentInCurrentStmt) {
    statementCount++;
  }
  if (statementCount === 0) {
    statementCount = 1;
  }

  if (options.compactMode) {
    const compactSql = formatCompactTokens(lexed.tokens, options.keywordCase);
    return ok(
      {
        formattedSql: compactSql,
        dialect: options.dialect,
        statementCount,
        tokenCount: sigTokens.length,
        lineCount: compactSql.split('\n').length,
      },
      warnings
    );
  }

  const indentUnit = options.indent === 'tab' ? '\t' : ' '.repeat(options.indent);

  // Build formatted output via deterministic clause state machine
  const lines: string[] = [];
  let currentLine = '';
  let currentLineIndent = 0;
  let prevTok: SqlToken | null = null;

  const parenStack: { kind: ParenContext; savedClauseBody: boolean; baseDepth: number }[] = [];
  let inClauseBody = false; // Whether items are indented +1 under SELECT / FROM / WHERE / SET etc.
  let activeClause = '';
  let betweenAndPending = false;
  let caseDepth = 0;
  let inJoinOnCondition = false;

  function currentBaseIndent(): number {
    let clauseParenDepth = 0;
    for (const p of parenStack) {
      if (p.kind === 'clause') clauseParenDepth++;
    }
    return clauseParenDepth + caseDepth;
  }

  function flushLine(): void {
    const trimmedRight = currentLine.replace(/[ \t]+$/, '');
    if (trimmedRight.length > 0) {
      lines.push(indentUnit.repeat(currentLineIndent) + trimmedRight);
    }
    currentLine = '';
  }

  function startNewLine(indentLevel: number): void {
    flushLine();
    currentLineIndent = Math.max(0, indentLevel);
    prevTok = null;
  }

  function appendToken(tok: SqlToken, text: string): void {
    if (currentLine.length === 0) {
      currentLine = text;
    } else if (prevTok !== null && needsSpaceBetween(prevTok, tok)) {
      currentLine += ' ' + text;
    } else {
      currentLine += text;
    }
    prevTok = tok;
  }

  function isInsideInlineParen(): boolean {
    const top = parenStack[parenStack.length - 1];
    return top?.kind === 'inline';
  }

  function peekSig(idx: number): SqlToken | undefined {
    return sigTokens[idx];
  }

  for (let i = 0; i < sigTokens.length; i++) {
    const tok = sigTokens[i]!;
    const nextTok = peekSig(i + 1);
    const prevActual = i > 0 ? sigTokens[i - 1] : undefined;
    const prevWasDot = prevActual?.kind === 'punctuation' && prevActual.raw === '.';
    const formattedText = formatKeywordText(tok, options.keywordCase, prevWasDot);

    // Handle comments verbatim
    if (tok.kind === 'line-comment') {
      if (currentLine.length === 0) {
        currentLineIndent = currentBaseIndent() + (inClauseBody ? 1 : 0);
        currentLine = tok.raw;
      } else {
        currentLine += ' ' + tok.raw;
      }
      startNewLine(currentBaseIndent() + (inClauseBody ? 1 : 0));
      continue;
    }

    if (tok.kind === 'block-comment') {
      if (tok.raw.includes('\n')) {
        startNewLine(currentBaseIndent() + (inClauseBody ? 1 : 0));
        // Preserve exact block comment text!
        lines.push(indentUnit.repeat(currentLineIndent) + tok.raw);
        currentLine = '';
        prevTok = null;
        currentLineIndent = currentBaseIndent() + (inClauseBody ? 1 : 0);
      } else {
        appendToken(tok, tok.raw);
      }
      continue;
    }

    // Semicolon statement terminator
    if (tok.kind === 'punctuation' && tok.raw === ';') {
      currentLine += ';';
      inClauseBody = false;
      activeClause = '';
      inJoinOnCondition = false;
      betweenAndPending = false;
      flushLine();
      if (options.statementSeparatorNewline && nextTok !== undefined) {
        lines.push('');
      }
      currentLineIndent = currentBaseIndent();
      prevTok = null;
      continue;
    }

    // SQL Server GO batch separator
    if (options.dialect === 'sqlserver' && tok.kind === 'word' && tok.upper === 'GO' && parenStack.length === 0) {
      inClauseBody = false;
      activeClause = '';
      inJoinOnCondition = false;
      startNewLine(0);
      appendToken(tok, formattedText);
      flushLine();
      if (options.statementSeparatorNewline && nextTok !== undefined) {
        lines.push('');
      }
      currentLineIndent = 0;
      prevTok = null;
      continue;
    }

    // Parentheses
    if (tok.kind === 'punctuation' && tok.raw === '(') {
      // Subquery or CTE/CREATE TABLE definition if next token is SELECT/WITH/INSERT/UPDATE/DELETE or CREATE TABLE (...)
      const isSubqueryOrBlock =
        nextTok?.kind === 'word' &&
        (nextTok.upper === 'SELECT' ||
          nextTok.upper === 'WITH' ||
          nextTok.upper === 'INSERT' ||
          nextTok.upper === 'UPDATE' ||
          nextTok.upper === 'DELETE' ||
          activeClause === 'CREATE_TABLE');

      if (isSubqueryOrBlock) {
        appendToken(tok, '(');
        parenStack.push({
          kind: 'clause',
          savedClauseBody: inClauseBody,
          baseDepth: currentBaseIndent(),
        });
        inClauseBody = activeClause === 'CREATE_TABLE';
        startNewLine(currentBaseIndent() + (inClauseBody ? 1 : 0));
      } else {
        appendToken(tok, '(');
        parenStack.push({
          kind: 'inline',
          savedClauseBody: inClauseBody,
          baseDepth: currentBaseIndent(),
        });
      }
      continue;
    }

    if (tok.kind === 'punctuation' && tok.raw === ')') {
      const popped = parenStack.pop();
      if (popped?.kind === 'clause') {
        inClauseBody = popped.savedClauseBody;
        if (activeClause === 'CREATE_TABLE' && parenStack.length === 0) {
          activeClause = '';
          inClauseBody = false;
        }
        startNewLine(currentBaseIndent());
        appendToken(tok, ')');
      } else {
        appendToken(tok, ')');
      }
      continue;
    }

    // Inside inline parens (function args, IN (...), OVER (...), etc.), keep tokens inline
    if (isInsideInlineParen()) {
      appendToken(tok, formattedText);
      continue;
    }

    // Comma handling at clause level (SELECT columns, GROUP BY, ORDER BY, SET assignments, CREATE TABLE cols)
    if (tok.kind === 'punctuation' && tok.raw === ',') {
      currentLine += ',';
      startNewLine(currentBaseIndent() + (inClauseBody ? 1 : 0));
      continue;
    }

    // Multi-word and major SQL clause keywords (only when not preceded by `.`)
    if (tok.kind === 'word' && !prevWasDot) {
      const u = tok.upper;
      const nextU = nextTok?.kind === 'word' ? nextTok.upper : '';

      // Track BETWEEN ... AND so we don't split BETWEEN x AND y across lines
      if (u === 'BETWEEN') {
        betweenAndPending = true;
        appendToken(tok, formattedText);
        continue;
      }

      // CASE ... WHEN ... THEN ... ELSE ... END
      if (u === 'CASE') {
        appendToken(tok, formattedText);
        caseDepth++;
        continue;
      }
      if (caseDepth > 0 && (u === 'WHEN' || u === 'ELSE')) {
        startNewLine(currentBaseIndent() + (inClauseBody ? 1 : 0));
        appendToken(tok, formattedText);
        continue;
      }
      if (caseDepth > 0 && u === 'END') {
        caseDepth = Math.max(0, caseDepth - 1);
        startNewLine(currentBaseIndent() + (inClauseBody ? 1 : 0));
        appendToken(tok, formattedText);
        continue;
      }

      // UNION [ALL] / INTERSECT / EXCEPT
      if (u === 'UNION' || u === 'INTERSECT' || u === 'EXCEPT') {
        inClauseBody = false;
        activeClause = u;
        inJoinOnCondition = false;
        startNewLine(currentBaseIndent());
        appendToken(tok, formattedText);
        if (u === 'UNION' && nextU === 'ALL' && nextTok) {
          const allText = formatKeywordText(nextTok, options.keywordCase, false);
          appendToken(nextTok, allText);
          i++;
        }
        startNewLine(currentBaseIndent());
        continue;
      }

      // Compound JOINs: LEFT [OUTER] JOIN, RIGHT [OUTER] JOIN, FULL [OUTER] JOIN, INNER JOIN, CROSS JOIN, NATURAL JOIN, JOIN
      if (
        u === 'JOIN' ||
        ((u === 'INNER' || u === 'CROSS' || u === 'NATURAL') && nextU === 'JOIN') ||
        ((u === 'LEFT' || u === 'RIGHT' || u === 'FULL') &&
          (nextU === 'JOIN' || (nextU === 'OUTER' && peekSig(i + 2)?.upper === 'JOIN')))
      ) {
        inClauseBody = false;
        activeClause = 'JOIN';
        inJoinOnCondition = false;
        startNewLine(currentBaseIndent());
        appendToken(tok, formattedText);
        while (i + 1 < sigTokens.length) {
          const look = sigTokens[i + 1]!;
          if (look.kind === 'word' && (look.upper === 'OUTER' || look.upper === 'JOIN')) {
            appendToken(look, formatKeywordText(look, options.keywordCase, false));
            i++;
            if (look.upper === 'JOIN') break;
          } else {
            break;
          }
        }
        inClauseBody = true;
        continue;
      }

      // ON inside JOIN vs ON CONFLICT
      if (u === 'ON') {
        if (nextU === 'CONFLICT') {
          inClauseBody = false;
          activeClause = 'ON_CONFLICT';
          startNewLine(currentBaseIndent());
          appendToken(tok, formattedText);
          continue;
        }
        if (activeClause === 'JOIN') {
          inJoinOnCondition = true;
          startNewLine(currentBaseIndent() + 1);
          appendToken(tok, formattedText);
          continue;
        }
      }

      // GROUP BY / ORDER BY / PARTITION BY
      if ((u === 'GROUP' || u === 'ORDER') && nextU === 'BY' && nextTok) {
        inClauseBody = false;
        activeClause = `${u}_BY`;
        inJoinOnCondition = false;
        startNewLine(currentBaseIndent());
        appendToken(tok, formattedText);
        appendToken(nextTok, formatKeywordText(nextTok, options.keywordCase, false));
        i++;
        startNewLine(currentBaseIndent() + 1);
        inClauseBody = true;
        continue;
      }

      // INSERT INTO / DELETE FROM / UPDATE
      if (u === 'INSERT' && nextU === 'INTO' && nextTok) {
        inClauseBody = false;
        activeClause = 'INSERT';
        inJoinOnCondition = false;
        if (currentLine.length > 0) startNewLine(currentBaseIndent());
        appendToken(tok, formattedText);
        appendToken(nextTok, formatKeywordText(nextTok, options.keywordCase, false));
        i++;
        continue;
      }

      if (u === 'DELETE' && nextU === 'FROM' && nextTok) {
        inClauseBody = false;
        activeClause = 'DELETE';
        inJoinOnCondition = false;
        if (currentLine.length > 0) startNewLine(currentBaseIndent());
        appendToken(tok, formattedText);
        appendToken(nextTok, formatKeywordText(nextTok, options.keywordCase, false));
        i++;
        startNewLine(currentBaseIndent() + 1);
        inClauseBody = true;
        continue;
      }

      // CREATE [TEMP|TEMPORARY|UNLOGGED] TABLE
      if (u === 'CREATE') {
        inClauseBody = false;
        inJoinOnCondition = false;
        if (currentLine.length > 0) startNewLine(currentBaseIndent());
        // Peek ahead to check if CREATE ... TABLE
        let lookIdx = i + 1;
        let isCreateTable = false;
        while (lookIdx < Math.min(i + 5, sigTokens.length)) {
          const w = sigTokens[lookIdx];
          if (w?.kind === 'word' && w.upper === 'TABLE') {
            isCreateTable = true;
            break;
          }
          lookIdx++;
        }
        activeClause = isCreateTable ? 'CREATE_TABLE' : 'CREATE';
        appendToken(tok, formattedText);
        continue;
      }

      // SELECT [DISTINCT] [TOP n]
      if (u === 'SELECT') {
        inClauseBody = false;
        activeClause = 'SELECT';
        inJoinOnCondition = false;
        if (currentLine.length > 0) startNewLine(currentBaseIndent());
        appendToken(tok, formattedText);

        if (nextTok?.kind === 'word' && (nextTok.upper === 'DISTINCT' || nextTok.upper === 'ALL')) {
          appendToken(nextTok, formatKeywordText(nextTok, options.keywordCase, false));
          i++;
        }

        const maybeTop = peekSig(i + 1);
        if (maybeTop?.kind === 'word' && maybeTop.upper === 'TOP') {
          appendToken(maybeTop, formatKeywordText(maybeTop, options.keywordCase, false));
          i++;
          const topArg = peekSig(i + 1);
          if (topArg?.kind === 'number') {
            appendToken(topArg, topArg.raw);
            i++;
          }
          const maybePct = peekSig(i + 1);
          if (maybePct?.kind === 'word' && maybePct.upper === 'PERCENT') {
            appendToken(maybePct, formatKeywordText(maybePct, options.keywordCase, false));
            i++;
          }
        }

        startNewLine(currentBaseIndent() + 1);
        inClauseBody = true;
        continue;
      }

      // Standard top-level clauses: FROM, WHERE, HAVING, SET, VALUES, RETURNING, OUTPUT, LIMIT, OFFSET, FETCH
      if (TOP_CLAUSE_STARTERS.has(u)) {
        // Guard: `INTO` right after `MERGE` or `SELECT ... INTO`
        if (u === 'FROM' && prevActual?.kind === 'word' && prevActual.upper === 'DISTINCT') {
          // IS DISTINCT FROM -> keep inline!
          appendToken(tok, formattedText);
          continue;
        }
        inClauseBody = false;
        activeClause = u;
        inJoinOnCondition = false;
        startNewLine(currentBaseIndent());
        appendToken(tok, formattedText);

        if (u === 'FROM' || u === 'WHERE' || u === 'HAVING' || u === 'SET' || u === 'RETURNING') {
          startNewLine(currentBaseIndent() + 1);
          inClauseBody = true;
        }
        continue;
      }

      // Statement starters (UPDATE, WITH, ALTER, DROP, TRUNCATE, MERGE, etc.)
      if (STATEMENT_STARTERS.has(u) && currentLine.length > 0 && prevActual?.raw !== '(') {
        // Guard: `WITH (NOLOCK)` table hint or `TIMESTAMP WITH TIME ZONE` -> keep inline!
        if (
          u === 'WITH' &&
          (nextTok?.raw === '(' ||
            nextU === 'TIME' ||
            nextU === 'TIES' ||
            nextU === 'CHECK' ||
            nextU === 'NOCHECK' ||
            activeClause === 'FROM' ||
            activeClause === 'JOIN')
        ) {
          appendToken(tok, formattedText);
          continue;
        }
        // Guard: `ON CONFLICT DO UPDATE` or `FOR UPDATE`
        if (
          u === 'UPDATE' &&
          prevActual?.kind === 'word' &&
          (prevActual.upper === 'DO' || prevActual.upper === 'FOR')
        ) {
          appendToken(tok, formattedText);
          continue;
        }
        // Guard: `ON DELETE CASCADE`
        if (u === 'DELETE' && prevActual?.kind === 'word' && prevActual.upper === 'ON') {
          appendToken(tok, formattedText);
          continue;
        }

        inClauseBody = false;
        activeClause = u;
        inJoinOnCondition = false;
        startNewLine(currentBaseIndent());
        appendToken(tok, formattedText);
        continue;
      }

      // Logical AND / OR inside WHERE, HAVING, or JOIN ON
      if (u === 'AND' || u === 'OR') {
        if (u === 'AND' && betweenAndPending) {
          betweenAndPending = false;
          appendToken(tok, formattedText);
          continue;
        }
        if (
          activeClause === 'WHERE' ||
          activeClause === 'HAVING' ||
          (activeClause === 'JOIN' && inJoinOnCondition)
        ) {
          startNewLine(currentBaseIndent() + 1);
          appendToken(tok, formattedText);
          continue;
        }
      }
    }

    appendToken(tok, formattedText);
  }

  flushLine();

  const formattedSql = lines.join('\n').trim();

  return ok(
    {
      formattedSql,
      dialect: options.dialect,
      statementCount,
      tokenCount: sigTokens.length,
      lineCount: formattedSql.length === 0 ? 0 : formattedSql.split('\n').length,
    },
    warnings
  );
}
