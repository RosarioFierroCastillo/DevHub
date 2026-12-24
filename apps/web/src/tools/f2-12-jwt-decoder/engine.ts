import { fail, ok, type ToolResult } from '@/core/contracts';
import { isJsonObject, parseJsonInput, type JsonValue } from '@/core/jsonInput';
import { ES, type Tr } from '@/core/schema/schemaTool';

export interface JwtInfo {
  header: string;
  payload: string;
  algorithm: string;
  signatureBytes: number;
  times: Array<{ claim: 'iat' | 'nbf' | 'exp'; iso: string }>;
  status: 'expired' | 'not-yet' | 'in-window' | 'no-dates';
}

export function decodeBase64Url(part: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(part) || part.length % 4 === 1) return null;
  const bin = atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** Decodes only. The signature is never verified, whatever the header declares. */
export function decodeJwt(raw: string, nowMs: number, tr: Tr = ES): ToolResult<JwtInfo> {
  const token = raw.trim().replace(/^Bearer\s+/i, '');
  if (!token) return fail('EMPTY', tr('Pega un token.', 'Paste a token.'));
  if (token.length > 100_000) return fail('SIZE', tr('El token es demasiado largo.', 'The token is too long.'));
  const parts = token.split('.');
  if (parts.length === 5) return fail('JWE', tr('Es un token cifrado (JWE); su contenido no se puede leer sin la llave.', 'This is an encrypted token (JWE); its content cannot be read without the key.'));
  if (parts.length !== 3) return fail('SHAPE', tr('Un JWT tiene tres partes separadas por puntos.', 'A JWT has three dot-separated parts.'));
  const decoded: Array<{ [k: string]: JsonValue }> = [];
  for (const [i, name] of ['header', 'payload'].entries()) {
    const bytes = decodeBase64Url(parts[i]!);
    if (!bytes) return fail('BASE64', tr(`La parte ${name} no es Base64URL válido.`, `The ${name} part is not valid Base64URL.`));
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      return fail('UTF8', tr(`La parte ${name} no es texto UTF-8.`, `The ${name} part is not UTF-8 text.`));
    }
    const json = parseJsonInput(text, false);
    if (!json.ok || !isJsonObject(json.data)) return fail('JSON', tr(`La parte ${name} no es un objeto JSON válido.`, `The ${name} part is not a valid JSON object.`));
    decoded.push(json.data);
  }
  const signature = decodeBase64Url(parts[2]!);
  if (!signature) return fail('BASE64', tr('La firma no es Base64URL válido.', 'The signature is not valid Base64URL.'));
  const [header, payload] = decoded as [{ [k: string]: JsonValue }, { [k: string]: JsonValue }];
  const warnings = [tr('Firma NO verificada: cualquiera puede haber creado o modificado este contenido.', 'Signature NOT verified: anyone could have created or modified this content.')];
  const times: JwtInfo['times'] = [];
  const ms: Partial<Record<'iat' | 'nbf' | 'exp', number>> = {};
  for (const claim of ['iat', 'nbf', 'exp'] as const) {
    const v = payload[claim];
    if (v === undefined) continue;
    if (typeof v !== 'number' || Math.abs(v) > 8.64e12) {
      warnings.push(tr(`'${claim}' no es una fecha numérica válida.`, `'${claim}' is not a valid numeric date.`));
      continue;
    }
    ms[claim] = v * 1000;
    times.push({ claim, iso: new Date(v * 1000).toISOString() });
  }
  if (typeof header.alg !== 'string') warnings.push(tr("El encabezado no indica 'alg'.", "The header has no 'alg'."));
  else if (header.alg.toLowerCase() === 'none') warnings.push(tr("Usa alg 'none': no tiene firma.", "Uses alg 'none': it has no signature."));
  const status = ms.exp !== undefined && nowMs >= ms.exp ? 'expired' : ms.nbf !== undefined && nowMs < ms.nbf ? 'not-yet' : ms.exp === undefined && ms.nbf === undefined ? 'no-dates' : 'in-window';
  return ok({ header: JSON.stringify(header, null, 2), payload: JSON.stringify(payload, null, 2), algorithm: typeof header.alg === 'string' ? header.alg : '—', signatureBytes: signature.length, times, status }, warnings);
}
