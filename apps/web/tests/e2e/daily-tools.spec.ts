import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { watchProblems, withCsp } from './csp';

test.use({ serviceWorkers: 'block' });

let problems: string[] = [];
test.beforeEach(async ({ page }) => {
  problems = watchProblems(page);
  await withCsp(page);
});
test.afterEach(() => expect(problems).toEqual([]));

const saved = async (page: Page, click: () => Promise<void>) => {
  const [d] = await Promise.all([page.waitForEvent('download'), click()]);
  return { name: d.suggestedFilename(), bytes: readFileSync(await d.path()) };
};

test('F2-36 makes a Wi-Fi code that the reader understands, also pasted', async ({ page }) => {
  await page.goto('/herramientas/crear-qr');
  await expect(page.getByTestId('f2-36a-output')).toHaveCount(0);
  await page.getByTestId('f2-36a-kind').selectOption('wifi');
  await page.getByTestId('f2-36a-network').fill('Café Ñ; 1');
  await page.getByTestId('f2-36a-key').fill('clave:123');
  await expect(page.getByTestId('f2-36a-output').getByRole('img')).toBeVisible();
  const { name, bytes } = await saved(page, () => page.getByRole('button', { name: 'Descargar' }).first().click());
  expect(name).toBe('codigo-qr.png');

  await page.goto('/herramientas/leer-qr');
  await page.getByTestId('f2-36b-files').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: bytes });
  await page.getByTestId('f2-36b-run').click();
  await expect(page.getByTestId('f2-36b-output')).toContainText('Red: Café Ñ; 1 · Contraseña: clave:123');
  await page.getByTestId('btn-clear').click();
  await expect(page.getByTestId('f2-36b-output')).toHaveCount(0);
  await page.evaluate((b64) => {
    const data = new DataTransfer();
    data.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], 'image.png', { type: 'image/png' }));
    window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, cancelable: true }));
  }, bytes.toString('base64'));
  await expect(page.getByTestId('f2-36b-output')).toContainText('Café Ñ');
  // A picture without a code says so
  await page.getByTestId('btn-clear').click();
  await page.getByTestId('f2-36b-files').setInputFiles({ name: 'nada.png', mimeType: 'image/png', buffer: await page.screenshot() });
  await page.getByTestId('f2-36b-run').click();
  await expect(page.getByTestId('tool-error-alert')).toContainText('No se encontró');
});

test('F2-37 marks, numbers, protects and unlocks a PDF, showing each one', async ({ page }) => {
  await page.goto('/herramientas/marca-de-agua-pdf');
  await page.getByTestId('btn-load-sample').click();
  await expect(page.locator('canvas[data-ready]').first()).toBeVisible();
  const marked = await saved(page, () => page.getByTestId('pdf-viewer-download').click());
  expect(marked.name).toBe('informe-con-marca.pdf');

  await page.goto('/herramientas/numerar-pdf');
  await page.getByTestId('f2-37b-file').setInputFiles({ name: marked.name, mimeType: 'application/pdf', buffer: marked.bytes });
  await page.getByTestId('f2-37b-run').click();
  await expect(page.locator('canvas[data-ready]').first()).toBeVisible();

  await page.goto('/herramientas/contrasena-pdf');
  await page.getByTestId('f2-37c-file').setInputFiles({ name: 'a.pdf', mimeType: 'application/pdf', buffer: marked.bytes });
  await page.getByTestId('f2-37c-password').fill('una clave ñ larga');
  await page.getByTestId('f2-37c-repeat').fill('otra');
  await page.getByTestId('f2-37c-run').click();
  await expect(page.getByTestId('tool-error-alert')).toContainText('no son iguales');
  await page.getByTestId('f2-37c-repeat').fill('una clave ñ larga');
  await page.getByTestId('f2-37c-run').click();
  await expect(page.locator('canvas[data-ready]').first()).toBeVisible();
  const locked = await saved(page, () => page.getByTestId('pdf-viewer-download').click());
  expect(locked.name).toBe('a-protegido.pdf');

  // The other tools do not open it, and the password removes the protection
  await page.goto('/herramientas/numerar-pdf');
  await page.getByTestId('f2-37b-file').setInputFiles({ name: locked.name, mimeType: 'application/pdf', buffer: locked.bytes });
  await page.getByTestId('f2-37b-run').click();
  await expect(page.getByTestId('tool-error-alert')).toContainText('protegido');
  await page.goto('/herramientas/contrasena-pdf');
  await page.getByTestId('f2-37c-mode').selectOption('remove');
  await page.getByTestId('f2-37c-file').setInputFiles({ name: locked.name, mimeType: 'application/pdf', buffer: locked.bytes });
  await page.getByTestId('f2-37c-password').fill('no es');
  await page.getByTestId('f2-37c-run').click();
  await expect(page.getByTestId('tool-error-alert')).toContainText('no es la contraseña');
  await page.getByTestId('f2-37c-password').fill('una clave ñ larga');
  await page.getByTestId('f2-37c-run').click();
  await expect(page.locator('canvas[data-ready]').first()).toBeVisible();
});

test('F2-38 turns invoices into an Excel workbook', async ({ page }) => {
  await page.goto('/herramientas/facturas-xml-a-excel');
  await page.getByTestId('btn-load-sample').click();
  const out = page.getByTestId('f2-38-output');
  await expect(out).toContainText('$8,582.84');
  await expect(out.getByRole('row')).toHaveCount(4);
  const { name, bytes } = await saved(page, () => out.getByRole('button', { name: 'Descargar' }).first().click());
  expect(name).toBe('facturas.xlsx');
  expect(bytes.subarray(0, 2).toString()).toBe('PK');
});

test('F2-39 works out VAT, discounts and amounts in words while typing', async ({ page }) => {
  await page.goto('/herramientas/calculadora-iva');
  await page.getByTestId('f2-39a-amount').fill('1,160');
  await page.getByTestId('f2-39a-side').selectOption('total');
  await expect(page.getByTestId('f2-39a-output')).toContainText('$1,000.00');
  await expect(page.getByTestId('f2-39a-output')).toContainText('Mil ciento sesenta pesos 00/100 M.N.');
  await page.goto('/herramientas/porcentajes-descuentos');
  await page.getByTestId('f2-39b-amount').fill('850');
  await expect(page.getByTestId('f2-39b-output')).toHaveCount(0);
  await page.getByTestId('f2-39b-percent').fill('30');
  await expect(page.getByTestId('f2-39b-output')).toContainText('595');
  await page.goto('/herramientas/cantidad-en-letra');
  await page.getByTestId('f2-39c-amounts').fill('21,001.50');
  await expect(page.getByTestId('f2-39c-output').getByRole('textbox')).toHaveValue('Veintiún mil un pesos 50/100 M.N.');
});
