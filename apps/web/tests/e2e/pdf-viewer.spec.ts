import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { watchProblems, withCsp } from './csp';

test.use({ serviceWorkers: 'block' });

let problems: string[] = [];
test.beforeEach(async ({ page }) => {
  problems = watchProblems(page);
  await withCsp(page);
});
test.afterEach(() => expect(problems).toEqual([]));

const open = async (page: Page, slug: string) => {
  await page.goto(`/herramientas/${slug}`);
  await page.getByTestId('btn-load-sample').click();
};
/** Waits for a page that is really drawn, and says how much of the window it takes */
async function share(page: Page): Promise<number> {
  const sheet = page.locator('canvas[data-ready]').first();
  await expect(sheet).toBeVisible();
  const painted = await sheet.evaluate((c: HTMLCanvasElement) => {
    const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
    let dark = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i]! < 128 && data[i + 3]! > 0) dark++;
    return dark;
  });
  expect(painted).toBeGreaterThan(20);
  return sheet.evaluate((c) => c.getBoundingClientRect().width / document.documentElement.clientWidth);
}
const save = async (page: Page, testId: string) => {
  const [d] = await Promise.all([page.waitForEvent('download'), page.getByTestId(testId).click()]);
  return { name: d.suggestedFilename(), bytes: readFileSync(await d.path()) };
};

test.describe('Finished PDFs are shown large before downloading', () => {
  for (const [slug, id] of [['unir-pdf', 'f2-18a'], ['dividir-pdf', 'f2-18b'], ['imagen-a-pdf', 'f2-18c'], ['compresor-pdf', 'f3-06'], ['word-a-pdf', 'f2-32a'], ['base64-a-pdf', 'f2-33b']] as const) {
    test(slug, async ({ page }) => {
      await open(page, slug);
      await page.getByTestId(`${id}-run`).click();
      const viewer = page.getByTestId('pdf-viewer');
      await expect(viewer).toBeVisible();
      await expect(page.getByTestId('pdf-viewer-place')).toContainText('Página 1 de');
      if (slug === 'imagen-a-pdf') return void (await expect(page.locator('canvas[data-ready]').first()).toBeVisible());
      expect(await share(page)).toBeGreaterThan(0.6);
      await expect(page.getByTestId('btn-download-output')).toHaveCount(0);
      const { bytes } = await save(page, 'pdf-viewer-download');
      expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(0);
    });
  }

  test('fills the window, zooms, follows the pages and closes with Escape', async ({ page }) => {
    await open(page, 'unir-pdf');
    await page.getByTestId('f2-18a-run').click();
    await share(page);
    await page.getByTestId('pdf-viewer-expand').click();
    const viewer = page.getByRole('dialog', { name: 'Vista del PDF' });
    expect(await viewer.boundingBox()).toMatchObject({ x: 0, y: 0, ...page.viewportSize() });
    await expect.poll(() => share(page)).toBeGreaterThan(0.9);
    const width = () => page.locator('[data-page="0"]').evaluate((e) => e.getBoundingClientRect().width);
    const before = await width();
    await page.getByTestId('pdf-viewer-zoom-in').click();
    await expect.poll(width).toBeGreaterThan(before * 1.2);
    await page.locator('[data-pdf-scroll]').evaluate((e) => (e.scrollTop = e.scrollHeight));
    await expect(page.getByTestId('pdf-viewer-place')).toContainText('Página 3 de 3');
    await page.keyboard.press('Escape');
    await expect(viewer).toHaveCount(0);
    await expect(page.getByTestId('pdf-viewer-expand')).toBeFocused();
    await page.getByTestId('btn-clear').click();
    await expect(page.getByTestId('pdf-viewer')).toHaveCount(0);
  });

  test('chooses among the PDFs packed in a ZIP', async ({ page }) => {
    await open(page, 'dividir-pdf');
    await expect(page.getByTestId('pdf-viewer')).toBeVisible();
    await page.getByTestId('f2-18b-mode').selectOption('each');
    await page.getByTestId('f2-18b-run').click();
    await expect(page.getByTestId('pdf-viewer-file').locator('option')).toHaveCount(4);
    await page.getByTestId('pdf-viewer-file').selectOption({ label: 'manual-3.pdf' });
    await share(page);
    expect((await save(page, 'pdf-viewer-download')).name).toBe('manual-3.pdf');
    await expect(page.getByTestId('f2-18b-output')).toContainText('manual-dividido.zip');
  });

  test('the editor also fills the window and keeps what was added', async ({ page }) => {
    await open(page, 'editar-pdf');
    await share(page);
    const small = await page.locator('[data-page="0"]').evaluate((e) => e.getBoundingClientRect().width);
    await page.getByTestId('f2-28-mode-text').click();
    await page.getByTestId('f2-28-page-1').click({ position: { x: 200, y: 60 } });
    await page.keyboard.type('Nota al margen');
    await page.getByTestId('f2-28-expand').click();
    await expect(page.getByRole('dialog', { name: 'Editor de PDF' })).toBeVisible();
    await expect.poll(() => page.locator('[data-page="0"]').evaluate((e) => e.getBoundingClientRect().width)).toBeGreaterThan(small * 1.15);
    await expect(page.getByTestId('f2-28-summary')).toContainText('Agregados: 1');
    const { bytes } = await save(page, 'f2-28-save');
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    // Leaving with the window filled gives the page back
    await page.goBack();
    await page.goto('/');
    await expect(page.locator('#app')).not.toHaveAttribute('inert', '');
  });
});

