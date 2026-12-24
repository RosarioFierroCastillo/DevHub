// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { escapePowerShellLiteral } from '@/tools/f1-18-command-generator/engine';
import { bashQuote, buildAdvanced } from './engine';
import { OPERATIONS } from './operations';

const bash = ['C:/Program Files/Git/bin/bash.exe', '/bin/bash'].find((x) => existsSync(x));
const examples = (id: string) => Object.fromEntries(OPERATIONS.find((o) => o.id === id)!.params.map((x) => [x.key, x.example]));
const allFlags = (id: string) => Object.fromEntries((OPERATIONS.find((o) => o.id === id)!.flags ?? []).map((x) => [x.key, true]));
const build = (id: string, over: Record<string, string> = {}, flags: Record<string, boolean> = {}, multi = false) => buildAdvanced(id, { ...examples(id), ...over }, flags, multi);

describe('F3-10 command builder', () => {
  it.each(OPERATIONS.map((o) => [o.id, o] as const))('%s builds from its examples and requires its fields', (id, op) => {
    const r = build(id, {}, allFlags(id));
    expect(r.ok, r.ok ? '' : r.message).toBe(true);
    for (const x of op.params) expect(build(id, { [x.key]: '' }).ok, x.key).toBe(Boolean(x.optional));
  });
  it('keeps destructive operations in preview mode', () => {
    for (const [id, mark] of [['rsync', '--dry-run'], ['ps-clean', '-WhatIf'], ['cmd-robocopy', '/L']] as const) {
      const r = build(id, {}, allFlags(id));
      expect(r.ok && r.data).toContain(mark);
    }
    for (const o of OPERATIONS) expect(o.build(examples(o.id), allFlags(o.id)).join(' ')).not.toMatch(/\brm\b|(?<!-)-delete\b|\/MIR|\/PURGE|\bdel\b|format /);
  });
  it('rejects injection through every restricted field', () => {
    const attacks = ['a; reboot', '$(id)', '`id`', '-oProxyCommand=x', 'a && b', 'a\nb', '"x'];
    for (const [id, key] of [['rsync', 'host'], ['rsync', 'user'], ['rsync', 'port'], ['ssh-tunnel', 'target'], ['find', 'days'], ['cmd-schtasks', 'time'], ['cmd-schtasks', 'name'], ['cmd-robocopy', 'src'], ['ps-events', 'hours'], ['curl-time', 'max']] as const) {
      for (const a of attacks) expect(build(id, { [key]: a }).ok, `${id}.${key} ${a}`).toBe(false);
    }
    expect(build('cmd-robocopy', { src: 'C:\\%TEMP%' }).ok).toBe(false);
    expect(build('curl-time', { url: 'https://u:p@x.test' }).ok).toBe(false);
  });
  it('omits empty optional parts and splits lines', () => {
    expect(build('find', { name: '', mb: '' })).toMatchObject({ data: 'find /var/log -type f -mtime +30' });
    expect(build('find', { name: '', mb: '' }, {}, true)).toMatchObject({ data: 'find \\\n  /var/log \\\n  -type f \\\n  -mtime +30' });
    expect(build('find', { dir: '~/mis datos', name: '', mb: '', days: '' })).toMatchObject({ data: "find ~/'mis datos' -type f" });
  });
  it.skipIf(!bash)('survives a real Bash with hostile text', { timeout: 20_000 }, () => {
    const nasty = ["it's", '$(echo x)', '`id`', 'a b', '*', '\\', '"q"', '!!', '~', 'ñ'];
    const out = spawnSync(bash!, ['-c', `printf '%s\\n' ${nasty.map(bashQuote).join(' ')}`], { encoding: 'utf8' });
    expect(out.stdout.split('\n').slice(0, -1)).toEqual(nasty);
    for (const o of OPERATIONS.filter((x) => x.shell === 'bash')) {
      for (const multi of [false, true]) {
        const r = build(o.id, {}, allFlags(o.id), multi);
        const check = spawnSync(bash!, ['-n', '-c', r.ok ? r.data : 'exit 1'], { encoding: 'utf8' });
        expect(check.stderr, o.id).toBe('');
      }
    }
  });
  it.skipIf(process.platform !== 'win32')('parses in real PowerShell', { timeout: 60_000 }, () => {
    const scripts = OPERATIONS.filter((x) => x.shell === 'powershell').flatMap((o) => [false, true].map((m) => build(o.id, { dir: "C:\\It's $x" }, allFlags(o.id), m))).map((r) => (r.ok ? r.data : 'ERROR ('));
    const dir = mkdtempSync(join(tmpdir(), 'command-builder-'));
    try {
      scripts.forEach((text, i) => writeFileSync(join(dir, `${String(i).padStart(2, '0')}.txt`), `\ufeff${text}`));
      // Only parses the files; nothing is executed
      const ps = `Get-ChildItem -LiteralPath ${escapePowerShellLiteral(dir)} | Sort-Object Name | ForEach-Object { $t = $null; $e = $null; [void][System.Management.Automation.Language.Parser]::ParseFile($_.FullName, [ref]$t, [ref]$e); $e.Count }`;
      const out = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8' });
      if (out.error) throw out.error;
      expect(out.stdout.trim().split(/\s+/)).toEqual(scripts.map(() => '0'));
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});
