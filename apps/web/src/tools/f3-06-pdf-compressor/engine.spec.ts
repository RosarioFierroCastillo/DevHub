// @vitest-environment node
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { fileFrom } from '@/core/schema/schemaTool';
import { samplePdf } from '@/tools/f2-18-pdf-tools/engine';
import { compressPdf, stripJpegMetadata } from './engine';

describe('F3-06 PDF compressor (lossless parts)', () => {
  it('packs raw streams, drops unreachable objects and keeps pages', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([300, 200]);
    const text = new TextEncoder().encode('0 0 m 10 10 l S\n'.repeat(3000));
    const dict = doc.context.obj({});
    page.node.set(PDFName.of('Contents'), doc.context.register(PDFRawStream.of(dict, text)));
    doc.context.register(PDFRawStream.of(doc.context.obj({}), crypto.getRandomValues(new Uint8Array(20_000))));
    const file = fileFrom('a.pdf', await doc.save({ useObjectStreams: false }));
    const r = await compressPdf(file, 'lossless');
    if (!r.ok || !r.data.file) throw new Error('expected a file');
    expect(r.data.removedObjects).toBe(1);
    expect(r.data.after).toBeLessThan(5000);
    expect(r.data.file.name).toBe('a-comprimido.pdf');
    const again = await PDFDocument.load(r.data.file.bytes);
    expect(again.getPageCount()).toBe(1);
    expect(again.getPage(0).getWidth()).toBe(300);
  });
  it('does not offer a file when nothing was gained', async () => {
    const first = await compressPdf(fileFrom('a.pdf', await samplePdf('x', 3)), 'lossless');
    const bytes = first.ok && first.data.file ? first.data.file.bytes : await samplePdf('x', 3);
    const r = await compressPdf(fileFrom('b.pdf', bytes), 'lossless');
    if (!r.ok) throw new Error(r.message);
    if (r.data.after >= r.data.before) expect(r.data.file).toBeNull();
    else expect(r.data.before - r.data.after).toBeLessThan(100);
  });
  it('removes EXIF and ICC but keeps the Adobe colour marker and image data', () => {
    const seg = (m: number, ...d: number[]) => [0xff, m, 0, d.length + 2, ...d];
    const jpg = Uint8Array.from([0xff, 0xd8, ...seg(0xe0, 1), ...seg(0xe1, 9, 9), ...seg(0xe2, 8), ...seg(0xee, 7), ...seg(0xdb, 5), 0xff, 0xda, 1, 2, 3]);
    expect([...stripJpegMetadata(jpg)]).toEqual([0xff, 0xd8, ...seg(0xe0, 1), ...seg(0xee, 7), ...seg(0xdb, 5), 0xff, 0xda, 1, 2, 3]);
  });
  it('rejects missing and foreign files', async () => {
    expect((await compressPdf(undefined, 'lossless')).ok).toBe(false);
    expect((await compressPdf(fileFrom('a.pdf', 'hola'), 'lossless')).ok).toBe(false);
  });
});
