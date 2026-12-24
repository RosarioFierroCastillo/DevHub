import { fail, ok, type ToolResult } from '@/core/contracts';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { containsCmdMetacharacters, escapePowerShellLiteral, hasControlCharacters } from '@/tools/f1-18-command-generator/engine';
import { HTTP_STATUS } from './catalog';
import { COMMANDS } from './commands';

export function searchHttp(query: string): typeof HTTP_STATUS {
  const fold = (s: string) => s.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase();
  const q = fold(query.trim());
  if (!q) return HTTP_STATUS;
  if (/^[1-5]xx$/.test(q)) return HTTP_STATUS.filter(([c]) => String(c)[0] === q[0]);
  return HTTP_STATUS.filter((r) => fold(r.join(' ')).includes(q));
}

export function buildCommand(id: string, raw: { a: string; b: string; n: number }, tr: Tr = ES): ToolResult<string> {
  const t = COMMANDS.find((c) => c.id === id);
  if (!t) return fail('TEMPLATE', tr('Elige un comando.', 'Choose a command.'));
  const args = { a: '', b: '', n: 0 };
  for (const p of t.params) {
    const label = tr(p.label[0], p.label[1]);
    if (p.key === 'n') {
      if (!Number.isInteger(raw.n) || raw.n < p.min! || raw.n > p.max!) return fail('NUMBER', tr(`${label}: usa un entero entre ${p.min} y ${p.max}.`, `${label}: use an integer between ${p.min} and ${p.max}.`));
      args.n = raw.n;
      continue;
    }
    const v = raw[p.key].trim();
    if (!v) return fail('MISSING', tr(`Falta: ${label}.`, `Missing: ${label}.`));
    const invalid =
      hasControlCharacters(v) ||
      (p.kind === 'path' && !/^([A-Za-z]:\\|\\\\[^\\/:*?"<>|]+\\[^\\/:*?"<>|]+)[^/:*?"<>|]*$/.test(v)) ||
      (p.kind === 'host' && !/^(?!-)[A-Za-z0-9.-]{1,253}$|^[0-9A-Fa-f:]*:[0-9A-Fa-f:.]+$/.test(v)) ||
      (p.kind === 'name' && !/^[\p{L}\p{N}_$. -]{1,256}$/u.test(v)) ||
      (t.shell === 'cmd' && containsCmdMetacharacters(v) !== null);
    if (invalid) return fail('INVALID', tr(`${label}: el valor no es válido${p.kind === 'path' ? '. Usa una ruta completa, como C:\\Datos' : ''}.`, `${label}: the value is not valid${p.kind === 'path' ? '. Use a full path, such as C:\\Data' : ''}.`));
    if (t.shell === 'powershell') args[p.key] = escapePowerShellLiteral(v);
    else if (p.kind === 'host') args[p.key] = v;
    else {
      // A backslash right before the closing quote would escape it
      const clean = v.replace(/\\+$/, '');
      args[p.key] = `"${/^[A-Za-z]:$/.test(clean) ? `${clean}\\.` : clean}"`;
    }
  }
  return ok(t.build(args), [...(t.warnings ?? []).map((w) => tr(w[0], w[1])), tr('Solo se genera el texto; revisa el comando antes de ejecutarlo.', 'Only text is generated; review the command before running it.')]);
}