test.describe('Base64', () => {
  test('a PDF becomes text and the text the same PDF', async ({ page }) => {
    const doc = await PDFDocument.create();
    doc.addPage([612, 792]).drawText('Recibo de prueba para ida y vuelta', { x: 60, y: 700, size: 22 });
    const pdf = Buffer.from(await doc.save());
    await page.goto('/herramientas/pdf-a-base64');
    await page.getByTestId('f2-33a-shape').selectOption('data');
    await page.getByTestId('f2-33a-file').setInputFiles({ name: 'recibo.pdf', mimeType: 'application/pdf', buffer: pdf });
    await page.getByTestId('f2-33a-run').click();
    const code = await page.getByTestId('f2-33a-result').inputValue();
    expect(code).toBe(`data:application/pdf;base64,${pdf.toString('base64')}`);

    await page.goto('/herramientas/base64-a-pdf');
    await page.getByTestId('f2-33b-text').fill(code);
    await page.getByTestId('f2-33b-name').fill('recibo');
    await page.getByTestId('f2-33b-run').click();
    await share(page);
    const back = await save(page, 'pdf-viewer-download');
    expect(back.name).toBe('recibo.pdf');
    expect(back.bytes.equals(pdf)).toBe(true);
  });

  test('a large PDF does not freeze the page', async ({ page }) => {
    const doc = await PDFDocument.create();
    doc.addPage().drawText('Grande', { x: 50, y: 500, size: 40 });
    await doc.attach(Uint8Array.from({ length: 15_000_000 }, (_, i) => (i * 2654435761) >>> 24), 'relleno.bin');
    const pdf = Buffer.from(await doc.save());
    await page.goto('/herramientas/pdf-a-base64');
    await page.getByTestId('f2-33a-file').setInputFiles({ name: 'grande.pdf', mimeType: 'application/pdf', buffer: pdf });
    await page.getByTestId('f2-33a-run').click();
    await expect(page.getByTestId('f2-33a-output')).toContainText('solo el principio');
    const { bytes } = await save(page, 'btn-download-output');
    expect(bytes.length).toBe(Math.ceil(pdf.length / 3) * 4);
    await page.goto('/herramientas/base64-a-pdf');
    await page.getByTestId('f2-33b-file').setInputFiles({ name: 'grande.pdf.txt', mimeType: 'text/plain', buffer: bytes });
    await page.getByTestId('f2-33b-run').click();
    await share(page);
  });

  test('says when the PDF is damaged, and still offers it', async ({ page }) => {
    await page.goto('/herramientas/base64-a-pdf');
    await page.getByTestId('f2-33b-text').fill(Buffer.from('%PDF-1.7\nesto no sigue').toString('base64'));
    await page.getByTestId('f2-33b-run').click();
    await expect(page.getByTestId('pdf-viewer-problem')).toContainText('no se pudo mostrar');
    await expect(page.getByTestId('tool-warnings-box')).toContainText('incompleto');
    await expect(page.getByTestId('pdf-viewer-download')).toBeEnabled();
  });

  test('the general tool recognizes images and PDFs, and takes dropped files', async ({ page }) => {
    await page.goto('/herramientas/base64');
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC';
    const drop = await page.evaluateHandle((b64) => {
      const d = new DataTransfer();
      d.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'punto.png'));
      return d;
    }, png);
    await page.getByTestId('f111-checkbox-data-uri').check();
    await page.locator('label', { has: page.getByTestId('f111-file') }).dispatchEvent('drop', { dataTransfer: drop });
    await expect(page.getByTestId('f111-output-textarea')).toHaveValue(`data:image/png;base64,${png}`);

    await page.getByTestId('f111-btn-swap').click();
    await expect(page.getByTestId('f111-image')).toBeVisible();
    await expect(page.getByTestId('f111-input-filename')).toHaveValue('decoded.png');
    expect((await save(page, 'f111-btn-download-binary')).bytes.toString('base64')).toBe(png);

    const doc = await PDFDocument.create();
    doc.addPage().drawText('Dentro del Base64', { x: 50, y: 500, size: 30 });
    await page.getByTestId('f111-input-textarea').fill(Buffer.from(await doc.save()).toString('base64'));
    await page.getByTestId('f111-btn-execute').click();
    await share(page);
    await expect(page.getByTestId('f111-input-filename')).toHaveValue('decoded.pdf');

    // Text still comes out as text, and the variant for links is recognized
    await page.getByTestId('f111-input-textarea').fill('wr9xdcOpPz8_Pg');
    await page.getByTestId('f111-btn-execute').click();
    await expect(page.getByTestId('f111-output-textarea')).toHaveValue(Buffer.from('wr9xdcOpPz8_Pg', 'base64url').toString('utf8'));
    await expect(page.getByTestId('f111-select-variant')).toHaveValue('url-safe');
  });
});

