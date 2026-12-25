// @vitest-environment node
import { PDFDocument, degrees } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { encodePng } from '@/core/files/binary';
import { fileFrom } from '@/core/schema/schemaTool';
import { applyEdits, type ImageItem, type PageView } from '@/tools/f2-28-pdf-editor/engine';
import { sampleContract, spread } from './engine';
import { forceOf, hasClearBackground, inkBox, paperToInk, type Pixels } from './ink';

const picture = (width: number, height: number, paint: (x: number, y: number) => number, alpha = 255): Pixels => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([paint(x, y), paint(x, y), paint(x, y), alpha], (y * width + x) * 4);
  return { data, width, height };
};
const alphaAt = (p: Pixels, x: number, y: number) => p.data[(y * p.width + x) * 4 + 3]!;

describe('Signature from a photo', () => {
  const line = (x: number, y: number) => x >= 60 && x < 240 && y >= 70 && y < 76;
  it('removes the paper even when half of it is in shadow', () => {
    // The shadowed paper (110) is darker than some ink in the light would be
    const paper = (x: number) => 235 - (x / 300) * 125;
    const p = paperToInk(picture(300, 150, (x, y) => (line(x, y) ? paper(x) * 0.35 : paper(x))), 0.35, [10, 20, 200]);
    for (const x of [70, 150, 230]) {
      expect(alphaAt(p, x, 72), `ink ${x}`).toBe(255);
      expect(alphaAt(p, x, 30), `paper ${x}`).toBe(0);
    }
    expect([...p.data.slice((72 * 300 + 150) * 4, (72 * 300 + 150) * 4 + 3)]).toEqual([10, 20, 200]);
    expect(inkBox(p, 0)).toEqual({ x: 60, y: 70, width: 180, height: 6 });
  });
  it('cleans more or less, as asked, and can keep the colour', () => {
    const faint = picture(200, 100, (_, y) => (y === 50 || y === 51 ? 170 : 230));
    expect(inkBox(paperToInk(faint, 0, null))).not.toBeNull();
    expect(inkBox(paperToInk(faint, 1, null))).toBeNull();
    expect(paperToInk(faint, 0, null).data[50 * 200 * 4]).toBe(170);
  });
  it('ignores loose dots and says when there is nothing', () => {
    const p = picture(100, 100, () => 0, 0);
    expect(inkBox(p)).toBeNull();
    p.data[3] = 255;
    expect(inkBox(p)).toBeNull();
    expect(hasClearBackground(p)).toBe(true);
    expect(hasClearBackground(picture(10, 10, () => 255))).toBe(false);
  });
  it('makes fast strokes thinner, and respects the pressure of a pen', () => {
    expect(forceOf(40, 10, 1)).toBeLessThan(forceOf(2, 10, 1));
    expect(forceOf(5, 10, 1, 0.1)).toBeLessThan(forceOf(5, 10, 1, 0.9));
  });
});

describe('Signature on the page', () => {
  const png = encodePng(20, 10, () => [0, 0, 0, 255]);
  const item = (o: Partial<ImageItem> = {}): ImageItem => ({ id: 1, type: 'image', page: 0, x: 40, y: 200, w: 100, h: 50, url: '', png, ...o });
  const open = (bytes: Uint8Array) => getDocument({ data: bytes.slice(), verbosity: 0, useWasm: false }).promise;

  it('lands where it was placed and upright, also on turned and cropped pages', async () => {
    for (const rotation of [0, 90, 180, 270]) {
      const d = await PDFDocument.create();
      const sheet = d.addPage([500, 400]);
      sheet.setRotation(degrees(rotation));
      sheet.setCropBox(20, 10, 450, 380);
      const bytes = await d.save();
      const v = (await (await open(bytes)).getPage(1)).getViewport({ scale: 1 });
      const pages: PageView[] = [{ width: v.width, height: v.height, rotation: v.rotation, transform: [...v.transform] }];
      const r = await applyEdits(fileFrom('a.pdf', bytes), { pages, values: {}, items: [item()], flatten: false, ending: 'firmado' });
      if (!r.ok) throw new Error(r.message);
      expect(r.data.name).toBe('a-firmado.pdf');
      const page = await (await open(r.data.bytes)).getPage(1);
      const ops = await page.getOperatorList();
      // Every transformation before the picture, applied to its unit square
      let m = [1, 0, 0, 1, 0, 0];
      const by = (n: number[]) => (m = [m[0]! * n[0]! + m[2]! * n[1]!, m[1]! * n[0]! + m[3]! * n[1]!, m[0]! * n[2]! + m[2]! * n[3]!, m[1]! * n[2]! + m[3]! * n[3]!, m[0]! * n[4]! + m[2]! * n[5]! + m[4]!, m[1]! * n[4]! + m[3]! * n[5]! + m[5]!]);
      const end = ops.fnArray.findIndex((f) => f === OPS.paintImageXObject || f === OPS.paintInlineImageXObject);
      expect(end).toBeGreaterThan(-1);
      for (let i = 0; i < end; i++) if (ops.fnArray[i] === OPS.transform) by([...(ops.argsArray[i] as number[])]);
      const seen = (x: number, y: number) => page.getViewport({ scale: 1 }).convertToViewportPoint(m[0]! * x + m[2]! * y + m[4]!, m[1]! * x + m[3]! * y + m[5]!).map((n: number) => Math.round(n * 10) / 10);
      expect([seen(0, 1), seen(1, 1), seen(0, 0)], String(rotation)).toEqual([[40, 200], [140, 200], [40, 250]]);
    }
  });
  it('repeats on the other pages at the same distance from the edge', () => {
    const view = (width: number, height: number): PageView => ({ width, height, rotation: 0, transform: [1, 0, 0, -1, 0, height] });
    const copies = spread(item({ x: 480, y: 700 }), [view(600, 800), view(600, 800), view(800, 600), view(60, 800)]);
    expect(copies.map((c) => [c.page, c.x, c.y, c.w])).toEqual([[1, 480, 700, 100], [2, 680, 500, 100], [3, 0, 720, 60]]);
    expect(spread(item({ x: 10, y: 20 }), [view(600, 800), view(800, 600)])[0]).toMatchObject({ x: 10, y: 20 });
  });
  it('has a two page sample', async () => {
    expect((await PDFDocument.load(await sampleContract())).getPageCount()).toBe(2);
  });
});
