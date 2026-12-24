// @vitest-environment node
import { unzipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { samplePng } from '@/core/files/binary';
import { fileFrom } from '@/core/schema/schemaTool';
import { imagesToPdf, mergePdfs, parsePageRanges, samplePdf, splitPdf } from './engine';

const sized = async (name: string, widths: number[]) => {
  const d = await PDFDocument.create();
  for (const w of widths) d.addPage([w, 100]);
  return fileFrom(name, await d.save());
};
const widths = async (b: Uint8Array) => (await PDFDocument.load(b)).getPages().map((p) => p.getWidth());

describe('F2-18 PDF tools', () => {
  it('merges in the given order without mutating inputs', async () => {
    const a = await sized('a', [101, 102]);
    const b = await sized('b', [201]);
    const copy = a.bytes.slice();
    const r = await mergePdfs([b, a]);
    expect(r.ok && (await widths(r.data.file.bytes))).toEqual([201, 101, 102]);
    expect(a.bytes).toEqual(copy);
  });
  it('extracts in order, splits by range and by page', async () => {
    const f = await sized('x.pdf', [1, 2, 3, 4].map((n) => n * 100));
    const e = await splitPdf(f, 'extract', '4, 1-2');
    expect(e.ok && (await widths(e.data.file.bytes))).toEqual([400, 100, 200]);
    const s = await splitPdf(f, 'ranges', '1-2, 3-');
    expect(s.ok && Object.keys(unzipSync(s.data.file.bytes))).toEqual(['x-1.pdf', 'x-2.pdf']);
    expect(await splitPdf(f, 'each', '')).toMatchObject({ data: { documents: 4 } });
  });
  it('validates page ranges', () => {
    for (const bad of ['', '0', '5', '3-1', '1-9', 'a', '1--2']) expect(parsePageRanges(bad, 4).ok, bad).toBe(false);
  });
  it('places images on pages', async () => {
    const img = fileFrom('a.png', samplePng(30, 20));
    const r = await imagesToPdf([img, img], 'image', 5);
    expect(r.ok && (await widths(r.data.file.bytes))).toEqual([40, 40]);
    const letter = await imagesToPdf([img], 'letter', 24);
    expect(letter.ok && (await widths(letter.data.file.bytes))).toEqual([792]);
  });
  it('warns about signatures and rejects encrypted, damaged and foreign files', async () => {
    const plain = await samplePdf('t', 1);
    const signed = fileFrom('f.pdf', new Uint8Array([...plain, ...new TextEncoder().encode('\n%/ByteRange [0 1 2 3]')]));
    const m = await mergePdfs([signed, fileFrom('b.pdf', plain)]);
    expect(m.ok && m.warnings.some((w) => w.includes('firma'))).toBe(true);
    const enc = await PDFDocument.create();
    enc.addPage();
    enc.context.trailerInfo.Encrypt = enc.context.register(enc.context.obj({ Filter: 'Standard' }));
    const r = await splitPdf(fileFrom('c.pdf', await enc.save({ useObjectStreams: false })), 'each', '');
    expect(r).toMatchObject({ ok: false, code: 'ENCRYPTED' });
    expect((await splitPdf(fileFrom('d.pdf', '%PDF-1.7 basura'), 'each', '')).ok).toBe(false);
    expect((await mergePdfs([fileFrom('a', 'hola'), signed])).ok).toBe(false);
    expect((await imagesToPdf([fileFrom('a.png', samplePng().subarray(0, 40))], 'a4', 0)).ok).toBe(false);
  });
});
