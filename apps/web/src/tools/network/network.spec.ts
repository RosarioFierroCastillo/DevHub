import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { FALLBACK_BRAND_CONFIG, NETWORK_TOOL_IDS, validateBrandConfig } from '@/config/brandSchema';
import { createContext, defaultValues, ToolValues, type SchemaTool } from '@/core/schema/schemaTool';
import { useAppStore } from '@/stores/appStore';
import { phase2Tools } from '@/tools/phase2';
import { phase3Tools } from '@/tools/phase3';
import { f301Tool } from '@/tools/f3-01-public-ip';
import { f302Tool } from '@/tools/f3-02-dns-lookup';
import { f303Tool } from '@/tools/f3-03-site-checker';
import { f304Tool } from '@/tools/f3-04-tls-checker';
import { hostFrom, siteUrl } from './client';

const observedAtUtc = '2026-01-15T12:00:00.1234567+00:00';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
function mockFetch(answer: () => Response | Promise<Response>) {
  const mock = vi.fn((_url: string, _init?: RequestInit) => Promise.resolve(answer()));
  vi.stubGlobal('fetch', mock);
  return mock;
}
const run = (tool: SchemaTool, values: Record<string, string> = {}, locale: 'es-MX' | 'en' = 'es-MX', signal?: AbortSignal) =>
  Promise.resolve(tool.definition.run(new ToolValues({ ...defaultValues(tool.definition), ...values }), createContext(locale, signal)));

afterEach(() => vi.unstubAllGlobals());

describe('network tools switch', () => {
  it('covers exactly the tools that need the server and is off by default', () => {
    const server = [...phase2Tools, ...phase3Tools].filter((t) => t.manifest.execution !== 'local').map((t) => t.manifest.id);
    expect(server).toEqual(['F3-01', 'F3-02', 'F3-03', 'F3-04']);
    expect([...NETWORK_TOOL_IDS]).toEqual(server);
    expect(FALLBACK_BRAND_CONFIG.features.networkTools).toBe(false);
    const read = (networkTools: unknown) => validateBrandConfig({ features: { maxEnabledPhase: 3, networkTools } }).config.features.networkTools;
    expect([read(true), read(false), read('true'), read(1), read(undefined)]).toEqual([true, false, false, false, false]);
  });

  it('hides them until it is on, and still obeys overrides', () => {
    setActivePinia(createPinia());
    const store = useAppStore();
    const use = (networkTools: boolean, overrides = {}) => store.setBrandConfigDirect({ ...FALLBACK_BRAND_CONFIG, features: { ...FALLBACK_BRAND_CONFIG.features, maxEnabledPhase: 3, networkTools, overrides } });
    use(false, { 'F3-02': true });
    expect([store.isToolEnabled('F3-02', 3), store.isToolEnabled('F3-05', 3)]).toEqual([false, true]);
    use(true, { 'F3-03': false });
    expect([store.isToolEnabled('F3-02', 3), store.isToolEnabled('F3-03', 3)]).toEqual([true, false]);
  });
});

