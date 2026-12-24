import { fail, ok, type ToolResult } from '@/core/contracts';
import { ES, type Tr } from '@/core/schema/schemaTool';

export type CurlShell = 'bash' | 'powershell5' | 'powershell7' | 'cmd';
export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] as const;

/** Doubles only the backslashes that the Windows argv parser would treat as escapes */
function windowsArg(s: string): string {
  return s.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1');
}

export function quoteForShell(raw: string, shell: CurlShell): string {
  if (shell === 'bash') return `'${raw.replace(/'/g, `'\\''`)}'`;
  // PowerShell 5.1 drops inner quotes when calling native programs; 7.3+ escapes them itself
  if (shell === 'powershell5') return `'${raw.replace(/(\\*)"/g, '$1$1\\"').replace(/'/g, "''")}'`;
  if (shell === 'powershell7') return `'${raw.replace(/'/g, "''")}'`;
  // Every metacharacter gets a caret so cmd never enters its own quoted state
  return `^"${windowsArg(raw).replace(/[^\p{L}\p{N}\s_\-:=+~'/.,?;*\\]/gu, '^$&').replace(/%(?=[\p{L}\p{N}_])/gu, '%^')}^"`;
}

export interface CurlInput {
  url: string;
  method: string;
  headers: string;
  body: string;
  shell: CurlShell;
  followRedirects: boolean;
}

export function generateCurl(i: CurlInput, tr: Tr = ES): ToolResult<string> {
  let url: URL;
  try {
    url = new URL(i.url.trim());
  } catch {
    return fail('URL', tr('La URL no es válida. Incluye http:// o https://.', 'The URL is not valid. Include http:// or https://.'));
  }
  if (!['http:', 'https:'].includes(url.protocol)) return fail('URL', tr('Solo se admiten URL http y https.', 'Only http and https URLs are supported.'));
  if (!(METHODS as readonly string[]).includes(i.method)) return fail('METHOD', tr('Método no admitido.', 'Unsupported method.'));
  const warnings = [tr('El comando no se ejecuta ni se guarda. Revisa que no incluya secretos antes de compartirlo.', 'The command is not executed or stored. Check it has no secrets before sharing.')];
  if (url.username || url.password) warnings.push(tr('La URL incluye credenciales; es más seguro enviarlas de otra forma.', 'The URL includes credentials; it is safer to send them another way.'));

  const args: string[] = [];
  if (i.method === 'HEAD') args.push('--head');
  else args.push(`--request ${i.method}`);
  for (const [n, line] of i.headers.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const m = /^\s*([!#$%&'*+.^_`|~0-9A-Za-z-]+)\s*:\s*(.*?)\s*$/.exec(line);
    // eslint-disable-next-line no-control-regex
    if (!m || /[\u0000-\u0008\u000a-\u001f\u007f]/.test(m[2]!)) return fail('HEADER', tr(`Encabezado no válido en la línea ${n + 1}. Usa Nombre: valor.`, `Invalid header on line ${n + 1}. Use Name: value.`));
    // "Name:" would make curl remove the header; "Name;" sends it empty
    args.push(`--header ${quoteForShell(m[2] ? `${m[1]}: ${m[2]}` : `${m[1]};`, i.shell)}`);
  }
  if (i.body) {
    if (i.body.includes('\0')) return fail('BODY', tr('El cuerpo contiene un carácter nulo.', 'The body contains a null character.'));
    if (i.method === 'HEAD') return fail('BODY', tr('HEAD no admite cuerpo en curl.', 'curl does not allow a body with HEAD.'));
    if (i.shell === 'cmd' && /[\r\n]/.test(i.body)) return fail('BODY', tr('En CMD el cuerpo debe estar en una sola línea. Usa PowerShell o quita los saltos.', 'In CMD the body must be a single line. Use PowerShell or remove line breaks.'));
    if (i.method === 'GET') warnings.push(tr('Un GET con cuerpo no es estándar y algunos servidores lo ignoran.', 'A GET with a body is non-standard and some servers ignore it.'));
    if (!/^\s*content-type\s*:/im.test(i.headers)) warnings.push(tr('Sin Content-Type, curl envía application/x-www-form-urlencoded.', 'Without Content-Type, curl sends application/x-www-form-urlencoded.'));
    args.push(`--data-raw ${quoteForShell(i.body, i.shell)}`);
  }
  if (i.followRedirects) args.push('--location');
  // --globoff: brackets and braces in the URL are literal
  args.push('--globoff', `--url ${quoteForShell(url.href, i.shell)}`);
  const next = i.shell === 'bash' ? ' \\\n  ' : i.shell === 'cmd' ? ' ^\n  ' : ' `\n  ';
  const program = i.shell === 'bash' ? 'curl' : 'curl.exe';
  return ok([program, ...args].join(next), warnings);
}
