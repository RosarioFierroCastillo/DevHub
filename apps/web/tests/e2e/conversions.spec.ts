import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { PDFDocument, PDFHexString } from 'pdf-lib';
import { watchProblems, withCsp } from './csp';

test.use({ serviceWorkers: 'block' });

let problems: string[] = [];
test.beforeEach(async ({ page }) => {
  problems = watchProblems(page);
  await withCsp(page);
});
test.afterEach(() => expect(problems).toEqual([]));

async function result(page: Page, id: string): Promise<{ name: string; bytes: Buffer }> {
  await page.getByTestId(`${id}-run`).click();
  const button = page.getByTestId(`${id}-output`).getByRole('button', { name: /descargar/i }).first();
  const [d] = await Promise.all([page.waitForEvent('download'), button.click()]);
  return { name: d.suggestedFilename(), bytes: readFileSync(await d.path()) };
}
const part = (bytes: Buffer, name: string) => strFromU8(unzipSync(bytes)[name]!);
const open = async (page: Page, slug: string) => {
  await page.goto(`/herramientas/${slug}`);
  await page.getByTestId('btn-load-sample').click();
};

test.describe('From PDF', () => {
  test('makes a Word document with its table', async ({ page }) => {
    await open(page, 'pdf-a-word');
    const { name, bytes } = await result(page, 'f2-31a');
    expect(name).toBe('reporte.docx');
    const xml = part(bytes, 'word/document.xml');
    for (const t of ['Reporte de ventas', 'Entregas completas', '$14,025.50', '<w:tbl>']) expect(xml).toContain(t);
  });

  test('makes a workbook with numbers', async ({ page }) => {
    await open(page, 'pdf-a-excel');
    const { name, bytes } = await result(page, 'f2-31b');
    expect(name).toBe('reporte.xlsx');
    expect(part(bytes, 'xl/worksheets/sheet1.xml')).toContain('<v>14025.5</v>');
  });

  test('makes a presentation', async ({ page }) => {
    await open(page, 'pdf-a-powerpoint');
    const { name, bytes } = await result(page, 'f2-31c');
    expect(name).toBe('reporte.pptx');
    expect(part(bytes, 'ppt/slides/slide1.xml')).toContain('Reporte de ventas');
  });

  test('makes images of the chosen quality, or says there are no photos', async ({ page }) => {
    await open(page, 'pdf-a-imagenes');
    const png = await result(page, 'f2-31d');
    expect(png.name).toBe('reporte-1.png');
    expect([png.bytes.readUInt32BE(16), png.bytes.readUInt32BE(20)]).toEqual([1275, 1650]);
    await page.getByTestId('f2-31d-what').selectOption('pictures');
    await page.getByTestId('f2-31d-run').click();
    await expect(page.getByTestId('tool-error-alert')).toContainText('no tienen fotos');
  });

  test('takes the photos out of a scan and explains that it has no text', async ({ page }) => {
    await page.goto('/herramientas/pdf-a-imagenes');
    const jpeg = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 600;
      c.height = 400;
      const g = c.getContext('2d')!;
      g.fillStyle = 'rgb(30,80,220)';
      g.fillRect(0, 0, 600, 400);
      return c.toDataURL('image/jpeg').split(',')[1]!;
    });
    const doc = await PDFDocument.create();
    const image = await doc.embedJpg(jpeg);
    for (let i = 0; i < 2; i++) doc.addPage([612, 792]).drawImage(image, { x: 100, y: 300, width: 300, height: 200 });
    const scan = { name: 'escaneo.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
    await page.getByTestId('f2-31d-file').setInputFiles(scan);
    await page.getByTestId('f2-31d-what').selectOption('pictures');
    await page.getByTestId('f2-31d-format').selectOption('jpeg');
    const photos = await result(page, 'f2-31d');
    expect(photos.name).toBe('escaneo-imagenes.zip');
    expect(Object.keys(unzipSync(photos.bytes))).toEqual(['escaneo-1-01.jpg', 'escaneo-2-01.jpg']);

    await page.goto('/herramientas/pdf-a-texto');
    await page.getByTestId('f2-31e-file').setInputFiles(scan);
    await page.getByTestId('f2-31e-run').click();
    await expect(page.getByTestId('tool-error-alert')).toContainText('parece un escaneo');

    await page.goto('/herramientas/pdf-a-word');
    await page.getByTestId('f2-31a-file').setInputFiles(scan);
    const word = await result(page, 'f2-31a');
    expect(Object.keys(unzipSync(word.bytes)).filter((n) => n.startsWith('word/media/'))).not.toHaveLength(0);
    await expect(page.getByTestId('tool-warnings-box')).toContainText('no reconoce letras');
  });

  test('writes text, Markdown and a web page', async ({ page }) => {
    await open(page, 'pdf-a-texto');
    for (const [format, expected] of [['txt', 'Cemento gris\t120\t$22,740.00'], ['md', '| Cemento gris | 120 | $22,740.00 |'], ['html', '<h1>Reporte de ventas</h1>']] as const) {
      await page.getByTestId('f2-31e-format').selectOption(format);
      const { name, bytes } = await result(page, 'f2-31e');
      expect(name).toBe(`reporte.${format}`);
      expect(bytes.toString('utf8')).toContain(expected);
    }
  });

  test('explains a file that is not a PDF, a damaged one and a wrong range', async ({ page }) => {
    await page.goto('/herramientas/pdf-a-word');
    const alert = page.getByTestId('tool-error-alert');
    for (const [name, content] of [['falso.pdf', 'hola'], ['roto.pdf', '%PDF-1.7 basura']] as const) {
      await page.getByTestId('f2-31a-file').setInputFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from(content) });
      await page.getByTestId('f2-31a-run').click();
      await expect(alert).toContainText(name);
      await page.getByTestId('btn-clear').click();
    }
    // Marked as encrypted with a password nobody knows
    const locked = await PDFDocument.create();
    locked.addPage();
    const key = PDFHexString.of('5a'.repeat(32));
    locked.context.trailerInfo.Encrypt = locked.context.register(locked.context.obj({ Filter: 'Standard', V: 1, R: 2, O: key, U: key, P: -4 }));
    locked.context.trailerInfo.ID = locked.context.obj([PDFHexString.of('00'.repeat(16)), PDFHexString.of('00'.repeat(16))]);
    await page.getByTestId('f2-31a-file').setInputFiles({ name: 'clave.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await locked.save({ useObjectStreams: false })) });
    await page.getByTestId('f2-31a-run').click();
    await expect(alert).toContainText('contraseña');
    await page.getByTestId('btn-clear').click();
    await page.getByTestId('btn-load-sample').click();
    await page.getByTestId('f2-31a-pages').fill('9');
    await page.getByTestId('f2-31a-run').click();
    await expect(alert).toBeVisible();
  });
});

