// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { anonymize, cleanLog, luhn, type AnonymizeOptions } from './engine';

const all: AnonymizeOptions = { kinds: ['secret', 'email', 'card', 'mxid', 'ip', 'phone', 'url'], fields: ['password', 'token'], terms: [], style: 'numbered' };
const run = (t: string, o: Partial<AnonymizeOptions> = {}) => {
  const r = anonymize(t, { ...all, ...o });
  if (!r.ok) throw new Error(r.message);
  return r.data.text;
};

describe('F3-07 anonymizer and log cleaner', () => {
  it('uses the same tag for the same value', () => {
    expect(run('a@x.test b@x.test A@x.test')).toBe('[EMAIL_1] [EMAIL_2] [EMAIL_1]');
  });
  it('covers each data type', () => {
    expect(run('ip 192.0.2.1 y 2001:db8::1, hora 10:20:30')).toBe('ip [IP_1] y [IP_2], hora 10:20:30');
    expect(run('tel 55 1234 5678')).toBe('tel [TEL_1]');
    expect(run('4111 1111 1111 1111')).toBe('[TARJETA_1]');
    expect(run('CURP GODE561231HDFRRN04 RFC GODE561231GR8')).toBe('CURP [ID_1] RFC [ID_2]');
    expect(run('Authorization: Bearer abcdef123456')).toBe('Authorization: Bearer [SECRETO_1]');
    expect(run('postgres://app:cl4ve@db/x', { kinds: ['secret'] })).toBe('postgres://app:[SECRETO_1]@db/x');
  });
  it('hides chosen fields in several notations, including values with spaces and escapes', () => {
    expect(run('{"password":"a b\\"c","x":1}')).toBe('{"password":"[CAMPO_1]","x":1}');
    expect(run("token='uno dos'; password=tres&y=1")).toBe("token='[CAMPO_1]'; password=[CAMPO_2]&y=1");
    expect(run('<password tipo="x">abc</password>')).toBe('<password tipo="x">[CAMPO_1]</password>');
    expect(run('mypassword=1')).toBe('mypassword=1');
  });
  it('never leaves part of an overlapping value visible', () => {
    const out = run('password=ana@x.test https://x.test/?token=abc123&mail=ana@x.test');
    expect(out).not.toMatch(/ana@|abc123|x\.test/);
  });
  it('hides exact terms as whole words', () => {
    expect(run('Ana y Anabel', { terms: ['ana'], style: 'label' })).toBe('[TEXTO] y Anabel');
  });
  it('masks partially without revealing secrets', () => {
    expect(run('ana@corp.test 192.0.2.1 4111-1111-1111-1111 password=x1y2', { style: 'partial' })).toBe('a***@***.test 192.0.x.x ****-****-****-1111 password=****');
  });
  it('checks card numbers and requires a rule', () => {
    expect(luhn('4111111111111111')).toBe(true);
    expect(run('4111 1111 1111 1112', { kinds: ['card'] })).toBe('4111 1111 1111 1112');
    expect(anonymize('x', { kinds: [], fields: [], terms: [], style: 'label' }).ok).toBe(false);
  });
  it('handles long lines quickly', () => {
    const start = performance.now();
    run(`${'a'.repeat(100_000)} ${'1 '.repeat(50_000)} ${'password'.repeat(10_000)}`);
    expect(performance.now() - start).toBeLessThan(4000);
  });
  it('cleans logs', () => {
    const o = { ansi: true, blank: true, repeated: true, timestamps: true, dropLevels: ['DEBUG'] };
    const r = cleanLog('2026-01-01T10:00:00.123Z \u001b[1;31mERR\u001b[0m x\n[2026-01-01 10:00:01] ERR x\n\n10:00:02 DEBUG y\nINFO usa DEBUGGER', o);
    expect(r).toMatchObject({ data: { text: 'ERR x  (x2)\nINFO usa DEBUGGER', before: 5, after: 2 } });
  });
});
