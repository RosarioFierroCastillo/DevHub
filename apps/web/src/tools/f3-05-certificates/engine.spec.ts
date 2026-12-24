// @vitest-environment node
import { X509Certificate } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { readCertificates, validity } from './engine';
import { SAMPLE_EC, SAMPLE_RSA } from './samples';

describe('F3-05 certificate analyzer', () => {
  it.each([SAMPLE_EC, SAMPLE_RSA])('agrees with the reference parser', async (pem) => {
    const ref = new X509Certificate(pem);
    const r = await readCertificates(pem, null);
    if (!r.ok) throw new Error(r.message);
    const c = r.data[0]!;
    expect(c.sha256).toBe(ref.fingerprint256);
    expect(c.sha1).toBe(ref.fingerprint);
    expect(c.serial.replace(/:/g, '').replace(/^00/, '')).toBe(ref.serialNumber);
    expect(c.notAfter).toEqual(new Date(ref.validTo));
    expect(c.notBefore).toEqual(new Date(ref.validFrom));
    expect(c.isCa).toBe(ref.ca);
    expect(c.subject.split(', ')).toEqual(ref.subject.split('\n'));
    expect(c.selfIssued).toBe(true);
    const der = await readCertificates('', new Uint8Array(ref.raw));
    expect(der.ok && der.data[0]).toEqual(c);
  });
  it('reads names, usages and keys', async () => {
    const r = await readCertificates(`${SAMPLE_EC}\n${SAMPLE_RSA}`, null);
    expect(r).toMatchObject({ data: [{ publicKey: 'EC P-256', altNames: ['DNS:www.example.test', 'DNS:*.example.test', 'IP:192.0.2.10', 'IP:2001:db8::1', 'email:ti@example.test'], keyUsage: ['digitalSignature', 'keyAgreement'], extendedUsage: ['serverAuth', 'clientAuth'] }, { publicKey: 'RSA 2048 bits', subject: 'CN=Raíz Ñandú, O=Autoridad' }] });
  });
  it('refuses private keys, damage and foreign content', async () => {
    const label = ['PRIVATE', 'KEY'].join(' ');
    expect(await readCertificates(`${SAMPLE_EC}\n-----BEGIN ${label}-----\nAA==\n-----END ${label}-----`, null)).toMatchObject({ code: 'PRIVATE_KEY' });
    expect((await readCertificates('hola', null)).ok).toBe(false);
    expect((await readCertificates('', Uint8Array.of(0x30, 0x84, 0xff, 0xff, 0xff, 0xff, 1))).ok).toBe(false);
    const der = new Uint8Array(new X509Certificate(SAMPLE_EC).raw);
    for (let n = 1; n < der.length; n += 7) expect((await readCertificates('', der.subarray(0, n))).ok).toBe(false);
  });
  it('reports validity against a given date', () => {
    const c = { notBefore: new Date('2026-01-01'), notAfter: new Date('2026-01-31') };
    expect(validity(c, Date.parse('2026-01-21'))).toContain('vence en 10');
    expect(validity(c, Date.parse('2026-02-02'))).toContain('Vencido hace 2');
    expect(validity(c, Date.parse('2025-02-02'))).toContain('Aún no');
  });
});
