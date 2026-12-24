import { fail, ok, type ToolResult } from '@/core/contracts';
import { toHex } from '@/core/files/binary';
import { ES, type Tr } from '@/core/schema/schemaTool';

interface Asn1 {
  tag: number;
  /** Content bytes */
  data: Uint8Array;
  /** Header + content */
  raw: Uint8Array;
}

class DerError extends Error {}

function read(b: Uint8Array, at: number): Asn1 & { end: number } {
  const tag = b[at];
  let len = b[at + 1];
  if (tag === undefined || len === undefined || (tag & 0x1f) === 0x1f) throw new DerError();
  let head = 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n === 0 || n > 4) throw new DerError();
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + (b[at + 2 + i] ?? NaN);
    head += n;
  }
  const end = at + head + len;
  if (!(end <= b.length)) throw new DerError();
  return { tag, data: b.subarray(at + head, end), raw: b.subarray(at, end), end };
}

function children(node: Asn1 | undefined): Asn1[] {
  if (!node) throw new DerError();
  const out: Asn1[] = [];
  for (let at = 0; at < node.data.length; ) {
    const x = read(node.data, at);
    out.push(x);
    at = x.end;
  }
  return out;
}

function oid(node: Asn1 | undefined): string {
  if (node?.tag !== 0x06 || node.data.length === 0) throw new DerError();
  const parts: number[] = [];
  let n = 0;
  for (const x of node.data) {
    n = n * 128 + (x & 0x7f);
    if (x & 0x80) continue;
    if (parts.length === 0) parts.push(Math.min(Math.floor(n / 40), 2), n - Math.min(Math.floor(n / 40), 2) * 40);
    else parts.push(n);
    n = 0;
  }
  return parts.join('.');
}

const OIDS: Record<string, string> = {
  '2.5.4.3': 'CN', '2.5.4.5': 'serialNumber', '2.5.4.6': 'C', '2.5.4.7': 'L', '2.5.4.8': 'ST', '2.5.4.9': 'street', '2.5.4.10': 'O', '2.5.4.11': 'OU', '2.5.4.17': 'postalCode', '2.5.4.41': 'name', '2.5.4.45': 'x500UniqueIdentifier', '1.2.840.113549.1.9.1': 'emailAddress', '0.9.2342.19200300.100.1.25': 'DC',
  '1.2.840.113549.1.1.1': 'RSA', '1.2.840.113549.1.1.5': 'SHA-1 + RSA', '1.2.840.113549.1.1.10': 'RSA-PSS', '1.2.840.113549.1.1.11': 'SHA-256 + RSA', '1.2.840.113549.1.1.12': 'SHA-384 + RSA', '1.2.840.113549.1.1.13': 'SHA-512 + RSA', '1.2.840.113549.1.1.4': 'MD5 + RSA',
  '1.2.840.10045.2.1': 'EC', '1.2.840.10045.4.3.2': 'ECDSA + SHA-256', '1.2.840.10045.4.3.3': 'ECDSA + SHA-384', '1.2.840.10045.4.3.4': 'ECDSA + SHA-512', '1.2.840.10045.3.1.7': 'P-256', '1.3.132.0.34': 'P-384', '1.3.132.0.35': 'P-521', '1.3.101.112': 'Ed25519', '1.3.101.113': 'Ed448',
  '1.3.6.1.5.5.7.3.1': 'serverAuth', '1.3.6.1.5.5.7.3.2': 'clientAuth', '1.3.6.1.5.5.7.3.3': 'codeSigning', '1.3.6.1.5.5.7.3.4': 'emailProtection', '1.3.6.1.5.5.7.3.8': 'timeStamping', '1.3.6.1.5.5.7.3.9': 'OCSPSigning',
};
const named = (o: string) => OIDS[o] ?? o;

function text(node: Asn1): string {
  if (node.tag === 0x1e) return new TextDecoder('utf-16be').decode(node.data); // BMPString
  if (node.tag === 0x0c) return new TextDecoder().decode(node.data);
  return new TextDecoder('latin1').decode(node.data);
}

const distinguishedName = (node: Asn1 | undefined): string =>
  children(node).flatMap((set) => children(set).map((pair) => {
    const [k, v] = children(pair);
    return `${named(oid(k))}=${v ? text(v).replace(/([,+"\\<>;])/g, '\\$1') : ''}`;
  })).join(', ');