test.describe('On a phone', () => {
  test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  test('every page fits and can be used with the fingers', async ({ page }) => {
    for (const url of ['/', '/?cat=pdf', '/herramientas/base64', '/herramientas/editar-pdf', '/herramientas/excel-csv-a-insert-sql', '/privacidad']) {
      await page.goto(url);
      await expect(page.locator('h1').first()).toBeVisible();
      expect(await overflow(page), url).toBe(0);
    }
  });

  test('the PDF takes the width of the screen', async ({ page }) => {
    await open(page, 'base64-a-pdf');
    await page.getByTestId('f2-33b-run').tap();
    expect(await share(page)).toBeGreaterThan(0.85);
    expect(await overflow(page)).toBe(0);
    await page.getByTestId('pdf-viewer-expand').tap();
    await expect.poll(() => share(page)).toBeGreaterThan(0.93);
    const tall = await page.getByTestId('pdf-viewer').getByRole('button').evaluateAll((all) => Math.min(...all.map((b) => b.getBoundingClientRect().height)));
    expect(tall).toBeGreaterThanOrEqual(40);
  });

  test('the side menu closes by touching outside, and fields do not zoom the page', async ({ page }) => {
    await page.goto('/herramientas/base64');
    await page.getByRole('button', { name: /menú|categorías|navegación/i }).first().tap();
    await expect(page.getByTestId('sidebar-cat-pdf')).toBeVisible();
    await page.touchscreen.tap(345, 500);
    await expect(page.getByTestId('sidebar-cat-pdf')).toBeHidden();
    expect(await page.getByTestId('f111-input-textarea').evaluate((e) => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(16);
  });
});
