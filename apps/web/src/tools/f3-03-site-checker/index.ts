import { fail } from '@/core/contracts';
import { defineSchemaTool } from '@/core/schema/schemaTool';

export const f303Tool = defineSchemaTool({
  id: 'F3-03', slug: 'verificador-sitios', category: 'ops-diagnostics', phase: 3, execution: 'server', mode: 'manual',
  title: ['Verificador de sitios', 'Site checker'],
  description: ['Comprueba desde este servidor si un sitio público responde, con qué código y en cuánto tiempo.', 'Checks from this server whether a public site responds, with which code and how fast.'],
  keywords: ['sitio', 'web', 'caido', 'estado', 'http', 'https', 'latencia', 'redireccion', 'status', 'uptime', 'down'],
  icon: 'Activity', fileName: 'sitio.txt',
  fields: [
    { key: 'url', kind: 'text', label: ['Dirección del sitio', 'Site address'], placeholder: 'https://example.com', help: ['Se envía a este servidor. No incluyas enlaces con claves o datos personales.', 'It is sent to this server. Do not include links with keys or personal data.'] },
  ],
  sample: () => ({ url: 'https://example.com/' }),
  run: async (v, { tr, signal }) => {
    const [{ callNetwork, failureText, siteUrl }, { showSite }] = await Promise.all([import('@/tools/network/client'), import('@/tools/network/reports')]);
    const url = v.str('url').trim() ? siteUrl(v.str('url')) : null;
    if (!url) return fail('INVALID_TARGET', failureText('INVALID_TARGET', tr));
    const res = await callNetwork<Parameters<typeof showSite>[0]>('site', { url }, signal, tr);
    return res.ok ? showSite(res.data, tr) : res;
  },
});
