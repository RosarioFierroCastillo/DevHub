import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { imageSize, sniffType } from '../../src/core/files/binary';

const csp = /Content-Security-Policy "([^"]+)"/.exec(readFileSync(new URL('../../../../infra/Caddyfile', import.meta.url), 'utf8'))![1]!;
test.use({ serviceWorkers: 'block' });

let problems: string[] = [];
async function open(page: Page, slug: string): Promise<void> {
  problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('request', (r) => /^(blob|data):/.test(r.url()) || r.url().startsWith('http://127.0.0.1:4173/') || problems.push(`external: ${r.url()}`));
  await page.route((url) => !/\.\w+$/.test(url.pathname), async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': csp } });
  });
  await page.goto(`/herramientas/${slug}`);
}
test.afterEach(() => expect(problems).toEqual([]));

async function download(page: Page, click: () => Promise<void>): Promise<{ name: string; bytes: Buffer }> {
  const [d] = await Promise.all([page.waitForEvent('download'), click()]);
  return { name: d.suggestedFilename(), bytes: readFileSync(await d.path()) };
}

test('F3-06 shrinks the photos inside a PDF and keeps its pages', async ({ page }) => {
  await open(page, 'compresor-pdf');
  const jpeg = await page.evaluate(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1600, height: 1200 });
    const ctx = canvas.getContext('2d')!;
    const image = ctx.createImageData(1600, 1200);
    for (let i = 0; i < image.data.length; i += 4) image.data.set([(i / 64) % 255, (i * 7) % 255, (i / 6400) % 255, 255], i);
    ctx.putImageData(image, 0, 0);
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.98));
    return [...new Uint8Array(await blob.arrayBuffer())];
  });
  const doc = await PDFDocument.create();
  const image = await doc.embedJpg(Uint8Array.from(jpeg));
  doc.addPage([400, 300]).drawImage(image, { x: 0, y: 0, width: 400, height: 300 });
  doc.addPage([400, 300]);
  const original = Buffer.from(await doc.save());
  await page.getByTestId('f3-06-file').setInputFiles({ name: 'fotos.pdf', mimeType: 'application/pdf', buffer: original });
  await page.getByTestId('f3-06-profile').selectOption('low');
  await page.getByTestId('f3-06-run').click();
  const output = page.getByTestId('f3-06-output');
  await expect(output).toBeVisible({ timeout: 20_000 });
  const file = await download(page, () => output.getByRole('button', { name: 'Descargar' }).click());
  expect(file.bytes.length).toBeLessThan(original.length / 2);
  const result = await PDFDocument.load(file.bytes);
  expect(result.getPageCount()).toBe(2);
  expect(result.getPage(0).getSize()).toEqual({ width: 400, height: 300 });
});

test('F3-08 encrypts and recovers a file, and rejects a wrong password', async ({ page }) => {
  await open(page, 'cifrador-archivos');
  const content = Buffer.from('contenido de prueba ñ');
  await page.getByTestId('f3-08-password').fill('una frase larga de prueba 1');
  await page.getByTestId('f3-08-confirm').fill('una frase larga de prueba 1');
  await page.getByTestId('f3-08-file').setInputFiles({ name: 'nota.txt', mimeType: 'text/plain', buffer: content });
  await page.getByTestId('f3-08-run').click();
  const output = page.getByTestId('f3-08-output');
  await expect(output).toBeVisible({ timeout: 20_000 });
  const sealed = await download(page, () => output.getByRole('button', { name: 'Descargar' }).click());
  expect(sealed.bytes.includes(content)).toBe(false);
  await page.getByTestId('f3-08-mode').selectOption('decrypt');
  await page.getByTestId('f3-08-file').setInputFiles({ name: sealed.name, mimeType: 'application/octet-stream', buffer: sealed.bytes });
  await page.getByTestId('f3-08-run').click();
  await expect(output).toBeVisible({ timeout: 20_000 });
  const back = await download(page, () => output.getByRole('button', { name: 'Descargar' }).click());
  expect(back.bytes.equals(content)).toBe(true);
  await page.getByTestId('f3-08-password').fill('otra frase distinta');
  await page.getByTestId('f3-08-run').click();
  await expect(page.getByTestId('tool-error-alert')).toBeVisible({ timeout: 20_000 });
});

test('F3-11 runs, reorders, saves and reopens a workflow', async ({ page }) => {
  await open(page, 'flujos');
  await page.getByTestId('btn-load-sample').click();
  await page.getByTestId('f311-run').click();
  await expect(page.getByTestId('f311-output')).toContainText("'ana@example.test'");
  const recipe = await download(page, () => page.getByTestId('f311-export').click());
  expect(recipe.bytes.toString()).not.toContain('example.test');
  // SQL cannot feed the previous step, so the conflict appears before running
  await page.getByRole('button', { name: 'Subir paso 4' }).click();
  await page.getByRole('button', { name: 'Quitar paso 4' }).click();
  await page.getByTestId('f311-new').selectOption('json-format');
  await page.getByTestId('f311-add').click();
  await expect(page.getByTestId('tool-error-alert')).toContainText('Paso 4');
  await expect(page.getByTestId('f311-run')).toBeDisabled();
  await page.getByTestId('f311-import').setInputFiles({ name: 'receta.json', mimeType: 'application/json', buffer: recipe.bytes });
  await expect(page.getByTestId('f311-steps').locator('> li')).toHaveCount(4);
  await page.getByTestId('f311-run').click();
  await expect(page.getByTestId('f311-output')).toContainText("'luis@example.test'");
  await page.getByTestId('f311-import').setInputFiles({ name: 'mala.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(page.getByTestId('tool-error-alert')).toContainText('receta válida');
});

test('F3-12 links to a tool that fits the text', async ({ page }) => {
  await open(page, 'detector-formato');
  await page.getByTestId('f3-12-text').fill('{"a": 1}');
  await page.getByTestId('f3-12-output').getByRole('link', { name: /Formateador y Validador JSON/i }).first().click();
  await expect(page).toHaveURL(/json-formatter/);
});

test('F3-17 exports a PNG and previews Markdown without active content', async ({ page }) => {
  await open(page, 'generador-diagramas');
  await page.getByTestId('btn-load-sample').click();
  const output = page.getByTestId('f3-17b-output');
  await expect(output).toContainText('diagrama.png');
  const png = await download(page, () => output.locator('li', { hasText: 'diagrama.png' }).getByRole('button').click());
  expect(sniffType(png.bytes)).toBe('png');
  expect(imageSize(png.bytes)!.width).toBeGreaterThan(200);
  await page.goto('/herramientas/editor-markdown');
  await page.getByTestId('f3-17a-text').fill('# Hola\n\n<img src="https://externo.test/a.png" onerror="alert(1)"><script>alert(1)</script>');
  await expect(page.frameLocator('iframe').getByRole('heading', { name: 'Hola' })).toBeVisible();
  await expect(page.frameLocator('iframe').locator('script, img')).toHaveCount(0);
});
