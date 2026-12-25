import { expect, test, type Page } from '@playwright/test';

const observedAtUtc = '2026-01-15T12:00:00Z';
const TOOLS = [
  ['ip-publica', 'f3-01', { observedAtUtc, address: '93.184.215.14', version: 'IPv4' }, '93.184.215.14'],
  ['consulta-dns', 'f3-02', { observedAtUtc, host: 'example.com', type: 'A', truncated: false, records: [{ name: 'example.com', type: 'A', ttlSeconds: 60, value: '93.184.215.14', priority: null }] }, '93.184.215.14'],
  ['verificador-sitios', 'f3-03', { observedAtUtc, hops: [{ url: 'https://example.com/', status: 200, latencyMs: 42, address: '93.184.215.14' }], failure: null, failedUrl: null }, '42 ms'],
  ['verificador-tls', 'f3-04', { observedAtUtc, host: 'example.com', address: '93.184.215.14', valid: true, issues: [], protocol: 'TLS 1.3', subject: 'CN=example.com', issuer: 'CN=Emisor', notBeforeUtc: '2020-01-01T00:00:00Z', notAfterUtc: '2099-01-01T00:00:00Z', names: ['example.com'], namesOmitted: 0, key: 'ECDSA 256', signatureAlgorithm: 'sha256ECDSA', sha256: 'AB' }, 'TLS 1.3'],
] as const;

async function enable(page: Page): Promise<void> {
  await page.route('**/config/brand.json', async (route) => {
    const response = await route.fetch();
    const config = await response.json();
    config.features.networkTools = true;
    await route.fulfill({ response, json: config });
  });
}

test.describe('Network tools', () => {
  test.use({ serviceWorkers: 'block' });

  test('are hidden and unreachable by default', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('tool-card-F3-05')).toBeVisible();
    for (const [slug, id] of TOOLS) await expect(page.getByTestId(`tool-card-${id.toUpperCase()}`), slug).toHaveCount(0);
    await page.goto('/herramientas/consulta-dns');
    await expect(page.getByTestId('btn-load-sample')).toHaveCount(0);
  });

  test('show the server answer when enabled, calling only this site', async ({ page }) => {
    await enable(page);
    const calls: string[] = [];
    page.on('request', (r) => {
      if (!r.url().startsWith('http://127.0.0.1:4173/') && !/^(blob|data):/.test(r.url())) calls.push(`external ${r.url()}`);
      if (r.url().includes('/api/')) calls.push(`${r.method()} ${new URL(r.url()).pathname}${new URL(r.url()).search}`);
    });
    await page.route('**/api/v1/network/*', (route) => {
      const tool = { ip: 0, dns: 1, site: 2, tls: 3 }[route.request().url().split('/').pop()!]!;
      return route.fulfill({ json: TOOLS[tool]![2] });
    });
    for (const [slug, id, , expected] of TOOLS) {
      await page.goto(`/herramientas/${slug}`);
      await expect(page.getByTestId('execution-badge')).toHaveText('Requiere servidor');
      expect(calls.splice(0), 'nothing is sent before asking').toEqual([]);
      await page.getByTestId('btn-load-sample').click();
      await expect(page.getByTestId(`${id}-output`)).toContainText(expected);
      expect(calls.splice(0)).toHaveLength(1);
    }
  });

  test('explain that the service is missing instead of inventing a result', async ({ page }) => {
    await enable(page);
    await page.goto('/herramientas/ip-publica');
    await page.getByTestId('f3-01-run').click();
    await expect(page.getByTestId('tool-error-alert')).toContainText('no está disponible');
    await expect(page.getByTestId('f3-01-output')).toHaveCount(0);
  });
});
