import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { samplePng } from '../../src/core/files/binary';
import { phase2Tools } from '../../src/tools/phase2';
import { phase3Tools } from '../../src/tools/phase3';

// The same policy that production sends, so a library that breaks it is caught here
const csp = /Content-Security-Policy "([^"]+)"/.exec(readFileSync(new URL('../../../../infra/Caddyfile', import.meta.url), 'utf8'))![1]!;

async function withCsp(page: Page): Promise<void> {
  await page.route((url) => !/\.\w+$/.test(url.pathname), async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': csp } });
  });
}

test.describe('Phase 2 and 3 tools under the production policy', () => {
  test.use({ serviceWorkers: 'block' });
  const GROUPS = 6;
  for (let g = 0; g < GROUPS; g++) {
    test(`every tool completes its sample in both languages (${g + 1}/${GROUPS})`, async ({ page }) => {
      test.setTimeout(90_000);
      await withCsp(page);
      const problems: string[] = [];
      page.on('pageerror', (e) => problems.push(e.message));
      page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
      page.on('request', (r) => /^(blob|data):/.test(r.url()) || r.url().startsWith('http://127.0.0.1:4173/') || problems.push(`external: ${r.url()}`));
      for (const { manifest, definition } of [...phase2Tools, ...phase3Tools].filter((t) => t.manifest.execution === 'local').filter((_, i) => i % GROUPS === g)) {
        await test.step(manifest.id, async () => {
          await page.goto(`/herramientas/${manifest.slug}`);
          const output = page.getByTestId(`${manifest.id.toLowerCase()}-output`);
          await page.getByTestId('btn-load-sample').click();
          await expect(output).toBeVisible({ timeout: 15_000 });
          await expect(page.getByTestId('tool-error-alert')).toHaveCount(0);
          await page.getByTestId('locale-selector').selectOption('en');
          await expect(page.getByRole('heading', { level: 1 })).toHaveText(definition.title[1]);
          if (definition.mode === 'manual') await page.getByTestId(`${manifest.id.toLowerCase()}-run`).click();
          await expect(output).toBeVisible({ timeout: 15_000 });
          await expect(page.getByTestId('tool-error-alert')).toHaveCount(0);
          await page.getByTestId('locale-selector').selectOption('es-MX');
          expect(problems, manifest.id).toEqual([]);
        });
      }
    });
  }

  test('converts, resizes and flattens an uploaded image', async ({ page }) => {
    await withCsp(page);
    await page.goto('/herramientas/conversor-imagenes');
    await page.getByTestId('f2-19-files').setInputFiles({ name: 'grande.png', mimeType: 'image/png', buffer: Buffer.from(samplePng(400, 200)) });
    await page.getByTestId('f2-19-maxw').fill('100');
    for (const [format, magic] of [['jpeg', [0xff, 0xd8]], ['webp', [0x52, 0x49]], ['png', [0x89, 0x50]]] as const) {
      await page.getByTestId('f2-19-format').selectOption(format);
      await page.getByTestId('f2-19-run').click();
      const output = page.getByTestId('f2-19-output');
      await expect(output).toContainText('100 × 50');
      const [download] = await Promise.all([page.waitForEvent('download'), output.getByRole('button', { name: 'Descargar' }).click()]);
      const bytes = readFileSync(await download.path());
      expect([bytes[0], bytes[1]]).toEqual(magic);
    }
    await page.getByTestId('f2-19-files').setInputFiles({ name: 'falsa.png', mimeType: 'image/png', buffer: Buffer.from('no soy una imagen') });
    await page.getByTestId('f2-19-run').click();
    await expect(page.getByTestId('tool-error-alert')).toContainText('falsa.png');
  });

  test('cancels a long operation and stays usable', async ({ page }, testInfo) => {
    await page.goto('/herramientas/hash-archivos');
    const files = Array.from({ length: 4 }, (_, i) => {
      const path = testInfo.outputPath(`${i}.bin`);
      writeFileSync(path, Buffer.alloc(24 * 1024 * 1024, i));
      return path;
    });
    await page.getByTestId('f2-21-files').setInputFiles(files);
    await expect(page.locator('ol li')).toHaveCount(4);
    await page.getByTestId('f2-21-algorithm').selectOption('SHA-512');
    // Cancels as soon as the button exists, so the result does not depend on machine speed
    await page.evaluate(() => {
      const run = document.querySelector<HTMLButtonElement>('[data-testid=f2-21-run]')!;
      return new Promise<void>((resolve) => {
        const observer = new MutationObserver(() => {
          const cancel = run.nextElementSibling as HTMLButtonElement | null;
          if (!cancel) return;
          observer.disconnect();
          cancel.click();
          resolve();
        });
        observer.observe(run.parentElement!, { childList: true });
        run.click();
      });
    });
    await page.waitForTimeout(1500);
    await expect(page.getByTestId('f2-21-output')).toHaveCount(0);
    await expect(page.getByTestId('f2-21-run')).toBeEnabled();
    await page.getByTestId('f2-21-run').click();
    await expect(page.getByTestId('f2-21-output').locator('tbody tr')).toHaveCount(4);
  });
});

