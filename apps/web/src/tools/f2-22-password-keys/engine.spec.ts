// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { evaluatePassword, generateKeys } from './engine';

const score = (p: string) => {
  const r = evaluatePassword(p);
  if (!r.ok) throw new Error(r.message);
  return r.data.score;
};

describe('F2-22 password evaluator and keys', () => {
  it('ranks predictable passwords low and random ones high', () => {
    for (const weak of ['password', 'P@ssw0rd', '12345678', 'aaaaaaaaaaaaaaaa', 'qwerty2026', 'abcabcabcabcabc']) expect(score(weak), weak).toBeLessThanOrEqual(1);
    expect(score('k9$Vq!z7Rw#2LmXe')).toBe(4);
    expect(score('mesa-lluvia-verde-tren-cobre')).toBe(4);
  });
  it('never scores a longer copy of a pattern as strong', () => {
    expect(score('hola'.repeat(20))).toBeLessThanOrEqual(1);
  });
  it('explains findings and rejects empty input', () => {
    const r = evaluatePassword('Admin1234');
    expect(r.ok && r.data.findings.length).toBe(3);
    expect(evaluatePassword('').ok).toBe(false);
    expect(evaluatePassword('ñ'.repeat(600)).ok).toBe(false);
  });
  it('generates unique keys of exact size from the system CSPRNG', () => {
    const spy = vi.spyOn(crypto, 'getRandomValues');
    const r = generateKeys(256, 500, 'hex');
    expect(r.ok && new Set(r.data).size).toBe(500);
    expect(r.ok && r.data.every((k) => /^[0-9a-f]{64}$/.test(k))).toBe(true);
    expect(spy).toHaveBeenCalledTimes(500);
    const u = generateKeys(512, 50, 'base64url');
    expect(u.ok && u.data.every((k) => /^[\w-]{86}$/.test(k))).toBe(true);
    expect(generateKeys(100, 1, 'hex').ok).toBe(false);
    expect(generateKeys(128, 0, 'hex').ok).toBe(false);
  });
});
