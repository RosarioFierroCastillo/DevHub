import { fail, ok, type ToolResult } from '@/core/contracts';
import { ES, type L, type Tr } from '@/core/schema/schemaTool';
import { parseTabularText } from '@/core/tabular/tabularImporter';
import { nonEmptyLines } from '@/core/text/export';

export interface Criterion {
  name: string;
  weight: number;
  lowerIsBetter: boolean;
}
export interface RankedOption {
  position: number;
  name: string;
  /** 0 to 100 */
  score: number;
  values: number[];
  /** Shares its score with another option */
  tied: boolean;
}

const number = (s: string) => (/^[+-]?\d+(?:[.,]\d+)?$/.test(s.trim()) ? Number(s.trim().replace(',', '.')) : Number.NaN);

export function parseCriteria(text: string, tr: Tr = ES): ToolResult<Criterion[]> {
  const out: Criterion[] = [];
  for (const [i, line] of nonEmptyLines(text).entries()) {
    const [name = '', weight = '', direction = ''] = line.split(/[;|\t]/).map((x) => x.trim());
    const w = number(weight.replace(/%$/, ''));
    const lower = /^(?:menor|lower|min)/i.test(direction);
    if (!name || !(w > 0) || w > 1e6 || (direction && !lower && !/^(?:mayor|higher|max)/i.test(direction))) {
      return fail('CRITERIA', tr(`Criterio ${i + 1}: usa "Nombre; peso; mayor" o "Nombre; peso; menor".`, `Criterion ${i + 1}: use "Name; weight; higher" or "Name; weight; lower".`));
    }
    if (out.some((c) => c.name.toLowerCase() === name.toLowerCase())) return fail('DUPLICATE', tr(`El criterio "${name}" está repetido.`, `Criterion "${name}" is repeated.`));
    out.push({ name, weight: w, lowerIsBetter: lower });
  }
  if (out.length === 0) return fail('CRITERIA', tr('Escribe al menos un criterio.', 'Enter at least one criterion.'));
  return out.length > 20 ? fail('LIMIT', tr('Máximo 20 criterios.', 'At most 20 criteria.')) : ok(out);
}

/** Ties: higher contribution in the heaviest criterion, then the next one, then the original order */
export function prioritize(criteriaText: string, optionsText: string, scale: { min: number; max: number }, tr: Tr = ES): ToolResult<{ criteria: Criterion[]; ranking: RankedOption[] }> {
  const criteria = parseCriteria(criteriaText, tr);
  if (!criteria.ok) return criteria;
  const { min, max } = scale;
  if (!(Number.isFinite(min) && Number.isFinite(max) && max > min)) return fail('SCALE', tr('El máximo de la escala debe ser mayor que el mínimo.', 'The scale maximum must be greater than the minimum.'));
  const table = parseTabularText(optionsText, { hasHeader: true });
  if (!table.ok || table.data.rows.length === 0) return fail('OPTIONS', tr('Escribe las opciones como tabla: encabezados y una opción por fila.', 'Enter the options as a table: headers and one option per row.'));
  if (table.data.rows.length > 1000) return fail('LIMIT', tr('Máximo 1,000 opciones.', 'At most 1,000 options.'));
  const headers = table.data.columns.map((c) => c.name.trim().toLowerCase());
  const at = criteria.data.map((c) => headers.indexOf(c.name.toLowerCase(), 1));
  const missing = criteria.data.filter((_, i) => at[i]! < 0);
  if (missing.length) return fail('COLUMNS', tr(`Falta esta columna en las opciones: ${missing.map((c) => c.name).join(', ')}.`, `This column is missing from the options: ${missing.map((c) => c.name).join(', ')}.`));

  const total = criteria.data.reduce((s, c) => s + c.weight, 0);
  const rows: Array<{ name: string; values: number[]; parts: number[]; score: number }> = [];
  for (const [r, row] of table.data.rows.entries()) {
    const name = row[0]?.trim() ?? '';
    if (!name) return fail('NAME', tr(`La opción de la fila ${r + 1} no tiene nombre.`, `The option in row ${r + 1} has no name.`));
    const values = at.map((k) => number(row[k] ?? ''));
    const bad = values.findIndex((v) => !(v >= min && v <= max));
    if (bad >= 0) return fail('VALUE', tr(`${name}: "${criteria.data[bad]!.name}" debe ser un número entre ${min} y ${max}.`, `${name}: "${criteria.data[bad]!.name}" must be a number between ${min} and ${max}.`));
    const parts = values.map((v, i) => (criteria.data[i]!.lowerIsBetter ? max - v : v - min) / (max - min));
    // Rounded so 0.1 + 0.2 style noise never decides a tie
    rows.push({ name, values, parts, score: Math.round(parts.reduce((s, p, i) => s + p * criteria.data[i]!.weight, 0) / total * 1e10) / 1e8 });
  }
  const order = criteria.data.map((_, i) => i).sort((a, b) => criteria.data[b]!.weight - criteria.data[a]!.weight || a - b);
  const sorted = [...rows].sort((a, b) => b.score - a.score || order.map((i) => b.parts[i]! - a.parts[i]!).find((d) => Math.abs(d) > 1e-12) || 0);
  const count = new Map<number, number>();
  for (const r of sorted) count.set(r.score, (count.get(r.score) ?? 0) + 1);
  const ranking = sorted.map((r, i) => ({ position: i + 1, name: r.name, score: r.score, values: r.values, tied: count.get(r.score)! > 1 }));
  const extra = headers.slice(1).filter((_, i) => !at.includes(i + 1));
  return ok({ criteria: criteria.data, ranking }, [
    ...(ranking.some((r) => r.tied) ? [tr('Hay empates (*). Se ordenan por el criterio de mayor peso y, si siguen iguales, por el orden en que los escribiste.', 'There are ties (*). They are ordered by the heaviest criterion and, if still equal, by the order you entered them.')] : []),
    ...(extra.length ? [tr(`Columnas sin criterio, no se usan: ${extra.join(', ')}.`, `Columns without a criterion, not used: ${extra.join(', ')}.`)] : []),
  ]);
}

