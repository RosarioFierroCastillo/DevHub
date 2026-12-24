import { defineSchemaTool, mapResult, type FieldDef } from '@/core/schema/schemaTool';
import { OPERATIONS } from './operations';

const NAMES = { bash: 'Bash', powershell: 'PowerShell', cmd: 'CMD' };
const fields: FieldDef[] = OPERATIONS.flatMap((op) => {
  const showIf: FieldDef['showIf'] = (v) => v.str('op') === op.id;
  return [
    ...op.params.map((x): FieldDef => ({ key: `${op.id}.${x.key}`, kind: 'text', label: x.optional ? [`${x.label[0]} (opcional)`, `${x.label[1]} (optional)`] : x.label, placeholder: x.example, showIf })),
    ...(op.flags ?? []).map((x): FieldDef => ({ key: `${op.id}.${x.key}`, kind: 'checkbox', label: x.label, default: x.default, showIf })),
  ];
});

export const f310Tool = defineSchemaTool({
  id: 'F3-10', slug: 'constructor-comandos', category: 'ops-diagnostics', phase: 3,
  title: ['Constructor de comandos', 'Command builder'],
  description: ['Arma comandos de Bash, PowerShell y CMD con un formulario. Nunca los ejecuta.', 'Builds Bash, PowerShell and CMD commands from a form. It never runs them.'],
  keywords: ['comando', 'bash', 'linux', 'powershell', 'cmd', 'find', 'grep', 'rsync', 'ssh', 'tar', 'robocopy'],
  icon: 'SquareTerminal', fileName: 'comando.txt',
  fields: [
    { key: 'op', kind: 'select', label: ['Operación', 'Operation'], options: OPERATIONS.map((o) => [o.id, [`${NAMES[o.shell]}: ${o.title[0]}`, `${NAMES[o.shell]}: ${o.title[1]}`]] as const) },
    { key: 'multiline', kind: 'checkbox', label: ['Dividir en varias líneas', 'Split into several lines'] },
    ...fields,
  ],
  sample: () => ({ op: 'find', 'find.dir': '/var/log', 'find.name': '*.log', 'find.days': '30' }),
  run: async (v, { tr }) => {
    const op = OPERATIONS.find((o) => o.id === v.str('op'));
    const pick = <T>(keys: string[], read: (k: string) => T) => Object.fromEntries(keys.map((k) => [k, read(`${op?.id}.${k}`)]));
    // Nothing typed yet: wait instead of showing an error
    if (op && op.params.every((x) => !v.str(`${op.id}.${x.key}`))) return { ok: true, data: {}, warnings: [] };
    const { buildAdvanced } = await import('./engine');
    return mapResult(buildAdvanced(v.str('op'), pick(op?.params.map((x) => x.key) ?? [], (k) => v.str(k)), pick(op?.flags?.map((x) => x.key) ?? [], (k) => v.bool(k)), v.bool('multiline'), tr), (text) => ({ text }));
  },
});
