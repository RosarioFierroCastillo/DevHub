import { fail, ok, type ToolResult } from '@/core/contracts';
import type { Tr } from '@/core/schema/schemaTool';

const CLIENT_TIMEOUT_MS = 25_000;

/** Server codes translated for people. Shared by error answers and by reports that describe a failure. */
export function failureText(code: string, tr: Tr): string {
  switch (code) {
    case 'INVALID_TARGET': return tr('Escribe un dominio público válido, como ejemplo.com. No se aceptan direcciones IP, puertos especiales ni usuarios.', 'Enter a valid public domain, such as example.com. IP addresses, custom ports and user names are not accepted.');
    case 'BLOCKED_TARGET': return tr('Ese destino pertenece a una red interna o reservada, así que no se consulta.', 'That target belongs to an internal or reserved network, so it is not queried.');
    case 'CLIENT_LIMIT': return tr('Hiciste muchas consultas seguidas o el servicio está ocupado. Espera un minuto.', 'Too many queries in a row, or the service is busy. Wait a minute.');
    case 'TARGET_LIMIT': return tr('Ese dominio ya recibió muchas consultas. Espera un minuto.', 'That domain has already received many queries. Wait a minute.');
    case 'NAME_NOT_FOUND': return tr('El dominio no existe o no tiene direcciones públicas.', 'The domain does not exist or has no public addresses.');
    case 'DNS_FAILED': return tr('El servidor de nombres no pudo responder la consulta.', 'The name server could not answer the query.');
    case 'TIMEOUT': return tr('No hubo respuesta a tiempo.', 'There was no answer in time.');
    case 'REFUSED': return tr('El servidor rechazó la conexión.', 'The server refused the connection.');
    case 'UNREACHABLE': return tr('No se pudo llegar al servidor.', 'The server could not be reached.');
    case 'TLS_FAILED': return tr('No se pudo establecer una conexión segura válida.', 'A valid secure connection could not be established.');
    case 'PROTOCOL_ERROR': return tr('El servidor respondió algo que no es HTTP válido.', 'The server sent something that is not valid HTTP.');
    case 'REDIRECT_BLOCKED': return tr('El sitio envía a un destino que no se puede consultar de forma segura.', 'The site redirects to a target that cannot be queried safely.');
    case 'REDIRECT_LIMIT': return tr('El sitio redirige más de 3 veces.', 'The site redirects more than 3 times.');
    default: return tr('El servicio de red no está disponible en este momento.', 'The network service is not available right now.');
  }
}

/** Same origin only. The query travels in the body so that it never appears in addresses or server logs. */
export async function callNetwork<T extends { observedAtUtc: string }>(path: 'ip' | 'dns' | 'site' | 'tls', body: Record<string, string> | null, signal: AbortSignal, tr: Tr): Promise<ToolResult<T>> {
  const own = new AbortController();
  const stop = () => own.abort();
  const timer = setTimeout(stop, CLIENT_TIMEOUT_MS);
  signal.addEventListener('abort', stop, { once: true });
  try {
    const response = await fetch(`/api/v1/network/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      signal: own.signal,
    });
    const data = (await response.json()) as Record<string, unknown> | null;
    if (response.ok && typeof data?.observedAtUtc === 'string') return ok(data as unknown as T);
    const code = typeof data?.code === 'string' ? data.code : 'UNAVAILABLE';
    return fail(code, failureText(code, tr));
  } catch {
    // Offline, a proxy page instead of JSON, or our own time limit
    const code = own.signal.aborted ? 'TIMEOUT' : 'UNAVAILABLE';
    return fail(code, failureText(code, tr));
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
  }
}

/** Accepts a pasted address and keeps only its host, so paths and tokens are never sent */
export function hostFrom(text: string): string {
  const value = text.trim();
  if (!value.includes('://')) return value;
  try {
    return new URL(value).hostname;
  } catch {
    return value;
  }
}

/** Adds https:// when missing. Returns null for addresses with a user or password, which must not leave the browser. */
export function siteUrl(text: string): string | null {
  const value = text.trim();
  const full = /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(full);
    if (url.username || url.password || !/^https?:$/.test(url.protocol)) return null;
    url.hash = '';
    return url.href;
  } catch {
    return null;
  }
}