test('a long conversion can be cancelled and started again', async ({ page }) => {
  const doc = await PDFDocument.create();
  for (let i = 0; i < 300; i++) {
    const sheet = doc.addPage([612, 792]);
    for (let y = 0; y < 45; y++) sheet.drawText(`Hoja ${i + 1}, renglón ${y + 1} con texto de relleno para ocupar tiempo`, { x: 60, y: 730 - y * 15, size: 11 });
  }
  await page.goto('/herramientas/pdf-a-word');
  await page.getByTestId('f2-31a-file').setInputFiles({ name: 'largo.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) });
  const run = page.getByTestId('f2-31a-run');
  await run.click();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(run).toBeEnabled();
  await page.getByTestId('f2-31a-pages').fill('1-2');
  const { bytes } = await result(page, 'f2-31a');
  const xml = part(bytes, 'word/document.xml');
  expect(xml).toContain('Hoja 2, renglón 20');
  expect(xml).not.toContain('Hoja 3,');
});

test.describe('To PDF', () => {
  for (const [id, slug, file] of [['f2-32a', 'word-a-pdf', 'propuesta.pdf'], ['f2-32b', 'excel-a-pdf', 'ventas.pdf'], ['f2-32c', 'powerpoint-a-pdf', 'plan.pdf'], ['f2-32d', 'texto-a-pdf', 'minuta.pdf']] as const) {
    test(`${slug} makes a PDF that opens`, async ({ page }) => {
      await open(page, slug);
      const { name, bytes } = await result(page, id);
      expect(name).toBe(file);
      expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    });
  }

  test('writes other alphabets with the fonts of this same site', async ({ page }) => {
    await page.goto('/herramientas/texto-a-pdf');
    await page.getByTestId('f2-32d-source').fill('Привет, Ελλάδα, Łódź ≥ ½');
    const { bytes } = await result(page, 'f2-32d');
    await expect(page.getByTestId('tool-warnings-box')).toHaveCount(0);
    await page.goto('/herramientas/pdf-a-texto');
    await page.getByTestId('f2-31e-file').setInputFiles({ name: 'letras.pdf', mimeType: 'application/pdf', buffer: bytes });
    const text = await result(page, 'f2-31e');
    expect(text.bytes.toString('utf8')).toContain('Привет, Ελλάδα, Łódź ≥ ½');
  });
});
