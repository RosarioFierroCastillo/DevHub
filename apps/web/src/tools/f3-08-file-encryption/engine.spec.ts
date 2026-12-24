// @vitest-environment node
import { createDecipheriv, pbkdf2Sync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { fileFrom } from '@/core/schema/schemaTool';
import { decryptFile, encryptFile, ITERATIONS } from './engine';

const pass = 'contraseña larga ñ';
const seal = async (content: string | Uint8Array, name = 'año.txt') => {
  const r = await encryptFile(fileFrom(name, content), pass, pass);
  if (!r.ok) throw new Error(r.message);
  return r.data;
};

describe('F3-08 file encryption', () => {
  it('round-trips content and name, including empty and binary files', async () => {
    for (const content of [new Uint8Array(0), crypto.getRandomValues(new Uint8Array(50_000))]) {
      const enc = await seal(content);
      const dec = await decryptFile(fileFrom(enc.name, enc.bytes), pass);
      expect(dec.ok && dec.data.name).toBe('año.txt');
      expect(dec.ok && dec.data.bytes).toEqual(content);
    }
  });
  it('is readable by an independent implementation of the documented format', async () => {
    const { bytes: b } = await seal('hola');
    expect(Buffer.from(b.subarray(0, 5)).toString()).toBe('LFENC');
    expect(Buffer.from(b).readUInt32BE(6)).toBe(ITERATIONS);
    const key = pbkdf2Sync(pass.normalize('NFC'), b.subarray(10, 26), ITERATIONS, 32, 'sha256');
    const d = createDecipheriv('aes-256-gcm', key, b.subarray(26, 38));
    d.setAAD(b.subarray(0, 38));
    d.setAuthTag(b.subarray(-16));
    const plain = Buffer.concat([d.update(b.subarray(38, -16)), d.final()]);
    expect(plain.subarray(2 + plain.readUInt16BE(0)).toString()).toBe('hola');
  });
  it('never repeats salt or nonce and hides the name', async () => {
    const [a, b] = await Promise.all([seal('x'), seal('x')]);
    expect(Buffer.from(a.bytes.subarray(10, 38))).not.toEqual(Buffer.from(b.bytes.subarray(10, 38)));
    expect(Buffer.from(a.bytes).includes('txt')).toBe(false);
  });
  it('detects any modification, truncation and wrong passwords', async () => {
    const { bytes } = await seal('dato');
    for (const at of [11, 27, 38, bytes.length - 1]) {
      const bad = bytes.slice();
      bad[at]! ^= 1;
      expect(await decryptFile(fileFrom('a', bad), pass), String(at)).toMatchObject({ code: 'AUTH' });
    }
    expect((await decryptFile(fileFrom('a', bytes.subarray(0, -1)), pass)).ok).toBe(false);
    expect(await decryptFile(fileFrom('a', bytes), `${pass}.`)).toMatchObject({ code: 'AUTH' });
  });
  it('rejects weak input, foreign files and hostile parameters', async () => {
    expect((await encryptFile(fileFrom('a', 'x'), 'corta', 'corta')).ok).toBe(false);
    expect(await encryptFile(fileFrom('a', 'x'), pass, 'otra')).toMatchObject({ code: 'CONFIRM' });
    expect(await decryptFile(fileFrom('a', 'x'.repeat(100)), pass)).toMatchObject({ code: 'FORMAT' });
    const { bytes } = await seal('x');
    const slow = bytes.slice();
    new DataView(slow.buffer).setUint32(6, 4_000_000_000);
    expect(await decryptFile(fileFrom('a', slow), pass)).toMatchObject({ code: 'FORMAT' });
    const v2 = bytes.slice();
    v2[5] = 2;
    expect(await decryptFile(fileFrom('a', v2), pass)).toMatchObject({ code: 'VERSION' });
  });
  it('neutralizes unsafe names stored in the file', async () => {
    const enc = await seal('x', '../../x.txt');
    const dec = await decryptFile(fileFrom('a', enc.bytes), pass);
    expect(dec.ok && dec.data.name).not.toMatch(/[\\/]/);
  });
});
