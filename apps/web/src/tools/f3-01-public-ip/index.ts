import { defineSchemaTool } from '@/core/schema/schemaTool';

export const f301Tool = defineSchemaTool({
  id: 'F3-01', slug: 'ip-publica', category: 'ops-diagnostics', phase: 3, execution: 'server', mode: 'manual',
  title: ['Mi IP pública', 'My public IP'],
  description: ['Muestra la dirección con la que este servidor ve tu conexión. No se guarda ningún historial.', 'Shows the address this server sees for your connection. No history is stored.'],
  keywords: ['ip', 'publica', 'direccion', 'internet', 'red', 'ipv4', 'ipv6', 'public', 'address'],
  icon: 'Globe', fileName: 'ip-publica.txt',
  fields: [],
  sample: () => ({}),
  run: async (_, { tr, signal }) => {
    const [{ callNetwork }, { showIp }] = await Promise.all([import('@/tools/network/client'), import('@/tools/network/reports')]);
    const res = await callNetwork<Parameters<typeof showIp>[0]>('ip', null, signal, tr);
    return res.ok ? showIp(res.data, tr) : res;
  },
});
