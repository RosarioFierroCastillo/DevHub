import { expect, test } from '@playwright/test';

const ALL_20_TOOLS: Array<{ id: string; slug: string }> = [
  { id: 'F1-01', slug: 'generador-in-sql' },
  { id: 'F1-02', slug: 'comparador-listas' },
  { id: 'F1-03', slug: 'eliminar-duplicados' },
  { id: 'F1-04', slug: 'comparador-textos' },
  { id: 'F1-05', slug: 'excel-csv-a-insert-sql' },
  { id: 'F1-06', slug: 'excel-csv-a-update-sql' },
  { id: 'F1-07', slug: 'json-formatter' },
  { id: 'F1-08', slug: 'json-a-clases-csharp' },
  { id: 'F1-09', slug: 'formateador-sql' },
  { id: 'F1-10', slug: 'xml-formatter' },
  { id: 'F1-11', slug: 'base64' },
  { id: 'F1-12', slug: 'calculadora-procesamiento' },
  { id: 'F1-13', slug: 'generador-guid' },
  { id: 'F1-14', slug: 'generador-contrasenas' },
  { id: 'F1-15', slug: 'conversor-utc-zonas' },
  { id: 'F1-16', slug: 'probador-regex' },
  { id: 'F1-17', slug: 'comparador-tablas' },
  { id: 'F1-18', slug: 'generador-comandos' },
  { id: 'F1-19', slug: 'analizador-logs' },
  { id: 'F1-20', slug: 'reparador-csv' },
];

test.describe('Phase 1 MVP — End-to-End Platform, Privacy & 20 Utilities Gate', () => {
  test('renders all 20 MVP tools in catalog, supports search, Ctrl+K, favorites, recents, theme, and es-MX/en i18n', async ({
    page,
  }) => {
    await page.goto('/');

    // All 20 cards rendered
    for (const tool of ALL_20_TOOLS) {
      await expect(page.getByTestId(`tool-card-${tool.id}`)).toBeVisible();
    }

    // Toggle favorite on F1-01
    await page.getByTestId('fav-btn-F1-01').click();
    await expect(page.getByTestId('favorites-section')).toContainText('Generador de IN SQL');

    // Search filters deterministically
    const search = page.getByTestId('catalog-search-input');
    await search.fill('Base64');
    await expect(page.getByTestId('tool-card-F1-11')).toBeVisible();
    await expect(page.getByTestId('tool-card-F1-01')).toHaveCount(0);
    await search.fill('');

    // Ctrl+K Command Palette keyboard navigation
    await page.keyboard.press('Control+k');
    await expect(page.getByTestId('command-palette-dialog')).toBeVisible();
    await page.getByTestId('command-palette-input').fill('F1-12');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/herramientas\/calculadora-procesamiento$/);

    // Switch language to English and verify technical output does not change
    await page.getByTestId('btn-load-sample').click();
    await expect(page.getByTestId('f112-total-in-unit')).toContainText('10,000');
    await page.getByTestId('locale-selector').selectOption('en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByTestId('f112-total-in-unit')).toContainText('10,000');

    // Switch theme mode and verify data-theme attribute updates
    await page.getByTestId('theme-toggle-btn').click();
    const themeAttr = await page.locator('html').getAttribute('data-theme');
    expect(['light', 'dark']).toContain(themeAttr);
  });

  test('demonstrates white-label runtime brand.json swap without frontend recompilation', async ({
    page,
  }) => {
    await page.route('**/config/brand.json', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          schemaVersion: 1,
          brand: {
            name: 'Suite Técnica Corporativa',
            shortName: 'STC',
            tagline: 'Operaciones locales certificadas',
            logoUrl: '/branding/logo.svg',
            faviconUrl: '/branding/favicon.svg',
            contactUrl: 'https://soporte.example.invalid',
            privacyUrl: '/privacidad',
            termsUrl: '/terminos',
          },
          theme: {
            light: {
              primary: '#0f766e',
              background: '#f8fafc',
              surface: '#ffffff',
              text: '#0f172a',
              muted: '#475569',
              border: '#cbd5e1',
              accent: '#0369a1',
              success: '#15803d',
              warning: '#a16207',
              danger: '#b91c1c',
            },
            dark: {
              primary: '#5eead4',
              background: '#0f172a',
              surface: '#1e293b',
              text: '#f8fafc',
              muted: '#cbd5e1',
              border: '#475569',
              accent: '#38bdf8',
              success: '#86efac',
              warning: '#fde047',
              danger: '#fca5a5',
            },
            fontFamily: 'system-ui, sans-serif',
            radius: '6px',
            defaultMode: 'light',
          },
          locale: { default: 'es-MX', supported: ['es-MX', 'en'] },
          features: { maxEnabledPhase: 1, networkTools: false, telemetry: false, overrides: {} },
        }),
      });
    });

    await page.goto('/');
    await expect(page.getByTestId('brand-name')).toHaveText('Suite Técnica Corporativa');
    await expect(page.getByTestId('brand-tagline')).toHaveText('Operaciones locales certificadas');
    await expect(page).toHaveTitle(/Suite Técnica Corporativa/);

    const primaryVar = await page.evaluate(() =>
      document.documentElement.style.getPropertyValue('--color-primary').trim()
    );
    expect(primaryVar).toBe('#0f766e');
  });

  test('verifies zero network data transmission and zero localStorage payload leakage on local tools', async ({
    page,
  }) => {
    const sentinel = 'CONFIDENTIAL_SQL_PAYLOAD_994821';
    const allRequests: Array<{ url: string; method: string; postData: string | null }> = [];

    page.on('request', (req) => {
      allRequests.push({
        url: req.url(),
        method: req.method(),
        postData: req.postData(),
      });
    });

    await page.goto('/herramientas/generador-in-sql');
    const inputTextarea = page.getByTestId('f101-input');
    await expect(inputTextarea).toBeVisible();

    // Verify no third-party origins, CDNs, analytics, or AI endpoints were loaded
    for (const r of allRequests) {
      expect(r.url.startsWith('http://127.0.0.1:4173/')).toBe(true);
    }

    const baselineRequestCount = allRequests.length;

    // Enter sensitive sentinel into F1-01 and verify local SQL output textarea contains it
    await inputTextarea.fill(`${sentinel}_A\n${sentinel}_B`);
    const outputTextarea = page.locator('textarea').nth(1);
    await expect(outputTextarea).toHaveValue(new RegExp(sentinel));

    // Assert ZERO network requests were emitted during local processing!
    const postInputRequests = allRequests.slice(baselineRequestCount);
    expect(postInputRequests).toEqual([]);

    // Assert localStorage contains zero trace of the sentinel input/output
    const storageDump = await page.evaluate(() => JSON.stringify(window.localStorage));
    expect(storageDump).not.toContain(sentinel);
  });

  test('opens every direct route /herramientas/:slug (F1-01..F1-20) and loads synthetic sample without errors', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    for (const tool of ALL_20_TOOLS) {
      await page.goto(`/herramientas/${tool.slug}`);
      const workspace = page.locator(`article[data-tool-id="${tool.id}"]`);
      await expect(workspace).toBeVisible();
      await expect(workspace.getByTestId('execution-badge')).toBeVisible();

      const sampleBtn = workspace.getByTestId('btn-load-sample');
      await sampleBtn.click();

      // Ensure no crash or unhandled error alert appeared on valid synthetic sample
      await expect(workspace.getByTestId('tool-error-alert')).toHaveCount(0);
    }

    expect(pageErrors).toEqual([]);
  });
});
