import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';

// The same policy that production sends, so a library that breaks it is caught here
const csp = /Content-Security-Policy "([^"]+)"/.exec(readFileSync(new URL('../../../../infra/Caddyfile', import.meta.url), 'utf8'))![1]!;

export async function withCsp(page: Page): Promise<void> {
  await page.route((url) => !/\.\w+$/.test(url.pathname), async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': csp } });
  });
}

/** Collects page errors and any request that leaves the site */
export function watchProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.on('request', (r) => /^(blob|data):/.test(r.url()) || r.url().startsWith('http://127.0.0.1:4173/') || problems.push(`external: ${r.url()}`));
  return problems;
}
