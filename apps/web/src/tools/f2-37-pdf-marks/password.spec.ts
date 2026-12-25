// @vitest-environment node
import { PDFDocument, PDFHexString, PDFName, PDFString, StandardFonts } from '@cantoo/pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { fileFrom } from '@/core/schema/schemaTool';
import { addPassword, removePassword } from './password';

/** Texts with everything that could break: accents, parentheses and backslashes */
const TITLE = 'Título (uno \\ dos';
async function sample(objectStreams: boolean): Promise<Uint8Array> {
  const d = await PDFDocument.create();
  d.setTitle(TITLE);
  d.setLanguage('es-MX');
  const font = await d.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 3; i++) d.addPage([400, 300]).drawText(`Secreto ${i}`, { x: 20, y: 100, font });
  const field = d.getForm().createTextField('campo');
  field.setText('valor (a');
  field.addToPage(d.getPage(0), { x: 20, y: 20, width: 100, height: 20, font });
  d.getPage(0).node.set(PDFName.of('Marca'), PDFString.of('texto-suelto'));
  await d.attach(new Uint8Array([1, 2, 3]), 'nota.bin', { description: 'adjunto' });
  return d.save({ useObjectStreams: objectStreams });
}
async function look(bytes: Uint8Array, password?: string) {
  const pdf = await getDocument({ data: bytes.slice(), password, verbosity: 0, useWasm: false }).promise;
  const info = (await pdf.getMetadata()).info as { Title: string; Language: string };
  const notes = await (await pdf.getPage(1)).getAnnotations();
  const texts = [];
  for (let i = 1; i <= pdf.numPages; i++) texts.push((await (await pdf.getPage(i)).getTextContent()).items.map((t) => ('str' in t ? t.str : '')).join(''));
  return { title: info.Title, language: info.Language, texts, field: notes[0]?.fieldValue as string, attached: [...((await pdf.getAttachments()) as Map<string, { filename: string }> | null ?? new Map()).values()].map((a) => a.filename), permissions: await pdf.getPermissions() };
}
const CONTENT = { title: TITLE, language: 'es-MX', texts: ['Secreto 1', 'Secreto 2', 'Secreto 3'], field: 'valor (a', attached: ['nota.bin'] };
const KEY = 'ñandú (1) €';
const all = { password: KEY, repeat: KEY, print: true, copy: true };

describe('F2-37 PDF password', () => {
  it.each([true, false])('protects everything and gives it back intact (object streams: %s)', async (packed) => {
    const original = await sample(packed);
    expect(await look(original)).toMatchObject(CONTENT);
    const locked = await addPassword(fileFrom('a.pdf', original), all);
    if (!locked.ok) throw new Error(locked.message);
    const { file, pages } = locked.data;
    expect([file.name, pages]).toEqual(['a-protegido.pdf', 3]);
    // Another reader opens it with the password and only with it
    await expect(look(file.bytes)).rejects.toThrow(/password/i);
    await expect(look(file.bytes, 'otra')).rejects.toThrow(/password/i);
    expect(await look(file.bytes, KEY)).toMatchObject(CONTENT);
    const raw = Buffer.from(file.bytes).toString('latin1');
    for (const secret of ['Secreto', 'valor', 'texto-suelto', 'es-MX', 'nota.bin', Buffer.from('nota.bin').toString('hex').toUpperCase()]) expect(raw, secret).not.toContain(secret);

    const wrong = await removePassword(fileFrom('a-protegido.pdf', file.bytes), 'otra');
    expect(wrong).toMatchObject({ ok: false, code: 'WRONG' });
    const free = await removePassword(fileFrom('b.pdf', file.bytes), KEY);
    if (!free.ok) throw new Error(free.message);
    expect(await look(free.data.file.bytes)).toMatchObject({ ...CONTENT, permissions: null });
  });

  it.each(['AES-128', 'RC4-128', 'RC4-40'] as const)('opens files protected by older programs (%s)', async (algorithm) => {
    const d = await PDFDocument.load(await sample(true), { updateMetadata: false });
    d.encrypt({ userPassword: 'clave', ownerPassword: 'dueno', algorithm, allowWeakCryptography: true });
    const enc = (o: unknown, ref = d.context.getObjectRef(d.catalog)!) => PDFHexString.of(Buffer.from(d.context.security!.getEncryptFn(ref.objectNumber, ref.generationNumber)((o as PDFString).asBytes())).toString('hex'));
    d.catalog.set(PDFName.of('Lang'), enc(d.catalog.lookup(PDFName.of('Lang'))));
    const bytes = await d.save({ updateFieldAppearances: false });
    for (const password of ['clave', 'dueno']) {
      const free = await removePassword(fileFrom('a.pdf', bytes), password);
      if (!free.ok) throw new Error(`${password}: ${free.message}`);
      expect(await look(free.data.file.bytes), password).toMatchObject({ title: TITLE, language: 'es-MX', texts: CONTENT.texts, field: CONTENT.field });
    }
  });

  it('limits printing and copying when asked', async () => {
    const r = await addPassword(fileFrom('a.pdf', await sample(true)), { ...all, print: false, copy: false });
    if (!r.ok) throw new Error(r.message);
    const { permissions } = await look(r.data.file.bytes, KEY);
    const { PermissionFlag } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const has = (n: number) => [...(permissions as Iterable<number>)].includes(n);
    expect([PermissionFlag.PRINT, PermissionFlag.COPY, PermissionFlag.FILL_INTERACTIVE_FORMS].map(has)).toEqual([false, false, true]);
  });

  it('explains what is missing', async () => {
    const f = fileFrom('a.pdf', await sample(true));
    const code = async (r: ReturnType<typeof addPassword>) => { const x = await r; return x.ok ? 'ok' : x.code; };
    expect(await code(addPassword(undefined, all))).toBe('COUNT');
    expect(await code(addPassword(fileFrom('a.pdf', 'hola'), all))).toBe('TYPE');
    expect(await code(addPassword(f, { ...all, repeat: 'x' }))).toBe('REPEAT');
    expect(await code(addPassword(f, { ...all, password: '', repeat: '' }))).toBe('PASSWORD');
    expect(await code(removePassword(f, 'x'))).toBe('OPEN');
    const locked = await addPassword(f, { ...all, password: 'corta', repeat: 'corta' });
    if (!locked.ok) throw new Error(locked.message);
    expect(locked.warnings.join()).toContain('corta');
    expect(await code(addPassword(fileFrom('b.pdf', locked.data.file.bytes), all))).toBe('LOCKED');
    expect(await code(removePassword(fileFrom('b.pdf', locked.data.file.bytes), ''))).toBe('PASSWORD');
  });
});
