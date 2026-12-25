import { fail } from '@/core/contracts';
import { defineSchemaTool } from '@/core/schema/schemaTool';

export const f304Tool = defineSchemaTool({
  id: 'F3-04', slug: 'verificador-tls', category: 'ops-diagnostics', phase: 3, execution: 'server', mode: 'manual',
  title: ['Verificador TLS/SSL', 'TLS/SSL checker'],
  description: ['Revisa el certificado de un sitio público: vigencia, emisor, nombres y si es de confianza. El dominio se envía a este servidor.', 'Reviews the certificate of a public site: validity, issuer, names and whether it is trusted. The domain is sent to this server.'],
  keywords: ['tls', 'ssl', 'certificado', 'https', 'vencimiento', 'candado', 'certificate', 'expiry'],
  icon: 'ShieldCheck', fileName: 'tls.txt',
  fields: [{ key: 'host', kind: 'text', label: ['Dominio', 'Domain'], placeholder: 'example.com' }],
  sample: () => ({ host: 'example.com' }),
  run: async (v, { tr, signal }) => {
    const [{ callNetwork, failureText, hostFrom }, { showTls }] = await Promise.all([import('@/tools/network/client'), import('@/tools/network/reports')]);
    const host = hostFrom(v.str('host'));
    if (!host) return fail('INVALID_TARGET', failureText('INVALID_TARGET', tr));
    const res = await callNetwork<Parameters<typeof showTls>[0]>('tls', { host }, signal, tr);
    return res.ok ? showTls(res.data, Date.now(), tr) : res;
  },
});
