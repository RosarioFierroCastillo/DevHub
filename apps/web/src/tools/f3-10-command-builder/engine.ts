import { fail, ok, type ToolResult } from '@/core/contracts';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { containsCmdMetacharacters, escapePowerShellLiteral, hasControlCharacters } from '@/tools/f1-18-command-generator/engine';
import { OPERATIONS, type BuilderShell, type OpParam } from './operations';

export const bashQuote = (s: string): string => (/^[A-Za-z0-9_./:@%+=,-]+$/.test(s) ? s : `'${s.replace(/'/g, `'\\''`)}'`);

const PATH: Record<BuilderShell, RegExp> = {
  bash: /^(?:\/|~\/|\.{1,2}\/)[^\0]*$|^\.{1,2}$/,
  powershell: /^(?:[A-Za-z]:\\|\\\\[^\\/:*?"<>|]+\\[^\\/:*?"<>|]+)[^/:*?"<>|]*$/,
  cmd: /^(?:[A-Za-z]:\\|\\\\[^\\/:*?"<>|]+\\[^\\/:*?"<>|]+)[^/:*?"<>|]*$/,
};

function isValid(v: string, param: OpParam, shell: BuilderShell): boolean {
  switch (param.type) {
    case 'path': return PATH[shell].test(v);
    case 'host': return /^(?!-)[A-Za-z0-9.-]{1,253}$/.test(v);
    case 'user': return /^[A-Za-z_][A-Za-z0-9_.-]{0,63}$/.test(v);
    case 'name': return /^(?!-)[\p{L}\p{N}_.@ /-]{1,200}$/u.test(v);
    case 'glob': return /^[^/\\:"<>|]{1,200}$/.test(v);
    case 'time': return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
    case 'text': return v.length <= 1000;
    case 'url':
      try {
        const u = new URL(v);
        return /^https?:$/.test(u.protocol) && !u.username && !u.password && !/\s/.test(v);
      } catch {
        return false;
      }
    case 'port':
    case 'int': {
      const [min, max] = param.type === 'port' ? [1, 65535] : [param.min ?? 0, param.max ?? 1e9];
      return /^\d{1,9}$/.test(v) && Number(v) >= min && Number(v) <= max;
    }
  }
}

function quote(v: string, param: OpParam, shell: BuilderShell): string {
  if (['int', 'port', 'time', 'host', 'user'].includes(param.type)) return param.type === 'time' ? v : param.type === 'int' || param.type === 'port' ? String(Number(v)) : v;
  if (shell === 'powershell') return escapePowerShellLiteral(v);
  if (shell === 'bash') {
    // Inside quotes the shell would not expand the home folder
    if (v.startsWith('~/')) return v.length === 2 ? '~/' : `~/${bashQuote(v.slice(2))}`;
    return bashQuote(v);
  }
  // A backslash before the closing quote would escape it
  const clean = v.replace(/\\+$/, '');
  return `"${/^[A-Za-z]:$/.test(clean) ? `${clean}\\.` : clean}"`;
}

export function buildAdvanced(id: string, raw: Record<string, string>, flags: Record<string, boolean>, multiline: boolean, tr: Tr = ES): ToolResult<string> {
  const op = OPERATIONS.find((o) => o.id === id);
  if (!op) return fail('OPERATION', tr('Elige una operación.', 'Choose an operation.'));
  const values: Record<string, string> = {};
  for (const param of op.params) {
    const v = (raw[param.key] ?? '').trim();
    const label = tr(...param.label);
    if (!v) {
      if (!param.optional) return fail('MISSING', tr(`Falta: ${label}.`, `Missing: ${label}.`));
      values[param.key] = '';
      continue;
    }
    if (hasControlCharacters(v) || !isValid(v, param, op.shell) || (op.shell === 'cmd' && containsCmdMetacharacters(v) !== null)) {
      return fail('INVALID', tr(`${label}: el valor no es válido. Ejemplo: ${param.example}`, `${label}: the value is not valid. Example: ${param.example}`));
    }
    values[param.key] = quote(v, param, op.shell);
  }
  const parts = op.build(values, flags).filter((x): x is string => Boolean(x));
  // cmd is kept on one line: a caret at the end of a line is fragile when pasted
  const separator = !multiline || op.shell === 'cmd' ? ' ' : op.shell === 'bash' ? ' \\\n  ' : ' `\n  ';
  return ok(parts.join(separator), [...(op.warnings ?? []).map((w) => tr(...w)), tr('Solo se genera el texto; revisa el comando antes de ejecutarlo.', 'Only text is generated; review the command before running it.')]);
}
