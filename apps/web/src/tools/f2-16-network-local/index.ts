import { ok } from '@/core/contracts';
import { defineSchemaTool, mapResult } from '@/core/schema/schemaTool';

export const f216aTool = defineSchemaTool({
  id: 'F2-16A', slug: 'calculadora-subredes', category: 'ops-diagnostics', phase: 2,
  title: ['Calculadora de subredes', 'Subnet calculator'],
  description: ['Calcula red, máscara, rango y cantidad de direcciones IPv4 o IPv6, y divide en subredes.', 'Calculates network, mask, range and address count for IPv4 or IPv6, and splits into subnets.'],
  keywords: ['subred', 'subnet', 'cidr', 'mascara', 'ipv4', 'ipv6', 'red'],
  icon: 'Network', required: ['cidr'],
  fields: [
    { key: 'cidr', kind: 'text', label: ['Red (CIDR o IP con máscara)', 'Network (CIDR or IP with mask)'], placeholder: '192.168.10.0/24' },
    { key: 'split', kind: 'number', label: ['Dividir en prefijo (opcional)', 'Split into prefix (optional)'] },
  ],
  sample: () => ({ cidr: '192.168.10.77/24', split: '26' }),
  run: async (v, { tr }) => {
    const { calculateSubnet } = await import('./engine');
    return mapResult(calculateSubnet(v.str('cidr'), v.str('split').trim() ? v.num('split') : null, tr), (s) => ({
      stats: [
        [tr('Red', 'Network'), `${s.network}/${s.prefix}`] as const,
        ...(s.version === 4 ? [[tr('Máscara', 'Mask'), s.mask] as const, ['Wildcard', s.wildcard] as const] : []),
        [tr('Primera utilizable', 'First usable'), s.first] as const,
        [tr('Última utilizable', 'Last usable'), s.last] as const,
        ...(s.broadcast ? [['Broadcast', s.broadcast] as const] : []),
        [tr('Direcciones totales', 'Total addresses'), s.total.toString()] as const,
        [tr('Utilizables', 'Usable'), s.usable.toString()] as const,
      ],
      tables: s.children.length ? [{ title: tr('Subredes', 'Subnets'), headers: [tr('Red', 'Network')], rows: s.children.map((c) => [c]) }] : [],
    }));
  },
});

export const f216bTool = defineSchemaTool({
  id: 'F2-16B', slug: 'conversor-mac', category: 'ops-diagnostics', phase: 2,
  title: ['Conversor de direcciones MAC', 'MAC address converter'],
  description: ['Convierte direcciones MAC entre formatos comunes e identifica su tipo.', 'Converts MAC addresses between common formats and identifies their type.'],
  keywords: ['mac', 'ethernet', 'cisco', 'direccion fisica'],
  icon: 'EthernetPort', required: ['macs'],
  fields: [{ key: 'macs', kind: 'textarea', label: ['Direcciones, una por línea', 'Addresses, one per line'], rows: 5 }],
  sample: () => ({ macs: '00-00-5E-00-53-AF\n0200.5e00.5301' }),
  run: async (v, { tr }) => {
    const { convertMac } = await import('./engine');
    return mapResult(convertMac(v.str('macs'), tr), (rows) => ({ tables: [{ headers: ['Linux', 'Windows', 'Cisco', tr('Sin separador', 'No separator'), tr('Tipo', 'Type'), tr('Administración', 'Administration')], rows }] }));
  },
});

export const f216cTool = defineSchemaTool({
  id: 'F2-16C', slug: 'diccionario-puertos', category: 'ops-diagnostics', phase: 2,
  title: ['Diccionario de puertos', 'Port dictionary'],
  description: ['Consulta puertos TCP y UDP comunes por número o servicio.', 'Look up common TCP and UDP ports by number or service.'],
  keywords: ['puertos', 'ports', 'tcp', 'udp', 'firewall', 'servicio'],
  icon: 'Plug',
  fields: [{ key: 'query', kind: 'text', label: ['Buscar número o servicio', 'Search number or service'], placeholder: '443' }],
  sample: () => ({ query: 'sql' }),
  run: async (v, { tr }) => {
    const { searchPorts, PORTS_VERSION } = await import('./engine');
    return ok({
      stats: [[tr('Versión del catálogo', 'Catalog version'), PORTS_VERSION] as const],
      tables: [{ headers: [tr('Puerto', 'Port'), tr('Protocolo', 'Protocol'), tr('Servicio', 'Service'), tr('Descripción', 'Description')], rows: searchPorts(v.str('query')).map(([p, proto, svc, es, en]) => [String(p), proto, svc, tr(es, en)]) }],
    }, [tr('Son usos habituales: cualquier programa puede usar otro puerto.', 'These are common uses: any program may use a different port.')]);
  },
});