export const CHECKLISTS: Record<string, { title: L; items: ReadonlyArray<L> }> = {
  deploy: { title: ['Publicar una versión', 'Release a version'], items: [['Pruebas aprobadas', 'Tests passed'], ['Respaldo reciente y verificado', 'Recent, verified backup'], ['Cambios de base de datos probados', 'Database changes tested'], ['Plan para regresar a la versión anterior', 'Plan to return to the previous version'], ['Horario avisado a los usuarios', 'Schedule announced to users'], ['Funciones principales comprobadas después de publicar', 'Main functions checked after release'], ['Registros sin errores nuevos', 'Logs without new errors']] },
  server: { title: ['Preparar un servidor', 'Set up a server'], items: [['Sistema actualizado', 'System updated'], ['Usuarios con permisos mínimos', 'Users with minimum permissions'], ['Firewall con solo los puertos necesarios', 'Firewall with only needed ports'], ['Acceso remoto con llave o doble factor', 'Remote access with key or two factors'], ['Hora sincronizada', 'Time synchronized'], ['Respaldo programado y restauración probada', 'Scheduled backup and tested restore'], ['Alertas de disco, memoria y servicio', 'Disk, memory and service alerts'], ['Configuración documentada', 'Configuration documented']] },
  review: { title: ['Revisar código', 'Review code'], items: [['El cambio resuelve lo solicitado', 'The change solves the request'], ['Los errores se manejan', 'Errors are handled'], ['Sin contraseñas ni datos personales', 'No passwords or personal data'], ['Las consultas usan parámetros', 'Queries use parameters'], ['Hay pruebas del cambio', 'The change has tests'], ['Documentación al día', 'Documentation is current']] },
  incident: { title: ['Atender un incidente', 'Handle an incident'], items: [['Confirmar el alcance', 'Confirm the scope'], ['Nombrar un responsable', 'Name an owner'], ['Avisar a los afectados', 'Notify those affected'], ['Guardar evidencias y registros', 'Keep evidence and logs'], ['Aplicar una solución temporal', 'Apply a temporary fix'], ['Comprobar la recuperación', 'Verify recovery'], ['Documentar la causa y las acciones', 'Document cause and actions']] },
};

export interface ChecklistItem {
  group: string;
  text: string;
  done: boolean;
}

/** "# Group" starts a section; "x " or "[x]" marks a finished item */
export function parseChecklist(text: string, tr: Tr = ES): ToolResult<ChecklistItem[]> {
  const out: ChecklistItem[] = [];
  let group = '';
  for (const line of nonEmptyLines(text)) {
    const head = /^#+\s+(.+)$/.exec(line);
    if (head) {
      group = head[1]!;
      continue;
    }
    const m = /^(?:[-*]\s+)?(?:\[([ xX])\]\s*|([xX])\s+)?(.*)$/.exec(line)!;
    if (m[3]) out.push({ group, text: m[3], done: /x/i.test(m[1] ?? m[2] ?? '') });
  }
  if (out.length === 0) return fail('EMPTY', tr('Escribe al menos un punto.', 'Enter at least one item.'));
  return out.length > 1000 ? fail('LIMIT', tr('Máximo 1,000 puntos.', 'At most 1,000 items.')) : ok(out);
}

export function checklistTemplate(id: string, tr: Tr = ES): string {
  const t = CHECKLISTS[id];
  return t ? [`# ${tr(t.title[0], t.title[1])}`, ...t.items.map(([es, en]) => tr(es, en))].join('\n') : '';
}
