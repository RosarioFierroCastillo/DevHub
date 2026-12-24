// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { decodeJwt } from './engine';

const enc = (s: string) => Buffer.from(s).toString('base64url');
const token = (h: object, p: object, sig = 'AAAA') => `${enc(JSON.stringify(h))}.${enc(JSON.stringify(p))}.${sig}`;
const NOW = Date.UTC(2026, 0, 1);

describe('F2-12 JWT decoder', () => {
  it('decodes Unicode and always states the signature is not verified', () => {
    const r = decodeJwt(`Bearer ${token({ alg: 'HS256' }, { n: 'Ñandú 😀' })}`, NOW);
    expect(r).toMatchObject({ ok: true, data: { algorithm: 'HS256', status: 'no-dates', signatureBytes: 3 } });
    expect(r.ok && r.data.payload).toContain('Ñandú 😀');
    expect(r.ok && r.warnings[0]).toContain('NO verificada');
  });
  it('evaluates exp and nbf at their boundaries', () => {
    const s = NOW / 1000;
    const status = (p: object) => {
      const r = decodeJwt(token({ alg: 'x' }, p), NOW);
      return r.ok && r.data.status;
    };
    expect(status({ exp: s })).toBe('expired');
    expect(status({ exp: s + 1, nbf: s })).toBe('in-window');
    expect(status({ nbf: s + 1 })).toBe('not-yet');
  });
  it('flags alg none and invalid dates', () => {
    const r = decodeJwt(token({ alg: 'none' }, { exp: 'mañana' }, ''), NOW);
    expect(r.ok && r.warnings).toHaveLength(3);
  });
  it('rejects malformed and encrypted tokens', () => {
    for (const bad of ['', 'a.b', 'a.b.c.d.e', '!!.e30.', `${enc('[]')}.e30.`, `_w.e30.`, `${enc('{}')}.${enc('no json')}.`]) expect(decodeJwt(bad, NOW).ok, bad).toBe(false);
  });
});
