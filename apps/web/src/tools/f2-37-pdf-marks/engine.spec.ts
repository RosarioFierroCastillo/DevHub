// @vitest-environment node
import { degrees, PDFDocument } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { encodePng } from '@/core/files/binary';
import { fileFrom } from '@/core/schema/schemaTool';
import { addNumbers, addWatermark, type Numbering, type Watermark } from './engine';

async function sheets(turns: number[]) {
  const d = await PDFDocument.create();
  for (const t of turns) {
    const p = d.addPage([500, 400]);
    p.setRotation(degrees(t));
    p.setCropBox(20, 10, 450, 380);
  }
  return fileFrom('hojas.pdf', await d.save());
}
/** Texts as they are seen: position of the start, from the top left corner, and tilt in degrees */
async function seen(bytes: Uint8Array) {
  const pdf = await getDocument({ data: bytes.slice(), verbosity: 0, useWasm: false }).promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const v = page.getViewport({ scale: 1 });
    const items = (await page.getTextContent()).items.flatMap((t) => {
      if (!('str' in t) || !t.str) return [];
      const [a, b, , , e, f] = t.transform as number[];
      const [x, y] = v.convertToViewportPoint(e!, f!) as [number, number];
      const [x2, y2] = v.convertToViewportPoint(e! + a!, f! + b!) as [number, number];
      return [{ text: t.str, x, y, width: t.width, tilt: Math.round((Math.atan2(y - y2, x2 - x) * 180) / Math.PI) }];
    });
    const pictures = (await page.getOperatorList()).fnArray.filter((f) => f === OPS.paintImageXObject || f === OPS.paintInlineImageXObject).length;
    pages.push({ width: v.width, height: v.height, items, pictures });
  }
  return pages;
}
const mark = (o: Partial<Watermark> = {}): Watermark => ({ text: 'COPIA', place: 'center', size: 'medium', ink: 'gray', opacity: 25, pages: '', ...o });
const number = (o: Partial<Numbering> = {}): Numbering => ({ place: 'bottom-center', style: 'n', from: 1, start: 1, size: 10, ...o });
const data = <T>(r: { ok: true; data: T } | { ok: false; message: string }): T => { if (!r.ok) throw new Error(r.message); return r.data; };

describe('F2-37 watermark', () => {
  it('is centred and upright on turned and cropped pages', async () => {
    const { file, pages } = data(await addWatermark(await sheets([0, 90, 180, 270]), mark()));
    expect([file.name, pages]).toEqual(['hojas-con-marca.pdf', 4]);
    for (const p of await seen(file.bytes)) {
      expect(p.items).toHaveLength(1);
      const [t] = p.items;
      expect(t!.tilt).toBe(0);
      expect(t!.x + t!.width / 2).toBeCloseTo(p.width / 2, 0);
      expect(Math.abs(t!.y - p.height / 2)).toBeLessThan(p.height * 0.12);
    }
  });
  it('tilts, repeats and respects the chosen pages', async () => {
    const tilted = await seen(data(await addWatermark(await sheets([0, 90]), mark({ place: 'diagonal' }))).file.bytes);
    expect(tilted.map((p) => p.items[0]!.tilt)).toEqual([40, 50]);
    const [first, second] = await seen(data(await addWatermark(await sheets([0, 0]), mark({ place: 'tile', pages: '2' }))).file.bytes);
    expect(first!.items).toHaveLength(0);
    expect(second!.items.length).toBeGreaterThan(6);
    // Long texts stay inside the page
    const [long] = await seen(data(await addWatermark(await sheets([0]), mark({ text: 'DOCUMENTO CONFIDENCIAL DE LA EMPRESA', size: 'large' }))).file.bytes);
    expect(long!.items[0]!.x).toBeGreaterThan(0);
    expect(long!.items[0]!.x + long!.items[0]!.width).toBeLessThan(long!.width);
  });
  it('takes a picture', async () => {
    const image = fileFrom('logo.png', encodePng(20, 10, () => [200, 0, 0, 128]), 'image/png');
    const [p] = await seen(data(await addWatermark(await sheets([90]), mark({ image }))).file.bytes);
    expect(p!.pictures).toBe(1);
  });
  it('explains what is wrong', async () => {
    const f = await sheets([0]);
    const code = async (o: Partial<Watermark>) => { const r = await addWatermark(f, mark(o)); return r.ok ? 'ok' : r.code; };
    expect(await code({ text: ' ' })).toBe('TEXT');
    expect(await code({ text: 'Año ✨' })).toBe('TEXT');
    expect(await code({ text: 'Revisión nº 3 — ñandú' })).toBe('ok');
    expect(await code({ opacity: 0 })).toBe('OPACITY');
    expect(await code({ pages: '4' })).toBe('RANGE');
    expect(await code({ image: fileFrom('x.png', 'hola') })).toBe('IMAGE');
  });
});

describe('F2-37 page numbers', () => {
  it('writes them at the bottom of what is seen, skipping the cover', async () => {
    const { file, pages } = data(await addNumbers(await sheets([0, 90, 180, 270]), number({ style: 'page-of', from: 2 })));
    expect(pages).toBe(3);
    const all = await seen(file.bytes);
    expect(all.map((p) => p.items.map((t) => t.text).join())).toEqual(['', 'Página 1 de 3', 'Página 2 de 3', 'Página 3 de 3']);
    for (const p of all.slice(1)) {
      expect(p.items[0]!.tilt).toBe(0);
      expect(p.height - p.items[0]!.y).toBeCloseTo(24, 0);
      expect(p.items[0]!.x + p.items[0]!.width / 2).toBeCloseTo(p.width / 2, 0);
    }
  });
  it('writes folios in the corner', async () => {
    const [p, q] = await seen(data(await addNumbers(await sheets([0, 0]), number({ style: 'folio', place: 'top-right', start: 99 }))).file.bytes);
    expect([p!.items[0]!.text, q!.items[0]!.text]).toEqual(['0099', '0100']);
    expect(p!.items[0]!.y).toBeLessThan(40);
    expect(p!.items[0]!.x).toBeGreaterThan(p!.width * 0.8);
  });
  it('explains what is wrong', async () => {
    const f = await sheets([0]);
    const code = async (o: Partial<Numbering>) => { const r = await addNumbers(f, number(o)); return r.ok ? 'ok' : r.code; };
    expect(await Promise.all([code({ from: 2 }), code({ start: 1.5 }), code({ size: Number.NaN })])).toEqual(['FROM', 'START', 'SIZE']);
  });
});
