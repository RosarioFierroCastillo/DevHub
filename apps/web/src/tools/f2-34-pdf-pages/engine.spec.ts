import { degrees, PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { fileFrom } from '@/core/schema/schemaTool';
import { buildPdf, moveTogether, nudge, samplePages, type PagePlan } from './engine';

const sized = async (name: string, widths: number[], turned = 0) => {
  const d = await PDFDocument.create();
  for (const w of widths) d.addPage([w, 100]).setRotation(degrees(turned));
  return fileFrom(name, await d.save());
};
const page = (source: number | null, index = 0, turns = 0): PagePlan => ({ source, index, turns, width: 300, height: 400 });
const read = async (r: Awaited<ReturnType<typeof buildPdf>>) => {
  if (!r.ok) throw new Error(r.message);
  const doc = await PDFDocument.load(r.data.bytes);
  return { doc, pages: doc.getPages().map((p) => [p.getWidth(), p.getHeight(), p.getRotation().angle]) };
};

describe('F2-34 page order', () => {
  it('moves a choice together, wherever it is', () => {
    const list = [...'abcdef'];
    const move = (chosen: string, to: number) => moveTogether(list, (x) => chosen.includes(x), to).join('');
    expect([move('b', 0), move('b', 6), move('b', 1), move('b', 2), move('ae', 3)]).toEqual(['bacdef', 'acdefb', 'abcdef', 'abcdef', 'bcaedf']);
  });
  it('moves one step and stops at the ends', () => {
    const list = [...'abcd'];
    const step = (chosen: string, by: -1 | 1) => nudge(list, (x) => chosen.includes(x), by).join('');
    expect([step('b', -1), step('b', 1), step('a', -1), step('d', 1), step('bc', 1), step('', 1)]).toEqual(['bacd', 'acbd', 'abcd', 'abcd', 'adbc', 'abcd']);
  });
});

describe('F2-34 organized PDF', () => {
  it('mixes files, repeats, turns, drops and adds blank pages', async () => {
    const files = [await sized('a.pdf', [101, 102, 103]), await sized('b.pdf', [201], 270)];
    const r = await buildPdf(files, [page(0, 2), page(1, 0, 1), page(null), page(0, 0, -1), page(null, 0, 1), page(0, 0)]);
    expect((await read(r)).pages).toEqual([[103, 100, 0], [201, 100, 0], [300, 400, 0], [101, 100, 270], [400, 300, 0], [101, 100, 0]]);
    expect(r.ok && r.data.name).toBe('a-organizado.pdf');
  });
  it('removes for good the pages left out, even with links or a form across pages', async () => {
    const d = await PDFDocument.create();
    const [first, second] = [d.addPage([201, 100]), d.addPage([202, 100])];
    const radio = d.getForm().createRadioGroup('turno');
    radio.addOptionToPage('a', first!);
    radio.addOptionToPage('b', second!);
    const link = d.context.register(d.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 9, 9], Dest: [second!.ref, 'Fit'] }));
    first!.node.addAnnot(link);
    const r = await buildPdf([fileFrom('a.pdf', await d.save())], [page(0, 0)]);
    const { doc } = await read(r);
    const sheets = doc.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFDict && o.lookup(PDFName.of('Type')) === PDFName.of('Page'));
    expect(sheets).toHaveLength(1);
    expect(r.ok && r.warnings).toHaveLength(1);
  });
  it('explains an empty list and a file that is not a PDF', async () => {
    expect(await buildPdf([], [])).toMatchObject({ ok: false, code: 'EMPTY' });
    expect(await buildPdf([fileFrom('x.pdf', 'hola')], [page(0)])).toMatchObject({ ok: false, code: 'TYPE' });
  });
  it('has a sample with something to fix', async () => {
    expect((await PDFDocument.load(await samplePages())).getPages().map((p) => p.getRotation().angle)).toEqual([0, 0, 0, 90, 0]);
  });
});
