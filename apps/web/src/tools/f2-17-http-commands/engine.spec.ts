// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { HTTP_STATUS } from './catalog';
import { COMMANDS } from './commands';
import { buildCommand, searchHttp } from './engine';

const good = { a: 'C:\\Datos', b: 'D:\\Copia x', n: 5 };

describe('F2-17 HTTP dictionary and commands', () => {
  it('has unique sorted codes and searches without accents', () => {
    const codes = HTTP_STATUS.map(([c]) => c);
    expect(codes).toEqual([...new Set(codes)].sort((a, b) => a - b));
    expect(searchHttp('4XX').every(([c]) => c >= 400 && c < 500)).toBe(true);
    expect(searchHttp('autenticacion').map(([c]) => c)).toContain(401);
    expect(searchHttp('zzz')).toEqual([]);
  });
  it('builds every template and never deletes or restarts by default', () => {
    for (const c of COMMANDS) {
      const args = { ...good, a: c.params.some((p) => p.key === 'a' && p.kind !== 'path') ? 'srv-01' : good.a };
      const r = buildCommand(c.id, args);
      expect(r.ok, c.id).toBe(true);
      if (!r.ok) continue;
      if (/\/MIR/.test(r.data)) expect(r.data).toMatch(/\/L$/);
      expect(r.data).not.toMatch(/Remove-Item|\bdel\b|\/PURGE|format /i);
      if (/Restart-/.test(r.data)) expect(r.data).toContain('-WhatIf');
    }
  });
  it('quotes paths, including roots and trailing slashes', () => {
    expect(buildCommand('robocopy-preview', { ...good, a: 'C:\\', b: 'D:\\x\\' })).toMatchObject({ data: 'robocopy "C:\\." "D:\\x" /E /L /NP' });
    expect(buildCommand('ps-large', { ...good, a: "C:\\O'N $x" })).toMatchObject({ data: expect.stringContaining("'C:\\O''N $x'") });
  });
  it('blocks injection and out-of-range values', () => {
    for (const a of ['', 'datos', 'C:\\a" & del x', 'C:\\%TEMP%', 'C:\\a\nb', 'C:\\a|b']) expect(buildCommand('robocopy-preview', { ...good, a }).ok, a).toBe(false);
    for (const a of ['x; whoami', '-f', 'a b']) expect(buildCommand('cmd-trace', { ...good, a }).ok, a).toBe(false);
    expect(buildCommand('ps-port', { a: 'srv', b: '', n: 70000 }).ok).toBe(false);
    expect(buildCommand('nada', good).ok).toBe(false);
  });
});