describe('what leaves the browser', () => {
  it('keeps only the host of a pasted address and refuses credentials', () => {
    expect(hostFrom(' https://Ejemplo.com/ruta?token=abc ')).toBe('ejemplo.com');
    expect(hostFrom('ejemplo.com')).toBe('ejemplo.com');
    expect(siteUrl('ejemplo.com/a#parte')).toBe('https://ejemplo.com/a');
    expect(siteUrl('http://ejemplo.com')).toBe('http://ejemplo.com/');
    for (const bad of ['https://ana:clave@ejemplo.com', 'ftp://ejemplo.com', 'file:///etc/passwd', 'http://']) expect(siteUrl(bad)).toBeNull();
  });

  it('sends the query in the body to this same site, without cookies', async () => {
    const mock = mockFetch(() => json({ observedAtUtc, host: 'ejemplo.com', type: 'MX', truncated: false, records: [] }));
    await run(f302Tool, { host: 'https://ejemplo.com/x?token=abc', type: 'MX' });
    const [url, init] = mock.mock.calls[0]!;
    expect(url).toBe('/api/v1/network/dns');
    expect(init).toMatchObject({ method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error', body: '{"host":"ejemplo.com","type":"MX"}' });
  });

  it('does not call the server with empty or unsafe input', async () => {
    const mock = mockFetch(() => json({}));
    for (const res of [await run(f302Tool), await run(f303Tool), await run(f303Tool, { url: 'https://ana:clave@ejemplo.com' }), await run(f304Tool, { host: ' ' })]) expect(res).toMatchObject({ ok: false, code: 'INVALID_TARGET' });
    expect(mock).not.toHaveBeenCalled();
  });
});

describe('answers', () => {
  it('explains the limits of the observed IP', async () => {
    mockFetch(() => json({ observedAtUtc, address: '93.184.215.14', version: 'IPv4' }));
    const res = await run(f301Tool);
    expect(res).toMatchObject({ ok: true, data: { stats: [['Tu IP pública', '93.184.215.14'], ['Versión', 'IPv4'], ['Fecha de la consulta (UTC)', '2026-01-15 12:00:00']] } });
    expect(res.ok && res.warnings[0]).toContain('VPN');
    mockFetch(() => json({ observedAtUtc, address: null, version: null }));
    expect(await run(f301Tool, {}, 'en')).toMatchObject({ data: { stats: [['Your public IP', 'Could not be determined'], ['Version', '—'], expect.anything()] } });
  });

  it('lists DNS records and tells an empty answer from a missing domain', async () => {
    const base = { observedAtUtc, host: 'ejemplo.com', type: 'MX', truncated: false };
    mockFetch(() => json({ ...base, records: [{ name: 'ejemplo.com', type: 'MX', ttlSeconds: 300, value: 'mail.ejemplo.com', priority: 0 }] }));
    expect(await run(f302Tool, { host: 'ejemplo.com' })).toMatchObject({ data: { tables: [{ rows: [['ejemplo.com', 'MX', 'mail.ejemplo.com', '0', '300']] }] }, warnings: [] });
    mockFetch(() => json({ ...base, records: [] }));
    expect(await run(f302Tool, { host: 'ejemplo.com' })).toMatchObject({ ok: true, warnings: ['El dominio existe, pero no tiene registros MX.'] });
    mockFetch(() => json({ code: 'NAME_NOT_FOUND' }, 502));
    expect(await run(f302Tool, { host: 'noexiste.com' })).toMatchObject({ ok: false, code: 'NAME_NOT_FOUND' });
  });

  it('describes the site without claiming a global outage', async () => {
    const hop = (status: number) => ({ url: 'https://ejemplo.com/', status, latencyMs: 80, address: '93.184.215.14' });
    for (const [body, state] of [
      [{ hops: [hop(301), hop(200)], failure: null, failedUrl: null }, 'Responde correctamente'],
      [{ hops: [hop(403)], failure: null, failedUrl: null }, 'Responde, pero rechaza la página'],
      [{ hops: [hop(503)], failure: null, failedUrl: null }, 'Responde con un error propio'],
      [{ hops: [], failure: 'TIMEOUT', failedUrl: 'https://ejemplo.com/' }, 'No se pudo comprobar'],
    ] as const) {
      mockFetch(() => json({ observedAtUtc, ...body }));
      const res = await run(f303Tool, { url: 'ejemplo.com' });
      if (!res.ok) throw new Error(res.message);
      expect(res.data.stats?.[0]).toEqual(['Estado', state]);
      expect(res.warnings.at(-1)).toContain('no significa que el sitio esté caído para todos');
      expect(res.warnings).toHaveLength(body.failure ? 2 : 1);
    }
  });

  it('reports valid, expiring and rejected certificates', async () => {
    const base = { observedAtUtc, host: 'ejemplo.com', address: '93.184.215.14', protocol: 'TLS 1.3', subject: 'CN=ejemplo.com', issuer: 'CN=Emisor', notBeforeUtc: '2020-01-01T00:00:00+00:00', names: ['ejemplo.com'], namesOmitted: 2, key: 'ECDSA 256', signatureAlgorithm: 'sha256ECDSA', sha256: 'AB' };
    const inDays = (n: number) => new Date(Date.now() + n * 86_400_000 + 60_000).toISOString();
    mockFetch(() => json({ ...base, valid: true, issues: [], notAfterUtc: inDays(90) }));
    const good = await run(f304Tool, { host: 'ejemplo.com' });
    expect(good).toMatchObject({ data: { stats: [['Estado', 'Válido'], ['Días restantes', '90'], expect.anything()] } });
    expect(good.ok && good.warnings).toHaveLength(1);
    expect(JSON.stringify(good)).toContain('ejemplo.com y 2 más');
    mockFetch(() => json({ ...base, valid: true, issues: [], notAfterUtc: inDays(10) }));
    expect(await run(f304Tool, { host: 'ejemplo.com' })).toMatchObject({ warnings: ['Vence en 10 días; conviene renovarlo.', expect.anything()] });
    mockFetch(() => json({ ...base, valid: false, protocol: null, issues: ['EXPIRED', 'NAME_MISMATCH'], notAfterUtc: inDays(-5) }));
    expect(await run(f304Tool, { host: 'ejemplo.com' })).toMatchObject({ data: { stats: [['Estado', 'No válido'], ['Días restantes', '0'], expect.anything()] }, warnings: ['El certificado ya venció.', 'El certificado es de otro dominio.', expect.anything()] });
  });

  it('turns every kind of failure into a clear message', async () => {
    mockFetch(() => json({ code: 'CLIENT_LIMIT' }, 429));
    expect(await run(f301Tool)).toMatchObject({ code: 'CLIENT_LIMIT', message: expect.stringContaining('Espera un minuto') });
    // A web server without the service answers with a page, or with JSON that is not a report
    for (const answer of [() => new Response('<html>', { status: 200 }), () => json({}), () => json(null), () => new Response('', { status: 502 }), () => Promise.reject(new TypeError('offline'))]) {
      mockFetch(answer);
      expect(await run(f301Tool)).toMatchObject({ ok: false, code: 'UNAVAILABLE' });
    }
  });

  it('stops waiting when cancelled', async () => {
    vi.stubGlobal('fetch', (_: string, init: RequestInit) => new Promise((_ok, no) => init.signal!.addEventListener('abort', () => no(new Error('abort')))));
    const controller = new AbortController();
    const pending = run(f301Tool, {}, 'es-MX', controller.signal);
    setTimeout(() => controller.abort(), 20);
    expect(await pending).toMatchObject({ ok: false, code: 'TIMEOUT' });
  });
});
