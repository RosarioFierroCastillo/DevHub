import { fail } from '@/core/contracts';
import { defineSchemaTool } from '@/core/schema/schemaTool';

const TYPES = [
  ['A', ['A: dirección IPv4', 'A: IPv4 address']],
  ['AAAA', ['AAAA: dirección IPv6', 'AAAA: IPv6 address']],
  ['CNAME', ['CNAME: alias', 'CNAME: alias']],
  ['MX', ['MX: correo', 'MX: mail']],
  ['TXT', ['TXT: textos y verificaciones', 'TXT: text and verifications']],
  ['NS', ['NS: servidores de nombres', 'NS: name servers']],
] as const;

export const f302Tool = defineSchemaTool({
  id: 'F3-02', slug: 'consulta-dns', category: 'ops-diagnostics', phase: 3, execution: 'server', mode: 'manual',
  title: ['Consulta DNS', 'DNS lookup'],
  description: ['Consulta los registros de un dominio público. El dominio se envía a este servidor y a su servicio de nombres.', 'Looks up the records of a public domain. The domain is sent to this server and to its name service.'],
  keywords: ['dns', 'dominio', 'registro', 'mx', 'txt', 'cname', 'ns', 'nslookup', 'dig', 'domain', 'record'],
  icon: 'Network', fileName: 'dns.txt',
  fields: [
    { key: 'host', kind: 'text', label: ['Dominio', 'Domain'], placeholder: 'example.com' },
    { key: 'type', kind: 'select', label: ['Tipo de registro', 'Record type'], options: TYPES },
  ],
  sample: () => ({ host: 'example.com', type: 'A' }),
  run: async (v, { tr, signal }) => {
    const [{ callNetwork, failureText, hostFrom }, { showDns }] = await Promise.all([import('@/tools/network/client'), import('@/tools/network/reports')]);
    const host = hostFrom(v.str('host'));
    if (!host) return fail('INVALID_TARGET', failureText('INVALID_TARGET', tr));
    const res = await callNetwork<Parameters<typeof showDns>[0]>('dns', { host, type: v.str('type') }, signal, tr);
    return res.ok ? showDns(res.data, tr) : res;
  },
});
