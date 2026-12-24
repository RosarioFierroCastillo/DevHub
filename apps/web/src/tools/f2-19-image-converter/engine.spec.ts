// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { encodePng, imageSize, samplePng, sniffType } from '@/core/files/binary';
import { fileFrom } from '@/core/schema/schemaTool';
import { convertImages, fitSize, outputNames, validateImage } from './engine';

const opts = { format: 'jpeg', quality: 80, maxWidth: NaN, maxHeight: NaN } as const;
const live = new AbortController().signal;

describe('F2-19 image converter (pure parts)', () => {
  it('fits proportionally and never enlarges', () => {
    expect(fitSize(4000, 3000, 1000, NaN)).toEqual({ width: 1000, height: 750 });
    expect(fitSize(100, 50, 1000, 1000)).toEqual({ width: 100, height: 50 });
    expect(fitSize(5000, 1, 10, 10)).toEqual({ width: 10, height: 1 });
  });
  it('reads headers of each format', () => {
    expect(imageSize(samplePng(30, 20))).toEqual({ width: 30, height: 20 });
    const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 1, 0, 2, 0, 1, 1, 0x11, 0]);
    expect(imageSize(jpg)).toEqual({ width: 512, height: 256 });
    const webp = new Uint8Array(30);
    webp.set(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8X'));
    webp[24] = 99;
    webp[27] = 49;
    expect(imageSize(webp)).toEqual({ width: 100, height: 50 });
    expect(imageSize(jpg.subarray(0, 12))).toBeNull();
    expect(sniffType(new Uint8Array(0))).toBe('unknown');
  });
  it('rejects bombs, foreign files and bad options before decoding', async () => {
    const bomb = encodePng(1, 1, () => [0, 0, 0, 0]);
    new DataView(bomb.buffer).setUint32(16, 100_000);
    new DataView(bomb.buffer).setUint32(20, 100_000);
    expect(validateImage(fileFrom('b.png', bomb))).toMatchObject({ code: 'PIXELS' });
    expect((await convertImages([fileFrom('x.png', '<svg/>')], opts, live)).ok).toBe(false);
    expect((await convertImages([], opts, live)).ok).toBe(false);
    expect((await convertImages([fileFrom('a.png', samplePng())], { ...opts, quality: 0 }, live)).ok).toBe(false);
  });
  it('avoids duplicate output names', () => {
    expect(outputNames(['a.png', 'A.webp', '.png'], 'jpeg')).toEqual(['a.jpg', 'A-2.jpg', 'imagen.jpg']);
  });
});
