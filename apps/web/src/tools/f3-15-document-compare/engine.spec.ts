// @vitest-environment node
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { fileFrom } from '@/core/schema/schemaTool';
import { buildSimpleXlsxBytes } from '@/core/tabular/xlsxReader';
import { compareDocuments, extractDocument } from './engine';
import { sampleDocx } from './samples';

const zip = (files: Record<string, string>) => zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
const lines = (name: string, bytes: Uint8Array | string) => {
  const r = extractDocument(fileFrom(name, bytes));
  if (!r.ok) throw new Error(r.message);
  return r.data;
};
const o = { ignoreCase: false, ignoreSpaces: true };

describe('F3-15 document compare', () => {
  it('reads Word paragraphs, tables, tabs and accepted revisions', () => {
    const extra = '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>A1</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>B1</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:p><w:r><w:t>uno</w:t><w:tab/><w:t>dos</w:t></w:r><w:del><w:r><w:delText>viejo</w:delText></w:r></w:del><w:ins><w:r><w:t> nuevo</w:t></w:r></w:ins></w:p>';
    const d = lines('a.docx', sampleDocx(['Título', 'a &amp; b'], extra));
    expect(d.lines).toEqual(['Título', 'a & b', 'A1 | B1', 'uno\tdos nuevo']);
    expect(d.notes[0]).toContain('control de cambios');
  });
  it('reads slides in presentation order, with notes', () => {
    const slide = (t: string) => `<p:sld xmlns:p="p" xmlns:a="a"><a:p><a:r><a:t>${t}</a:t></a:r></a:p></p:sld>`;
    const d = lines('a.pptx', zip({
      'ppt/presentation.xml': '<p:presentation xmlns:p="p" xmlns:r="r"><p:sldIdLst><p:sldId id="256" r:id="r2"/><p:sldId id="257" r:id="r1"/></p:sldIdLst></p:presentation>',
      'ppt/_rels/presentation.xml.rels': '<Relationships><Relationship Id="r1" Target="slides/slide1.xml"/><Relationship Id="r2" Target="slides/slide2.xml"/></Relationships>',
      'ppt/slides/slide1.xml': slide('segunda'), 'ppt/slides/slide2.xml': slide('primera'),
      'ppt/slides/_rels/slide2.xml.rels': '<Relationships><Relationship Id="x" Target="../notesSlides/notesSlide1.xml"/></Relationships>',
      'ppt/notesSlides/notesSlide1.xml': slide('saludar'), 'ppt/media/image1.png': 'x',
    }));
    expect(d.lines).toEqual(['[Diapositiva 1]', 'primera', '[Notas]', 'saludar', '[Diapositiva 2]', 'segunda']);
    expect(d.notes[0]).toContain('imágenes');
  });
  it('reads Excel cells and OpenDocument text', () => {
    expect(lines('a.xlsx', buildSimpleXlsxBytes([{ name: 'Hoja', rows: [['a', ''], ['', '2']] }])).lines).toEqual(['Hoja!A1: a', 'Hoja!B2: 2']);
    expect(lines('a.odt', zip({ 'content.xml': '<office:document-content xmlns:office="o" xmlns:text="t"><office:body><office:text><text:h>Uno</text:h><text:p>a<text:s text:c="2"/>b</text:p></office:text></office:body></office:document-content>' })).lines).toEqual(['Uno', 'a  b']);
  });
  it('reports changes and keeps the original text when ignoring case', () => {
    const [a, b] = [fileFrom('a.docx', sampleDocx(['uno', 'DOS', 'tres'])), fileFrom('b.docx', sampleDocx(['uno', 'Dos', 'cuatro', 'cinco']))];
    expect(compareDocuments(a, b, o)).toMatchObject({ data: { added: 3, removed: 2, changes: [{ before: 'DOS\ntres', after: 'Dos\ncuatro\ncinco' }] } });
    expect(compareDocuments(a, b, { ...o, ignoreCase: true })).toMatchObject({ data: { report: '  uno\n  Dos\n- tres\n+ cuatro\n+ cinco' } });
    expect(compareDocuments(a, a, o)).toMatchObject({ data: { changes: [] } });
  });
  it('rejects unsupported, damaged and disguised files clearly', () => {
    for (const [name, bytes] of [['a.pdf', '%PDF-1.7 x'], ['a.doc', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0])], ['a.exe', 'MZ'], ['a.txt', new Uint8Array([0xff, 0xfe, 0x00])], ['a.docx', zip({ 'otro.txt': 'x' })], ['b.docx', zip({ 'word/document.xml': '<a>' })], ['c.docx', new Uint8Array([0x50, 0x4b, 3, 4, 0, 0])], ['v.txt', '']] as const) {
      const r = extractDocument(fileFrom(name, bytes));
      expect(r.ok, name).toBe(false);
      expect(!r.ok && r.message).toContain(name);
    }
    expect(compareDocuments(undefined, undefined, o).ok).toBe(false);
  });
  it('rejects a document that expands too much', () => {
    const r = extractDocument(fileFrom('bomba.docx', zipSync({ 'word/document.xml': new Uint8Array(61 * 1024 * 1024) })));
    expect(!r.ok && r.message).toContain('demasiado grande');
  });
  it('stops instead of hanging on very different documents', () => {
    const big = (s: string) => fileFrom(`${s}.txt`, Array.from({ length: 60_000 }, (_, i) => `${s}${i}`).join('\n'));
    const start = performance.now();
    expect(compareDocuments(big('a'), big('b'), o, undefined, 300)).toMatchObject({ code: 'TIMEOUT' });
    expect(performance.now() - start).toBeLessThan(5000);
  });
});
