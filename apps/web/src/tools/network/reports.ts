import { ok, type ToolResult } from '@/core/contracts';
import type { ToolOutput, Tr } from '@/core/schema/schemaTool';
import { failureText } from './client';

export interface IpReport { observedAtUtc: string; address: string | null; version: string | null }
export interface DnsReport { observedAtUtc: string; host: string; type: string; truncated: boolean; records: Array<{ name: string; type: string; ttlSeconds: number; value: string; priority: number | null }> }
export interface SiteReport { observedAtUtc: string; hops: Array<{ url: string; status: number; latencyMs: number; address: string }>; failure: string | null; failedUrl: string | null }
export interface TlsReport {
  observedAtUtc: string; host: string; address: string; valid: boolean; issues: string[]; protocol: string | null;
  subject: string; issuer: string; notBeforeUtc: string; notAfterUtc: string; names: string[]; namesOmitted: number;
  key: string; signatureAlgorithm: string; sha256: string;
}

const seen = (iso: string, tr: Tr) => [tr('Fecha de la consulta (UTC)', 'Query date (UTC)'), iso.slice(0, 19).replace('T', ' ')] as const;

export function showIp(r: IpReport, tr: Tr): ToolResult<ToolOutput> {
  return ok(
    { stats: [[tr('Tu IP pública', 'Your public IP'), r.address ?? tr('No se pudo determinar', 'Could not be determined')], [tr('Versión', 'Version'), r.version ?? '—'], seen(r.observedAtUtc, tr)] },
    [r.address
      ? tr('Es la dirección que ve este servidor. Si usas VPN, proxy o datos móviles, puede ser la de ese servicio y no la de tu equipo.', 'This is the address this server sees. With a VPN, a proxy or mobile data it may belong to that service and not to your device.')
      : tr('El servidor recibió una dirección interna. Suele pasar al abrir el sitio desde la misma red del servidor.', 'The server received an internal address. This usually happens when the site is opened from the same network as the server.')]
  );
}

export function showDns(r: DnsReport, tr: Tr): ToolResult<ToolOutput> {
  const warnings = r.truncated ? [tr('La respuesta es muy grande; se muestra solo una parte.', 'The answer is very large; only part of it is shown.')] : [];
  const stats = [[tr('Dominio', 'Domain'), r.host], [tr('Registros encontrados', 'Records found'), String(r.records.length)], seen(r.observedAtUtc, tr)] as const;
  if (!r.records.length) return ok({ stats: [...stats] }, [tr(`El dominio existe, pero no tiene registros ${r.type}.`, `The domain exists but has no ${r.type} records.`)]);
  return ok({
    stats: [...stats],
    tables: [{
      headers: [tr('Nombre', 'Name'), tr('Tipo', 'Type'), tr('Valor', 'Value'), tr('Prioridad', 'Priority'), 'TTL (s)'],
      rows: r.records.map((x) => [x.name, x.type, x.value, x.priority === null ? '—' : String(x.priority), String(x.ttlSeconds)]),
    }],
  }, warnings);
}

export function showSite(r: SiteReport, tr: Tr): ToolResult<ToolOutput> {
  const last = r.hops[r.hops.length - 1];
  const state = r.failure
    ? tr('No se pudo comprobar', 'Could not be checked')
    : last && last.status < 400
      ? tr('Responde correctamente', 'Responding correctly')
      : last && last.status < 500
        ? tr('Responde, pero rechaza la página', 'Responding, but refuses the page')
        : tr('Responde con un error propio', 'Responding with its own error');
  const warnings = [tr('Es lo que se ve desde este servidor en este momento. Un fallo aquí no significa que el sitio esté caído para todos.', 'This is what this server sees right now. A failure here does not mean that the site is down for everyone.')];
  if (r.failure) warnings.unshift(failureText(r.failure, tr));
  return ok({
    stats: [
      [tr('Estado', 'Status'), state],
      ...(last ? [[tr('Código HTTP', 'HTTP code'), String(last.status)] as const, [tr('Tiempo de respuesta', 'Response time'), `${last.latencyMs} ms`] as const] : []),
      ...(r.failedUrl ? [[tr('Falló en', 'Failed at'), r.failedUrl] as const] : []),
      seen(r.observedAtUtc, tr),
    ],
    tables: r.hops.length ? [{
      title: tr('Recorrido', 'Path'),
      headers: ['#', tr('Dirección', 'Address'), tr('Código', 'Code'), 'ms', 'IP'],
      rows: r.hops.map((h, i) => [String(i + 1), h.url, String(h.status), String(h.latencyMs), h.address]),
    }] : undefined,
  }, warnings);
}

function issueText(code: string, tr: Tr): string {
  switch (code) {
    case 'EXPIRED': return tr('El certificado ya venció.', 'The certificate has expired.');
    case 'NOT_YET_VALID': return tr('El certificado todavía no empieza a ser válido.', 'The certificate is not valid yet.');
    case 'NAME_MISMATCH': return tr('El certificado es de otro dominio.', 'The certificate belongs to another domain.');
    case 'UNTRUSTED': return tr('Lo firmó alguien en quien los navegadores no confían.', 'It was signed by someone browsers do not trust.');
    case 'INCOMPLETE_CHAIN': return tr('Falta un certificado intermedio o su emisor no es de confianza.', 'An intermediate certificate is missing or its issuer is not trusted.');
    default: return tr('El certificado no pasó la validación.', 'The certificate did not pass validation.');
  }
}

export function showTls(r: TlsReport, now: number, tr: Tr): ToolResult<ToolOutput> {
  const days = Math.floor((Date.parse(r.notAfterUtc) - now) / 86_400_000);
  const warnings = r.issues.map((i) => issueText(i, tr));
  if (r.valid && days <= 30) warnings.push(tr(`Vence en ${days} días; conviene renovarlo.`, `It expires in ${days} days; renew it soon.`));
  warnings.push(tr('No se consulta si el emisor canceló el certificado antes de tiempo.', 'Whether the issuer revoked the certificate early is not checked.'));
  const names = r.names.join(', ') + (r.namesOmitted ? tr(` y ${r.namesOmitted} más`, ` and ${r.namesOmitted} more`) : '');
  return ok({
    stats: [[tr('Estado', 'Status'), r.valid ? tr('Válido', 'Valid') : tr('No válido', 'Not valid')], [tr('Días restantes', 'Days left'), String(Math.max(0, days))], seen(r.observedAtUtc, tr)],
    tables: [{
      headers: [tr('Dato', 'Field'), tr('Valor', 'Value')],
      rows: [
        [tr('Dominio', 'Domain'), r.host],
        ['IP', r.address],
        [tr('Conexión', 'Connection'), r.protocol ?? tr('Interrumpida: certificado no válido', 'Stopped: certificate not valid')],
        [tr('Emitido para', 'Subject'), r.subject || '—'],
        [tr('Emitido por', 'Issuer'), r.issuer || '—'],
        [tr('Válido desde', 'Valid from'), r.notBeforeUtc],
        [tr('Válido hasta', 'Valid until'), r.notAfterUtc],
        [tr('Nombres incluidos', 'Included names'), names || '—'],
        [tr('Clave pública', 'Public key'), r.key],
        [tr('Algoritmo de firma', 'Signature algorithm'), r.signatureAlgorithm],
        ['SHA-256', r.sha256],
      ],
    }],
    links: ['analizador-certificados'],
  }, warnings);
}