function time(node: Asn1 | undefined): Date {
  const m = node && /^(\d{2}|\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/.exec(text(node));
  if (!m || (node.tag === 0x17) !== (m[1]!.length === 2)) throw new DerError();
  const y = Number(m[1]);
  const year = m[1]!.length === 4 ? y : y < 50 ? 2000 + y : 1900 + y;
  return new Date(Date.UTC(year, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0)));
}

function ipText(b: Uint8Array): string {
  if (b.length === 4) return b.join('.');
  if (b.length !== 16) return toHex(b);
  const groups = Array.from({ length: 8 }, (_, i) => ((b[i * 2]! << 8) | b[i * 2 + 1]!).toString(16));
  const runs = [...groups.join(':').matchAll(/(?:^|:)0(?::0)+(?=:|$)/g)].sort((x, y) => y[0].length - x[0].length);
  const s = groups.join(':');
  return runs[0] ? `${s.slice(0, runs[0].index)}::${s.slice(runs[0].index + runs[0][0].length).replace(/^:/, '')}` : s;
}

const KEY_USAGE = ['digitalSignature', 'nonRepudiation', 'keyEncipherment', 'dataEncipherment', 'keyAgreement', 'keyCertSign', 'cRLSign', 'encipherOnly', 'decipherOnly'];

export interface CertificateInfo {
  version: number;
  serial: string;
  subject: string;
  issuer: string;
  selfIssued: boolean;
  notBefore: Date;
  notAfter: Date;
  signatureAlgorithm: string;
  publicKey: string;
  weak: boolean;
  altNames: string[];
  keyUsage: string[];
  extendedUsage: string[];
  isCa: boolean;
  sha256: string;
  sha1: string;
}

async function parseCertificate(der: Uint8Array): Promise<CertificateInfo> {
  const cert = read(der, 0);
  if (cert.tag !== 0x30 || cert.end !== der.length) throw new DerError();
  const [tbs, sigAlg] = children(cert);
  const f = children(tbs);
  let i = 0;
  let version = 1;
  if (f[0]?.tag === 0xa0) {
    version = (children(f[0])[0]?.data[0] ?? 0) + 1;
    i = 1;
  }
  const [serial, , issuer, validity, subject, spki] = f.slice(i);
  if (serial?.tag !== 0x02) throw new DerError();
  const [from, to] = children(validity);
  const [keyAlg, keyBits] = children(spki);
  const [algId, algParam] = children(keyAlg);
  const alg = named(oid(algId));
  let publicKey = alg;
  let weak = false;
  if (alg === 'RSA' && keyBits) {
    const modulus = children(read(keyBits.data, 1))[0]!.data;
    const lead = modulus[0] === 0 ? 1 : 0;
    const bits = (modulus.length - lead) * 8 - (Math.clz32(modulus[lead] ?? 0) - 24);
    publicKey = `RSA ${bits} bits`;
    weak = bits < 2048;
  } else if (alg === 'EC') publicKey = `EC ${named(oid(algParam))}`;
  const info = { altNames: [] as string[], keyUsage: [] as string[], extendedUsage: [] as string[], isCa: false };
  const extensions = f.find((x) => x.tag === 0xa3);
  for (const ext of extensions ? children(children(extensions)[0]) : []) {
    const parts = children(ext);
    const value = parts[parts.length - 1]!.data;
    switch (oid(parts[0])) {
      case '2.5.29.17':
        for (const n of children(read(value, 0))) {
          const kind = n.tag & 0x1f;
          if (kind === 7) info.altNames.push(`IP:${ipText(n.data)}`);
          else if (kind === 4) info.altNames.push(`DN:${distinguishedName(children(n)[0])}`);
          else if ([1, 2, 6].includes(kind)) info.altNames.push(`${{ 1: 'email', 2: 'DNS', 6: 'URI' }[kind]}:${text(n)}`);
        }
        break;
      case '2.5.29.15': {
        const bits = read(value, 0).data;
        KEY_USAGE.forEach((name, k) => ((bits[1 + (k >> 3)] ?? 0) & (0x80 >> (k & 7)) ? info.keyUsage.push(name) : 0));
        break;
      }
      case '2.5.29.37':
        info.extendedUsage = children(read(value, 0)).map((x) => named(oid(x)));
        break;
      case '2.5.29.19':
        info.isCa = children(read(value, 0)).some((x) => x.tag === 0x01 && x.data[0] !== 0);
        break;
    }
  }
  // RFC 5280: with a key usage present, a CA also needs keyCertSign
  info.isCa &&= info.keyUsage.length === 0 || info.keyUsage.includes('keyCertSign');
  const signatureAlgorithm = named(oid(children(sigAlg)[0]));
  const colon = (h: string) => h.toUpperCase().replace(/(..)(?=.)/g, '$1:');
  const digest = async (a: string) => colon(toHex(new Uint8Array(await crypto.subtle.digest(a, der.slice().buffer))));
  const dn = { subject: distinguishedName(subject), issuer: distinguishedName(issuer) };
  return {
    version, serial: colon(toHex(serial.data)), ...dn, selfIssued: toHex(subject!.raw) === toHex(issuer!.raw), notBefore: time(from), notAfter: time(to),
    signatureAlgorithm, publicKey, weak: weak || /SHA-1|MD5/.test(signatureAlgorithm), ...info, sha256: await digest('SHA-256'), sha1: await digest('SHA-1'),
  };
}

