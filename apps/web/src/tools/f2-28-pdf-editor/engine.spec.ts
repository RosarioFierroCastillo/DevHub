// @vitest-environment node
import { degrees, PDFDocument, PDFName, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { fileFrom } from '@/core/schema/schemaTool';
import { applyEdits, openForm, readForm, sampleForm, type Item, type PageView } from './engine';

const open = (bytes: Uint8Array) => getDocument({ data: bytes.slice(), verbosity: 0, useWasm: false }).promise;
async function views(bytes: Uint8Array): Promise<PageView[]> {
  const doc = await open(bytes);
  return Promise.all(Array.from({ length: doc.numPages }, async (_, i) => {
    const v = (await doc.getPage(i + 1)).getViewport({ scale: 1 });
    return { width: v.width, height: v.height, rotation: v.rotation, transform: [...v.transform] };
  }));
}
/** Text with its on-screen position, as the real viewer sees it */
async function seen(bytes: Uint8Array) {
  const page = await (await open(bytes)).getPage(1);
  const v = page.getViewport({ scale: 1 });
  return (await page.getTextContent()).items.flatMap((t) => {
    if (!('str' in t) || !t.str) return [];
    const [x, y] = v.convertToViewportPoint(t.transform[4], t.transform[5]);
    const [ex, ey] = v.convertToViewportPoint(t.transform[4] + t.transform[0], t.transform[5] + t.transform[1]);
    return [{ text: t.str, x, y, size: Math.hypot(ex - x, ey - y), upright: ex > x && Math.abs(ey - y) < 0.01 }];
  });
}
const text = (o: Partial<Item> = {}): Item => ({ id: 1, type: 'text', page: 0, x: 50, y: 40, text: 'Hola', size: 20, color: '#ff0000', bold: false, ...o }) as Item;
const save = async (bytes: Uint8Array, o: Partial<Parameters<typeof applyEdits>[1]>) => {
  const r = await applyEdits(fileFrom('a.pdf', bytes), { pages: await views(bytes), values: {}, items: [], flatten: false, ...o });
  if (!r.ok) throw new Error(r.message);
  return { ...r.data, warnings: r.warnings };
};

describe('F2-28 PDF editor', () => {
  it('writes text where it was placed, also on rotated, cropped and scaled pages', async () => {
    for (const rotation of [0, 90, 180, 270]) {
      for (const extra of ['none', 'crop', 'unit']) {
        const d = await PDFDocument.create();
        const p = d.addPage([400, 300]);
        p.setRotation(degrees(rotation));
        if (extra === 'crop') p.setCropBox(30, 20, 300, 250);
        if (extra === 'unit') p.node.set(PDFName.of('UserUnit'), d.context.obj(2));
        const out = await save(await d.save(), { items: [text({ text: 'Uno\nDós' } as Partial<Item>)] });
        const got = await seen(out.bytes);
        expect(got.map((g) => g.text), `${rotation} ${extra}`).toEqual(['Uno', 'Dós']);
        got.forEach((g, i) => {
          expect([g.x, g.y, g.size].map((n) => Math.round(n * 10) / 10), `${rotation} ${extra}`).toEqual([50, 59 + 24 * i, 20]);
          expect(g.upright).toBe(true);
        });
      }
    }
  });

  it('reads and fills every kind of field, and leaves the others alone', async () => {
    const bytes = await sampleForm();
    const pages = await views(bytes);
    const r = await openForm(fileFrom('a.pdf', bytes), pages);
    if (!r.ok) throw new Error(r.message);
    expect(r.data.fields.map((f) => [f.name, f.kind])).toEqual([['nombre', 'text'], ['area', 'dropdown'], ['turno', 'radio'], ['motivo', 'text'], ['acepto', 'check']]);
    const name = r.data.fields[0]!.widgets[0]!;
    expect([name.x, name.y, name.w, name.h].map(Math.round)).toEqual([200, 792 - 633 - 22, 341, 23]); // pdf-lib adds the border
    expect(r.data.fields[2]!.widgets.map((w) => w.option)).toEqual(['Mañana', 'Tarde']);
    const out = await save(bytes, { values: { nombre: 'José Ñandú 😀', area: 'Compras', turno: 'Tarde', acepto: true } });
    expect(out.warnings).toHaveLength(1);
    expect(out.name).toBe('a-editado.pdf');
    expect(readForm(await PDFDocument.load(out.bytes), pages).values).toEqual({ nombre: 'José Ñandú ?', area: 'Compras', turno: 'Tarde', motivo: '', acepto: true });
    const emptied = await save(out.bytes, { values: { nombre: '', area: '', turno: '', acepto: false } });
    expect(readForm(await PDFDocument.load(emptied.bytes), pages).values).toEqual({ nombre: '', area: '', turno: '', motivo: '', acepto: false });
  });

  it('locks the form into the page', async () => {
    const out = await save(await sampleForm(), { values: { nombre: 'Ana' }, items: [{ id: 2, type: 'field-text', page: 0, x: 10, y: 10, w: 90, h: 20, color: '', name: 'x' }], flatten: true });
    expect((await PDFDocument.load(out.bytes)).getForm().getFields()).toHaveLength(0);
    expect((await seen(out.bytes)).map((s) => s.text)).toContain('Ana');
  });

  it('creates fields with unique names and the exact box, whatever the rotation', async () => {
    for (const rotation of [0, 90, 180, 270]) {
      const d = await PDFDocument.create();
      d.addPage([400, 300]).setRotation(degrees(rotation));
      const box = { page: 0, x: 60, y: 30, w: 120, h: 24, color: '' };
      const out = await save(await d.save(), {
        items: [{ id: 1, type: 'field-text', name: 'a.b', ...box }, { id: 2, type: 'field-text', name: 'a_b', ...box }, { id: 3, type: 'field-check', name: '', ...box, w: 14, h: 14 }],
      });
      const doc = await PDFDocument.load(out.bytes);
      const { fields } = readForm(doc, await views(out.bytes));
      expect(fields.map((f) => [f.name, f.kind])).toEqual([['a_b', 'text'], ['a_b_2', 'text'], ['campo', 'check']]);
      const w = fields[0]!.widgets[0]!;
      expect([w.x, w.y, w.w, w.h].map(Math.round), String(rotation)).toEqual([60, 30, 120, 24]);
      expect(doc.getForm().getField('a_b').acroField.getWidgets()[0]!.getAppearanceCharacteristics()?.getRotation() ?? 0).toBe(rotation);
    }
  });

  it('keeps documents without a form free of one, and draws covers under text', async () => {
    const d = await PDFDocument.create();
    d.addPage([200, 200]).drawText('Viejo', { font: await d.embedFont(StandardFonts.Helvetica) });
    const out = await save(await d.save(), { items: [text(), { id: 2, type: 'cover', page: 0, x: 0, y: 0, w: 200, h: 200, color: '#ffffff', name: '' }] });
    const doc = await PDFDocument.load(out.bytes);
    expect(doc.catalog.has(PDFName.of('AcroForm'))).toBe(false);
    // Covering does not erase: the interface says so
    expect((await seen(out.bytes)).map((s) => s.text)).toEqual(['Viejo', 'Hola']);
  });

  it('reports fields it cannot fill and files it cannot edit', async () => {
    const out = await save(await sampleForm(), { values: { 'no existe': 'x', nombre: 'Ana' } });
    expect(out.warnings.join()).toContain('no existe');
    expect((await openForm(fileFrom('x.pdf', 'hola'), [])).ok).toBe(false);
  });
});
