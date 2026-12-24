// @vitest-environment node
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { encodePng } from '@/core/files/binary';
import { fileFrom } from '@/core/schema/schemaTool';
import { samplePdf } from '@/tools/f2-18-pdf-tools/engine';
import { compareFiles, planRenames, readMetadata, renameFiles } from './engine';

const o = { template: '{nombre}', find: '', replace: '', start: 1, letterCase: 'keep' } as const;
const plan = (names: string[], extra: object) => {
  const r = planRenames(names, { ...o, ...extra });
  if (!r.ok) throw new Error(r.message);
  return r.data;
};

describe('F2-20 file utilities', () => {
  it('renames with counters, replacement and case, keeping extensions', () => {
    expect(plan(['A b.TXT', '.env'], { template: '{n:2}-{nombre}', find: ' ', replace: '_', letterCase: 'lower', start: 9 }).map((r) => r.after)).toEqual(['09-a_b.TXT', '10-.env']);
  });
  it('detects collisions ignoring case, reserved names and invalid characters', () => {
    expect(plan(['a.txt', 'A.txt'], {}).every((r) => r.problem)).toBe(true);
    expect(plan(['x.txt'], { template: 'con' })[0]?.problem).toBeTruthy();
    expect(plan(['x.txt'], { template: '../{nombre}' })[0]?.problem).toBeTruthy();
    expect(planRenames(['a'], { ...o, template: '{fecha}' }).ok).toBe(false);
  });
  it('creates a ZIP with intact copies only when there are no conflicts', () => {
    const r = renameFiles([fileFrom('a.txt', 'uno'), fileFrom('b.txt', 'dos')], { ...o, template: '{n}' });
    expect(r.ok && r.data.zip && Object.entries(unzipSync(r.data.zip.bytes)).map(([k, v]) => [k, strFromU8(v)])).toEqual([['1.txt', 'uno'], ['2.txt', 'dos']]);
    const bad = renameFiles([fileFrom('a.txt', '1'), fileFrom('b.txt', '2')], { ...o, template: 'x' });
    expect(bad.ok && bad.data.zip).toBeNull();
  });
  it('compares bytes and lengths', async () => {
    expect(await compareFiles(fileFrom('a', 'abc'), fileFrom('b', 'abc'))).toMatchObject({ data: { equal: true, differentBytes: 0 } });
    expect(await compareFiles(fileFrom('a', 'abc'), fileFrom('b', 'aXcde'))).toMatchObject({ data: { equal: false, differentBytes: 3, firstDifferences: [{ offset: 1, a: '62', b: '58' }, { offset: 3, a: '—' }, { offset: 4 }] } });
  });
  it('reads PNG, PDF, Office and EXIF metadata and tolerates damage', async () => {
    const read = async (name: string, b: Uint8Array) => Object.fromEntries(await readMetadata(fileFrom(name, b)));
    expect(await read('a.png', encodePng(2, 3, () => [0, 0, 0, 0], ['Author', 'Ana']))).toMatchObject({ Dimensiones: '2 × 3', 'PNG Author': 'Ana' });
    expect(await read('a.pdf', await samplePdf('Demo', 2))).toMatchObject({ Páginas: '2', Título: 'Demo' });
    expect(await read('a.docx', zipSync({ 'docProps/core.xml': strToU8('<c xmlns:dc="x"><dc:creator>Eva</dc:creator></c>') }))).toMatchObject({ 'Office creator': 'Eva' });
    const tiff = [0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 2, 0x01, 0x10, 0, 2, 0, 0, 0, 3, 0x58, 0x31, 0, 0, 0x88, 0x25, 0, 4, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0];
    const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0, tiff.length + 8, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff, 0xff, 0xda, 0, 0]);
    expect(await read('a.jpg', jpg)).toMatchObject({ 'EXIF Model': 'X1', 'Ubicación GPS': 'Contiene coordenadas' });
    await expect(read('b.jpg', jpg.subarray(0, 30))).resolves.toBeTruthy();
  });
});
