// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { generateCurl, quoteForShell } from './engine';

const base = { url: 'https://api.example.com/a?b=1&c=[2]', method: 'GET', headers: '', body: '', shell: 'bash', followRedirects: false } as const;
const TRICKY = [`O'Neil "x"`, '$HOME `id` $(id) !a', '{"a":"b\\\\"}', 'fin\\', 'a & b | c > d < e ^ f', '%PATH% 100%', 'ñ é'];
const NODE = process.execPath;
const ECHO = 'process.stdout.write(Buffer.from(process.argv[1]).toString("base64"))';
const decode = (s: string) => Buffer.from(s.trim(), 'base64').toString();

describe('F2-15 cURL generator', () => {
  it('builds a literal multi-line command', () => {
    const r = generateCurl({ ...base, method: 'POST', headers: 'X-A: 1\nX-Vacio:', body: 'k=v', followRedirects: true });
    expect(r.ok && r.data).toBe("curl \\\n  --request POST \\\n  --header 'X-A: 1' \\\n  --header 'X-Vacio;' \\\n  --data-raw 'k=v' \\\n  --location \\\n  --globoff \\\n  --url 'https://api.example.com/a?b=1&c=[2]'");
  });
  it('rejects invalid URLs, header injection and unsupported bodies', () => {
    for (const bad of [{ url: 'x' }, { url: 'file:///etc/passwd' }, { headers: 'sin dos puntos' }, { headers: 'A: b\u0001' }, { method: 'TRACE' }, { method: 'HEAD', body: 'x' }, { method: 'POST', shell: 'cmd', body: 'a\nb' }]) {
      expect(generateCurl({ ...base, ...bad } as Parameters<typeof generateCurl>[0]).ok, JSON.stringify(bad)).toBe(false);
    }
  });
  it.skipIf(spawnSync('bash', ['-c', 'exit 0']).status !== 0)('survives a real bash parser', () => {
    const script = TRICKY.map((t) => `printf %s ${quoteForShell(t, 'bash')} | base64 -w0; echo`).join('\n');
    const out = spawnSync('bash', ['-c', script], { encoding: 'utf8' }).stdout.trim().split('\n');
    expect(out.map(decode)).toEqual(TRICKY);
  });
  it.skipIf(process.platform !== 'win32')('survives real cmd.exe and Windows PowerShell 5.1', () => {
    for (const t of TRICKY) {
      const cmd = spawnSync('cmd.exe', ['/d', '/c', `""${NODE}" -e ${quoteForShell(ECHO, 'cmd')} -- ${quoteForShell(t, 'cmd')}"`], { encoding: 'utf8', windowsVerbatimArguments: true });
      expect(decode(cmd.stdout), `cmd: ${t}`).toBe(t);
    }
    const script = TRICKY.map((t) => `& '${NODE}' -e ${quoteForShell(ECHO, 'powershell5')} -- ${quoteForShell(t, 'powershell5')}; ''`).join('\n');
    const ps = spawnSync('powershell.exe', ['-NoProfile', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { encoding: 'utf8' });
    expect(ps.stdout.trim().split(/\r?\n/).map(decode)).toEqual(TRICKY);
  }, 30_000);
});
