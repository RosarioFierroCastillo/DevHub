import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { watchProblems, withCsp } from './csp';

const shipped = JSON.parse(readFileSync(new URL('../../public/config/brand.json', import.meta.url), 'utf8')) as { brand: object };
const brandWith = (page: Page, change: object) =>
  page.route('**/config/brand.json', (route) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ...shipped, ...change }) }));

test('shows test ads apart from the buttons, without leaving the site', async ({ page }) => {
  await withCsp(page);
  const problems = watchProblems(page);
  await page.goto('/');
  await expect(page.getByTestId('ad-home')).toHaveCount(2);
  await expect(page.getByTestId('ad-home').first()).toContainText('Anuncio');
  await page.getByTestId('catalog-search-input').fill('pdf');
  await expect(page.getByTestId('ad-home')).toHaveCount(0);

  await page.goto('/herramientas/numerar-pdf');
  await page.getByTestId('btn-load-sample').click();
  await page.getByTestId('f2-37b-run').click();
  const download = page.getByRole('button', { name: 'Descargar PDF' });
  await expect(download).toBeVisible();
  const ad = page.getByTestId('ad-guide');
  await expect(ad).toBeVisible();
  await expect(page.getByTestId('ad-sidebar')).toBeVisible();
  const [button, box] = [(await download.boundingBox())!, (await ad.boundingBox())!];
  expect(box.y - (button.y + button.height)).toBeGreaterThan(300);
  const [run, side] = [(await page.getByTestId('f2-37b-run').boundingBox())!, (await page.getByTestId('ad-sidebar').locator('.ad__box').boundingBox())!];
  expect(run.x - (side.x + side.width)).toBeGreaterThan(80);
  expect(problems).toEqual([]);
});

test('tools with private data have a guide but no ads', async ({ page }) => {
  for (const slug of ['contrasena-pdf', 'firmar-pdf', 'facturas-xml-a-excel']) {
    await page.goto(`/herramientas/${slug}`);
    await expect(page.getByTestId('tool-guide')).toBeVisible();
    await expect(page.locator('.ad')).toHaveCount(0);
  }
});

test('information pages open from the footer, with their own title', async ({ page }) => {
  await withCsp(page);
  const problems = watchProblems(page);
  await page.goto('/');
  for (const [name, title] of [['Nosotros', 'Nosotros'], ['Preguntas frecuentes', 'Preguntas frecuentes'], ['Contacto', 'Contacto'], ['Privacidad', 'Aviso de privacidad'], ['Términos', 'Términos de uso']] as const) {
    await page.getByRole('contentinfo').getByRole('link', { name }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(page).toHaveTitle(`${title} · Toolix`);
  }
  await page.goto('/privacidad');
  await expect(page.getByTestId('ads-preview-note')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Configurar los anuncios de Google' })).toHaveAttribute('href', 'https://adssettings.google.com/');
  await page.goto('/no-existe');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  expect(problems).toEqual([]);
});

test('each tool arrives with its texts already written', async ({ request }) => {
  const html = await (await request.get('/herramientas/unir-pdf')).text();
  expect(html).toContain('<title>Unir PDF · Toolix</title>');
  expect(html).toContain('<h1>Unir PDF</h1>');
  expect(await (await request.get('/robots.txt')).text()).toContain('User-agent: *');
});

test('real ads load only where allowed, and leave no gap when blocked', async ({ page }) => {
  // Google is replaced by a stand-in: no request leaves the computer
  let asked = 0;
  await page.route('https://pagead2.googlesyndication.com/**', (route) => {
    asked += 1;
    return route.fulfill({ contentType: 'text/javascript', body: 'window.adsLoaded = true;' });
  });
  await brandWith(page, { ads: { mode: 'live', client: 'ca-pub-1234567890123456', slots: { home: '1234567890', guide: '2234567890', sidebar: '3234567890' } } });
  await page.goto('/herramientas/firmar-pdf');
  await expect(page.getByTestId('tool-guide')).toBeVisible();
  expect(asked).toBe(0);

  await page.goto('/herramientas/unir-pdf');
  await expect(page.locator('ins.adsbygoogle')).toHaveCount(2);
  await expect(page.locator('ins[data-ad-slot="2234567890"]')).toHaveAttribute('data-ad-client', 'ca-pub-1234567890123456');
  await expect.poll(() => page.evaluate(() => window.adsbygoogle?.length)).toBe(2);
  expect(await page.evaluate(() => window.adsbygoogle?.requestNonPersonalizedAds)).toBe(1);
  expect(asked).toBe(1);

  // Going to a private tool starts a clean page, without Google's code
  await page.getByTestId('btn-open-command-palette').click();
  await page.keyboard.type('Firmar PDF');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Firmar PDF');
  await expect.poll(() => page.evaluate(() => 'adsLoaded' in window)).toBe(false);

  await page.unroute('https://pagead2.googlesyndication.com/**');
  await page.route('https://pagead2.googlesyndication.com/**', (route) => route.abort());
  await page.goto('/herramientas/unir-pdf');
  await expect(page.getByTestId('tool-guide')).toBeVisible();
  await expect(page.locator('.ad')).toHaveCount(0);
});