test.describe('F2-27 offline app', () => {
  const ready = (page: Page) => expect(page.getByTestId('f227-status')).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });

  test('works offline after the first visit, including tools never opened', async ({ page, context }) => {
    await page.goto('/herramientas/app-sin-conexion');
    await ready(page);
    await context.setOffline(true);
    await page.goto('/');
    await expect(page.getByTestId('tool-card-F1-01')).toBeVisible();
    await expect(page.getByTestId('brand-name')).toHaveText('Utilerías TI');
    for (const [slug, id] of [['minificador', 'f2-14b'], ['unir-pdf', 'f2-18a']] as const) {
      await page.goto(`/herramientas/${slug}`);
      await page.getByTestId('btn-load-sample').click();
      await expect(page.getByTestId(`${id}-output`)).toBeVisible({ timeout: 15_000 });
    }
  });

  test('caches only application files, never input or API responses', async ({ page }) => {
    await page.goto('/herramientas/app-sin-conexion');
    await ready(page);
    await page.goto('/herramientas/escapar-texto?dato=SECRETO_123').catch(() => undefined);
    await page.evaluate(() => fetch('/api/v1/privado').catch(() => undefined));
    const urls = await page.evaluate(async () => {
      const out: string[] = [];
      for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) out.push(new URL(r.url).pathname + new URL(r.url).search);
      return out;
    });
    expect(urls.length).toBeGreaterThan(50);
    expect(urls.filter((u) => u !== '/' && !/^\/(assets|branding|config)\//.test(u))).toEqual([]);
  });

  test('serves an installable manifest built from the live brand', async ({ page, context }) => {
    await page.goto('/herramientas/app-sin-conexion');
    await ready(page);
    await expect(page.locator('link[rel=manifest]')).toHaveCount(1);
    await context.route('**/config/brand.json', (route) => route.fulfill({ json: { brand: { name: 'Marca Nueva', shortName: 'MN', faviconUrl: '/branding/favicon.svg' } } }));
    const m = await page.evaluate(() => fetch('/manifest.webmanifest').then((r) => r.json()));
    expect(m).toMatchObject({ name: 'Marca Nueva', short_name: 'MN', display: 'standalone', icons: [{ src: '/branding/favicon.svg' }] });
  });

  test('offers a new version, applies it on request and clears the copy', async ({ page }) => {
    // Browsers fetch service worker updates outside page.route, so a real server swaps the file
    const dist = fileURLToPath(new URL('../../dist', import.meta.url));
    const types: Record<string, string> = { '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.ttf': 'font/ttf' };
    let edit = (code: string) => code;
    const server = createServer((req, res) => {
      const path = new URL(req.url!, 'http://x').pathname;
      const file = dist + path;
      const found = !path.includes('..') && existsSync(file) && statSync(file).isFile();
      const body = readFileSync(found ? file : `${dist}/index.html`);
      res.setHeader('content-type', found ? (types[extname(file)] ?? 'application/octet-stream') : 'text/html');
      res.end(path === '/sw.js' ? edit(body.toString()) : body);
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    await page.goto(`http://127.0.0.1:${(server.address() as AddressInfo).port}/herramientas/app-sin-conexion`);
    await ready(page);
    const versions = () => page.evaluate(() => caches.keys());
    const [first] = await versions();
    edit = (code) => code.replaceAll(first!.replace('offline-assets-', ''), 'version-nueva');
    await page.getByTestId('f227-check').click();
    await expect(page.getByTestId('update-banner')).toBeVisible({ timeout: 30_000 });
    expect(await versions()).toContain(first);
    await Promise.all([page.waitForEvent('load'), page.getByTestId('f227-update').click()]);
    await ready(page);
    await expect(page.getByTestId('update-banner')).toHaveCount(0);
    await expect(page.getByTestId('f227-copies')).toContainText('version-nueva');
    page.on('dialog', (d) => d.accept());
    await page.getByTestId('f227-clear').click();
    await expect(page.getByTestId('f227-status')).toHaveAttribute('data-status', 'cleared');
    expect(await versions()).toEqual([]);
    server.closeAllConnections();
    server.close();
  });
});
