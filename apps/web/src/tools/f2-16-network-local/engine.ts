import { fail, ok, type ToolResult } from '@/core/contracts';
import { ES, type Tr } from '@/core/schema/schemaTool';

export interface IpValue {
  version: 4 | 6;
  value: bigint;
}

export function parseIp(text: string): IpValue | null {
  const s = text.trim();
  const v4 = (x: string): bigint | null => {
    const p = x.split('.');
    if (p.length !== 4 || !p.every((o) => /^(0|[1-9]\d{0,2})$/.test(o) && Number(o) <= 255)) return null;
    return p.reduce((n, o) => (n << 8n) | BigInt(o), 0n);
  };
  if (!s.includes(':')) {
    const value = v4(s);
    return value === null ? null : { version: 4, value };
  }
  let body = s;
  const tail = /^(.*:)(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (tail) {
    const n = v4(tail[2]!);
    if (n === null) return null;
    body = `${tail[1]}${(n >> 16n).toString(16)}:${(n & 0xffffn).toString(16)}`;
  }
  const halves = body.split('::');
  if (halves.length > 2) return null;
  const groups = (h: string) => (h === '' ? [] : h.split(':'));
  const left = groups(halves[0]!);
  const right = halves.length === 2 ? groups(halves[1]!) : [];
  const missing = 8 - left.length - right.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) return null;
  const all = [...left, ...Array<string>(missing).fill('0'), ...right];
  if (!all.every((g) => /^[0-9a-f]{1,4}$/i.test(g))) return null;
  return { version: 6, value: all.reduce((n, g) => (n << 16n) | BigInt(`0x${g}`), 0n) };
}

/** RFC 5952 canonical text for IPv6 */
export function formatIp({ version, value }: IpValue): string {
  if (version === 4) return [24n, 16n, 8n, 0n].map((b) => ((value >> b) & 255n).toString()).join('.');
  const g = Array.from({ length: 8 }, (_, i) => Number((value >> BigInt(112 - i * 16)) & 0xffffn));
  let best = -1;
  let bestLen = 1;
  for (let i = 0; i < 8; i++) {
    let j = i;
    while (j < 8 && g[j] === 0) j++;
    if (j - i > bestLen) {
      best = i;
      bestLen = j - i;
    }
  }
  const hex = (a: number[]) => a.map((x) => x.toString(16)).join(':');
  return best < 0 ? hex(g) : `${hex(g.slice(0, best))}::${hex(g.slice(best + bestLen))}`;
}

export interface SubnetInfo {
  version: 4 | 6;
  prefix: number;
  network: string;
  mask: string;
  wildcard: string;
  broadcast: string | null;
  first: string;
  last: string;
  total: bigint;
  usable: bigint;
  children: string[];
}

export function calculateSubnet(input: string, splitPrefix: number | null, tr: Tr = ES): ToolResult<SubnetInfo> {
  const [ipText = '', prefixText, extra] = input.trim().split(/\s*\/\s*|\s+/);
  const ip = parseIp(ipText);
  if (!ip || extra !== undefined) return fail('IP', tr('Escribe una red como 192.168.1.10/24 o 2001:db8::/48.', 'Enter a network such as 192.168.1.10/24 or 2001:db8::/48.'));
  const bits = ip.version === 4 ? 32 : 128;
  let prefix = bits;
  if (prefixText !== undefined) {
    if (/^\d{1,3}$/.test(prefixText)) prefix = Number(prefixText);
    else {
      const m = parseIp(prefixText);
      const inv = m ? m.value ^ 0xffffffffn : -1n;
      if (!m || m.version !== 4 || ip.version !== 4 || (inv & (inv + 1n)) !== 0n) return fail('MASK', tr('La máscara no es válida.', 'The mask is not valid.'));
      prefix = 32 - (inv === 0n ? 0 : inv.toString(2).length);
    }
  }
  if (prefix > bits) return fail('PREFIX', tr(`El prefijo va de 0 a ${bits}.`, `The prefix ranges from 0 to ${bits}.`));
  const size = 1n << BigInt(bits - prefix);
  const hostMask = size - 1n;
  const full = (1n << BigInt(bits)) - 1n;
  const net = ip.value & (full ^ hostMask);
  const end = net | hostMask;
  const show = (value: bigint) => formatIp({ version: ip.version, value });
  // /31 (RFC 3021) and /32 have no reserved network or broadcast addresses
  const reserved = ip.version === 4 && prefix < 31;
  const children: string[] = [];
  const warnings: string[] = [];
  if (splitPrefix !== null) {
    if (!Number.isInteger(splitPrefix) || splitPrefix < prefix || splitPrefix > bits) return fail('SPLIT', tr(`Para dividir, usa un prefijo entre ${prefix} y ${bits}.`, `To split, use a prefix between ${prefix} and ${bits}.`));
    const count = 1n << BigInt(splitPrefix - prefix);
    const shown = count > 1024n ? 1024n : count;
    if (shown < count) warnings.push(tr(`Se muestran 1024 de ${count} subredes.`, `Showing 1024 of ${count} subnets.`));
    const step = 1n << BigInt(bits - splitPrefix);
    for (let i = 0n; i < shown; i++) children.push(`${show(net + i * step)}/${splitPrefix}`);
  }
  return ok({
    version: ip.version, prefix, network: show(net), mask: show(full ^ hostMask), wildcard: show(hostMask),
    broadcast: reserved ? show(end) : null, first: show(reserved ? net + 1n : net), last: show(reserved ? end - 1n : end),
    total: size, usable: reserved ? size - 2n : size, children,
  }, warnings);
}

