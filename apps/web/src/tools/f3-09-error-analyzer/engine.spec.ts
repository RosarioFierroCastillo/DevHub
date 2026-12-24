// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ERROR_RULES } from './catalog';
import { analyzeErrors } from './engine';

const ids = (t: string) => {
  const r = analyzeErrors(t, 'all');
  if (!r.ok) throw new Error(r.message);
  return r.data.map((m) => m.rule.id);
};

/** One realistic message per rule, so every rule is traceable to a case */
const CASES: Record<string, string> = {
  'MSSQL-18456': "Login failed for user 'app'.", 'MSSQL-1205': 'Msg 1205, Level 13, State 51', 'MSSQL-9002': "The transaction log for database 'x' is full due to 'LOG_BACKUP'.", 'MSSQL-UNIQUE': 'Violation of PRIMARY KEY constraint. Cannot insert duplicate key in object', 'MSSQL-547': 'The INSERT statement conflicted with the FOREIGN KEY constraint "FK_x".', 'MSSQL-208': "Msg 208, Level 16: Invalid object name 'x'.", 'MSSQL-4060': 'Cannot open database "x" requested by the login.', 'MSSQL-TRUNC': 'String or binary data would be truncated', 'MSSQL-CONNECT': 'A network-related or instance-specific error occurred', 'MSSQL-TIMEOUT': 'Execution Timeout Expired.',
  'PG-28P01': 'FATAL: password authentication failed for user "x"', 'PG-23505': '23505: duplicate key value violates unique constraint "x"', 'PG-23503': 'insert violates foreign key constraint "x"', 'PG-42P01': 'ERROR: relation "x" does not exist', 'PG-40P01': 'SQLSTATE: 40P01', 'PG-53300': 'FATAL: sorry, too many clients already', 'PG-57014': 'ERROR: canceling statement due to statement timeout',
  'IIS-500.19': 'HTTP Error 500.19 - Internal Server Error', 'IIS-ANCM': 'HTTP Error 500.30 - ANCM In-Process Start Failure', 'IIS-503': 'HTTP Error 503. Service Unavailable', 'IIS-403.14': 'HTTP Error 403.14 - Forbidden', 'IIS-404.13': 'HTTP Error 404.13', 'IIS-401': 'HTTP Error 401.3',
  'NET-NULL': 'System.NullReferenceException', 'NET-ASSEMBLY': "Could not load file or assembly 'X'", 'NET-SEQUENCE': 'Sequence contains no elements', 'NET-SOCKET': 'No connection could be made because the target machine actively refused it', 'NET-TLS': 'The SSL connection could not be established', 'NET-CANCEL': 'The request was canceled due to the configured HttpClient.Timeout of 100 seconds', 'NET-MEMORY': 'System.OutOfMemoryException', 'NET-CAST': 'Input string was not in a correct format.',
  'WIN-80070005': 'HRESULT: 0x80070005', 'WIN-80070002': '0x80070002', 'WIN-80070020': '0x80070020', 'WIN-80070070': '0x80070070', 'WIN-800706BA': 'The RPC server is unavailable.', 'WIN-8007007E': '0x8007007E', 'WIN-C0000005': 'Exception code: 0xc0000005', 'WIN-1053': 'Error 1053', 'WIN-1069': 'Error 1069', 'WIN-80004005': '0x80004005',
  'LNX-ENOSPC': 'write: No space left on device', 'LNX-SSHKEY': 'x@y: Permission denied (publickey).', 'LNX-EACCES': 'bash: ./a.sh: Permission denied', 'LNX-EADDRINUSE': 'listen EADDRINUSE: :::3000', 'LNX-ECONNREFUSED': 'connect ECONNREFUSED 127.0.0.1:5432', 'LNX-ETIMEDOUT': 'Connection timed out', 'LNX-DNS': 'curl: (6) Could not resolve host: x', 'LNX-EMFILE': 'Too many open files', 'LNX-OOM': 'exited with code 137', 'LNX-SEGV': 'Segmentation fault (core dumped)', 'LNX-EROFS': 'Read-only file system', 'LNX-NOTFOUND': 'foo: command not found',
};

describe('F3-09 error analyzer', () => {
  it('has unique, complete rules, each with a verified case', () => {
    expect(new Set(ERROR_RULES.map((r) => r.id)).size).toBe(ERROR_RULES.length);
    expect(Object.keys(CASES).sort()).toEqual(ERROR_RULES.map((r) => r.id).sort());
    for (const r of ERROR_RULES) {
      expect(r.ref, r.id).toMatch(/^https:\/\//);
      expect(r.pattern.global, r.id).toBe(false);
    }
  });
  it.each(Object.entries(CASES))('%s matches only itself', (id, text) => {
    expect(ids(text)).toEqual([id]);
  });
  it('orders by priority, then by position, and counts repeats', () => {
    const r = analyzeErrors('0x80004005\nSystem.NullReferenceException\nMsg 208\nMsg 208', 'all');
    expect(r.ok && r.data.map((m) => [m.rule.id, m.line, m.count])).toEqual([['MSSQL-208', 3, 2], ['NET-NULL', 2, 1], ['WIN-80004005', 1, 1]]);
  });
  it('says so when nothing matches and avoids numbers without context', () => {
    const r = analyzeErrors('todo bien 208 1205 547 503 elementos', 'all');
    expect(r.ok && r.data).toEqual([]);
    expect(r.ok && r.warnings[0]).toContain('No identificado');
    expect(analyzeErrors('', 'all').ok).toBe(false);
  });
});
