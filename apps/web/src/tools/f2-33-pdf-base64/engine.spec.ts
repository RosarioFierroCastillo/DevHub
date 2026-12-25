import { describe, expect, it } from 'vitest';
import { samplePng, toBase64 } from '@/core/files/binary';
import { fileFrom } from '@/core/schema/schemaTool';
import { samplePdf } from '@/tools/f2-18-pdf-tools/engine';
import { base64ToPdf, pdfToBase64, type Shape } from './engine';

const encoded = async (shape: Shape) => {
  const bytes = await samplePdf('Prueba', 3);
  const r = pdfToBase64(fileFrom('a.pdf', bytes), shape);
  if (!r.ok) throw new Error(r.message);
  return { bytes, text: r.data.text };
};

describe('F2-33 PDF and Base64', () => {
  it('gives back the same bytes in every format', async () => {
    for (const shape of ['plain', 'data', 'lines'] as const) {
      const { bytes, text } = await encoded(shape);
      const back = base64ToPdf(text, undefined, '');
      expect(back).toMatchObject({ ok: true, warnings: [], data: { file: { name: 'documento.pdf', mime: 'application/pdf' } } });
      expect(back.ok && Buffer.from(back.data.file.bytes).equals(Buffer.from(bytes)), shape).toBe(true);
    }
    expect((await encoded('plain')).text).toMatch(/^JVBERi0/);
    expect((await encoded('data')).text).toMatch(/^data:application\/pdf;base64,JVBERi0/);
    expect((await encoded('lines')).text.split('\n').every((l) => l.length <= 76)).toBe(true);
  });
  it('accepts the variant for links, a file and a name', async () => {
    const { text } = await encoded('plain');
    const link = text.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(base64ToPdf(link, undefined, 'Mi recibo.PDF')).toMatchObject({ data: { file: { name: 'Mi_recibo.pdf' } } });
    expect(base64ToPdf('se ignora', fileFrom('factura.pdf.b64.txt', text), '')).toMatchObject({ data: { file: { name: 'factura.pdf' } } });
  });
  it('drops what comes before the PDF and warns when the end is missing', async () => {
    const { bytes } = await encoded('plain');
    const early = base64ToPdf(toBase64(Uint8Array.from([239, 187, 191, 10, ...bytes])), undefined, '');
    expect(early.ok && early.data.file.bytes.length).toBe(bytes.length);
    const cut = base64ToPdf(toBase64(bytes.slice(0, 600)), undefined, '');
    expect(cut.ok && cut.warnings).toHaveLength(1);
  });
  it('explains what is wrong', async () => {
    const message = (r: ReturnType<typeof base64ToPdf>) => (r.ok ? '' : r.message);
    expect(message(base64ToPdf('  ', undefined, ''))).toContain('Pega el código');
    expect(message(base64ToPdf('data:application/pdf;base64,', undefined, ''))).toContain('después del prefijo');
    expect(message(base64ToPdf('JVBE*', undefined, ''))).toContain('"*" en la posición 5');
    expect(message(base64ToPdf('JVBER', undefined, ''))).toContain('incompleto');
    expect(message(base64ToPdf(toBase64(samplePng()), undefined, ''))).toContain('.png');
    expect(message(base64ToPdf('SG9sYQ==', undefined, ''))).toContain('no es un PDF');
    expect(message(base64ToPdf('', fileFrom('x.pdf', await samplePdf('x', 1)), ''))).toContain('ya es un PDF');
    expect(pdfToBase64(fileFrom('foto.png', samplePng()), 'plain')).toMatchObject({ ok: false, code: 'FORMAT' });
    expect(pdfToBase64(undefined, 'plain').ok).toBe(false);
  });
});