export function convertMac(input: string, tr: Tr = ES): ToolResult<string[][]> {
  const rows: string[][] = [];
  for (const [i, line] of input.split(/\r?\n/).entries()) {
    const s = line.trim();
    if (!s) continue;
    const valid = /^([0-9a-f]{12}|([0-9a-f]{2}:){5}[0-9a-f]{2}|([0-9a-f]{2}-){5}[0-9a-f]{2}|([0-9a-f]{4}\.){2}[0-9a-f]{4})$/i.test(s);
    if (!valid) return fail('MAC', tr(`Línea ${i + 1}: '${s}' no es una dirección MAC válida.`, `Line ${i + 1}: '${s}' is not a valid MAC address.`));
    const hex = s.replace(/[^0-9a-f]/gi, '').toLowerCase();
    const pairs = hex.match(/../g)!;
    const first = parseInt(pairs[0]!, 16);
    const kind = hex === 'ffffffffffff' ? 'broadcast' : first & 1 ? 'multicast' : 'unicast';
    rows.push([pairs.join(':'), pairs.join('-').toUpperCase(), hex.match(/..../g)!.join('.'), hex, kind, first & 2 ? tr('Local', 'Local') : tr('Universal (fabricante)', 'Universal (vendor)')]);
  }
  return rows.length ? ok(rows) : fail('EMPTY', tr('Introduce una dirección MAC.', 'Enter a MAC address.'));
}