export async function readCertificates(pem: string, der: Uint8Array | null, tr: Tr = ES): Promise<ToolResult<CertificateInfo[]>> {
  let source = pem;
  let blocks: Uint8Array[] = [];
  if (der) {
    if (der.length > 1_000_000) return fail('SIZE', tr('El archivo es demasiado grande para un certificado.', 'The file is too large for a certificate.'));
    if (der[0] === 0x30) blocks = [der];
    else source = new TextDecoder('latin1').decode(der);
  }
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(source)) return fail('PRIVATE_KEY', tr('El texto contiene una llave privada. Quítala: aquí solo se necesita el certificado público.', 'The text contains a private key. Remove it: only the public certificate is needed.'));
  if (blocks.length === 0) {
    if (source.length > 1_000_000) return fail('SIZE', tr('El texto es demasiado grande.', 'The text is too large.'));
    const found = [...source.matchAll(/-----BEGIN (?:X509 |TRUSTED )?CERTIFICATE-----([A-Za-z0-9+/=\s]+)-----END/g)];
    if (found.length === 0) return fail('FORMAT', tr('No se encontró un certificado PEM o DER. Los archivos PFX/P12 no se admiten.', 'No PEM or DER certificate was found. PFX/P12 files are not supported.'));
    try {
      blocks = found.map((m) => Uint8Array.from(atob(m[1]!.replace(/\s/g, '')), (c) => c.charCodeAt(0)));
    } catch {
      return fail('BASE64', tr('El contenido Base64 del certificado está dañado.', 'The certificate Base64 content is damaged.'));
    }
  }
  if (blocks.length > 50) return fail('COUNT', tr('Máximo 50 certificados.', 'At most 50 certificates.'));
  const out: CertificateInfo[] = [];
  for (const [i, b] of blocks.entries()) {
    try {
      out.push(await parseCertificate(b));
    } catch {
      return fail('DAMAGED', tr(`El certificado ${i + 1} está dañado o no es X.509.`, `Certificate ${i + 1} is damaged or is not X.509.`));
    }
  }
  return ok(out, [
    ...(out.some((c) => c.weak) ? [tr('Usa una clave o firma débil (RSA menor a 2048, SHA-1 o MD5).', 'Uses a weak key or signature (RSA below 2048, SHA-1 or MD5).')] : []),
    tr('Solo se leen los datos. No se verifica la firma, la cadena de confianza ni la revocación.', 'Only the data is read. Signature, trust chain and revocation are not verified.'),
  ]);
}

export function validity(c: Pick<CertificateInfo, 'notBefore' | 'notAfter'>, now: number, tr: Tr = ES): string {
  const days = Math.floor((c.notAfter.getTime() - now) / 86_400_000);
  if (now < c.notBefore.getTime()) return tr('Aún no es válido', 'Not valid yet');
  if (now > c.notAfter.getTime()) return tr(`Vencido hace ${-days} día(s)`, `Expired ${-days} day(s) ago`);
  return tr(`Vigente, vence en ${days} día(s)`, `Valid, expires in ${days} day(s)`);
}
