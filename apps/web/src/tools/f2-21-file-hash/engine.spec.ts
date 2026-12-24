// @vitest-environment node
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { toHex } from '@/core/files/binary';
import { fileFrom } from '@/core/schema/schemaTool';
import { hashFiles, md5 } from './engine';

const live = new AbortController().signal;

describe('F2-21 file hash', () => {
  it('matches a reference MD5 at every padding boundary', () => {
    for (const n of [0, 1, 54, 55, 56, 57, 63, 64, 65, 119, 120, 1000, 100_003]) {
      const data = Uint8Array.from({ length: n }, (_, i) => (i * 31 + 7) & 255);
      expect(toHex(md5(data)), String(n)).toBe(createHash('md5').update(data).digest('hex'));
    }
  });
  it('compares hex and Base64 values', async () => {
    const f = [fileFrom('a', 'abc'), fileFrom('b', 'abd')];
    const hex = createHash('sha256').update('abc').digest('hex').toUpperCase();
    const r = await hashFiles(f, 'SHA-256', 'hex', hex, live);
    expect(r.ok && r.data.map((x) => x.match)).toEqual([true, false]);
    const b64 = createHash('sha512').update('abc').digest('base64');
    expect(await hashFiles(f.slice(0, 1), 'SHA-512', 'base64', b64, live)).toMatchObject({ data: [{ hash: b64, match: true }] });
  });
  it('warns about MD5 and rejects wrong-length expectations', async () => {
    const r = await hashFiles([fileFrom('a', '')], 'MD5', 'hex', '', live);
    expect(r).toMatchObject({ data: [{ hash: 'd41d8cd98f00b204e9800998ecf8427e', match: null }] });
    expect(r.ok && r.warnings).toHaveLength(1);
    expect((await hashFiles([fileFrom('a', '')], 'SHA-256', 'hex', 'abc', live)).ok).toBe(false);
    expect((await hashFiles([], 'MD5', 'hex', '', live)).ok).toBe(false);
  });
});