export const PORTS_VERSION = '2026.1';
/** port, protocol, service, Spanish, English */
export const PORTS: ReadonlyArray<readonly [number, string, string, string, string]> = [
  [20, 'TCP', 'FTP data', 'Transferencia de datos FTP', 'FTP data transfer'],
  [21, 'TCP', 'FTP', 'Control FTP, sin cifrar', 'FTP control, unencrypted'],
  [22, 'TCP', 'SSH / SFTP', 'Acceso remoto y archivos cifrados', 'Encrypted remote access and files'],
  [23, 'TCP', 'Telnet', 'Acceso remoto sin cifrar', 'Unencrypted remote access'],
  [25, 'TCP', 'SMTP', 'Envío entre servidores de correo', 'Mail transfer between servers'],
  [53, 'TCP/UDP', 'DNS', 'Resolución de nombres', 'Name resolution'],
  [67, 'UDP', 'DHCP server', 'Asignación de direcciones, servidor', 'Address assignment, server'],
  [68, 'UDP', 'DHCP client', 'Asignación de direcciones, cliente', 'Address assignment, client'],
  [69, 'UDP', 'TFTP', 'Transferencia simple de archivos', 'Trivial file transfer'],
  [80, 'TCP', 'HTTP', 'Web sin cifrar', 'Unencrypted web'],
  [88, 'TCP/UDP', 'Kerberos', 'Autenticación de dominio', 'Domain authentication'],
  [110, 'TCP', 'POP3', 'Lectura de correo', 'Mail retrieval'],
  [123, 'UDP', 'NTP', 'Sincronización de hora', 'Time synchronization'],
  [135, 'TCP', 'MS RPC', 'Asignador de extremos RPC de Windows', 'Windows RPC endpoint mapper'],
  [137, 'UDP', 'NetBIOS NS', 'Nombres NetBIOS', 'NetBIOS names'],
  [139, 'TCP', 'NetBIOS SSN', 'Sesiones NetBIOS', 'NetBIOS sessions'],
  [143, 'TCP', 'IMAP', 'Lectura de correo', 'Mail access'],
  [161, 'UDP', 'SNMP', 'Monitoreo de equipos', 'Device monitoring'],
  [162, 'UDP', 'SNMP trap', 'Alertas SNMP', 'SNMP alerts'],
  [179, 'TCP', 'BGP', 'Enrutamiento entre redes', 'Inter-network routing'],
  [389, 'TCP/UDP', 'LDAP', 'Directorio', 'Directory'],
  [443, 'TCP/UDP', 'HTTPS', 'Web cifrada; UDP para HTTP/3', 'Encrypted web; UDP for HTTP/3'],
  [445, 'TCP', 'SMB', 'Archivos compartidos de Windows', 'Windows file sharing'],
  [465, 'TCP', 'SMTPS', 'Envío de correo con TLS implícito', 'Mail submission with implicit TLS'],
  [500, 'UDP', 'IKE', 'Negociación de VPN IPsec', 'IPsec VPN negotiation'],
  [514, 'UDP', 'Syslog', 'Registro de eventos', 'Event logging'],
  [587, 'TCP', 'SMTP submission', 'Envío de correo de clientes', 'Client mail submission'],
  [636, 'TCP', 'LDAPS', 'Directorio cifrado', 'Encrypted directory'],
  [853, 'TCP', 'DNS over TLS', 'DNS cifrado', 'Encrypted DNS'],
  [873, 'TCP', 'rsync', 'Sincronización de archivos', 'File synchronization'],
  [989, 'TCP', 'FTPS data', 'Datos FTP cifrados', 'Encrypted FTP data'],
  [990, 'TCP', 'FTPS', 'Control FTP cifrado', 'Encrypted FTP control'],
  [993, 'TCP', 'IMAPS', 'IMAP cifrado', 'Encrypted IMAP'],
  [995, 'TCP', 'POP3S', 'POP3 cifrado', 'Encrypted POP3'],
  [1194, 'UDP', 'OpenVPN', 'VPN', 'VPN'],
  [1433, 'TCP', 'SQL Server', 'Base de datos Microsoft', 'Microsoft database'],
  [1434, 'UDP', 'SQL Server Browser', 'Localiza instancias de SQL Server', 'Locates SQL Server instances'],
  [1521, 'TCP', 'Oracle', 'Base de datos Oracle', 'Oracle database'],
  [1812, 'UDP', 'RADIUS', 'Autenticación', 'Authentication'],
  [1883, 'TCP', 'MQTT', 'Mensajería IoT', 'IoT messaging'],
  [2049, 'TCP/UDP', 'NFS', 'Archivos en red', 'Network files'],
  [3268, 'TCP', 'Global Catalog', 'Catálogo global de Active Directory', 'Active Directory global catalog'],
  [3306, 'TCP', 'MySQL / MariaDB', 'Base de datos', 'Database'],
  [3389, 'TCP/UDP', 'RDP', 'Escritorio remoto de Windows', 'Windows remote desktop'],
  [4500, 'UDP', 'IPsec NAT-T', 'IPsec a través de NAT', 'IPsec through NAT'],
  [5060, 'TCP/UDP', 'SIP', 'Señalización de voz', 'Voice signaling'],
  [5061, 'TCP', 'SIPS', 'SIP cifrado', 'Encrypted SIP'],
  [5432, 'TCP', 'PostgreSQL', 'Base de datos', 'Database'],
  [5672, 'TCP', 'AMQP', 'Mensajería, por ejemplo RabbitMQ', 'Messaging, for example RabbitMQ'],
  [5900, 'TCP', 'VNC', 'Escritorio remoto', 'Remote desktop'],
  [5985, 'TCP', 'WinRM HTTP', 'Administración remota de Windows', 'Windows remote management'],
  [5986, 'TCP', 'WinRM HTTPS', 'Administración remota cifrada', 'Encrypted remote management'],
  [6379, 'TCP', 'Redis', 'Caché y datos en memoria', 'Cache and in-memory data'],
  [6443, 'TCP', 'Kubernetes API', 'API de Kubernetes', 'Kubernetes API'],
  [8080, 'TCP', 'HTTP alternate', 'Web alterna o proxy', 'Alternate web or proxy'],
  [8443, 'TCP', 'HTTPS alternate', 'Web cifrada alterna', 'Alternate encrypted web'],
  [8883, 'TCP', 'MQTTS', 'MQTT cifrado', 'Encrypted MQTT'],
  [9092, 'TCP', 'Kafka', 'Transmisión de eventos', 'Event streaming'],
  [9200, 'TCP', 'Elasticsearch', 'Búsqueda, API HTTP', 'Search, HTTP API'],
  [11211, 'TCP/UDP', 'Memcached', 'Caché en memoria', 'In-memory cache'],
  [27017, 'TCP', 'MongoDB', 'Base de datos', 'Database'],
  [51820, 'UDP', 'WireGuard', 'VPN', 'VPN'],
];

const fold = (s: string) => s.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase();

export function searchPorts(query: string): typeof PORTS {
  const q = fold(query.trim());
  if (!q) return PORTS;
  if (/^\d+$/.test(q)) return PORTS.filter(([p]) => String(p) === q);
  return PORTS.filter((p) => fold(p.join(' ')).includes(q));
}
