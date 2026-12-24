import { fail, ok, type ToolResult } from '@/core/contracts';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { parseTabularText } from '@/core/tabular/tabularImporter';
import { markdownTable, nonEmptyLines, toCsv } from '@/core/text/export';

export type CaseFormat = 'markdown' | 'csv' | 'gherkin' | 'criteria';
export interface CaseInput {
  feature: string;
  title: string;
  prefix: string;
  given: string;
  when: string;
  then: string;
  /** Delimited text with headers; each row is one case */
  data: string;
}
export interface CaseOutput {
  text: string;
  count: number;
}

const MAX_CASES = 500;
const PLACEHOLDER = /\{([\p{L}_][\p{L}\p{N}_ .-]{0,60})\}/gu;

export function buildTestCases(i: CaseInput, format: CaseFormat, tr: Tr = ES): ToolResult<CaseOutput> {
  const title = i.title.trim();
  const parts = { given: nonEmptyLines(i.given), when: nonEmptyLines(i.when), then: nonEmptyLines(i.then) };
  if (!title) return fail('TITLE', tr('Escribe el título del caso.', 'Enter the case title.'));
  if (parts.when.length === 0 || parts.then.length === 0) return fail('MISSING', tr('Completa "Cuando" y "Entonces".', 'Fill in "When" and "Then".'));
  if (!/^[\p{L}\p{N}_-]{1,20}$/u.test(i.prefix.trim())) return fail('PREFIX', tr('El prefijo admite letras, números y guiones.', 'The prefix allows letters, numbers and hyphens.'));

  let columns: string[] = [];
  let rows: string[][] = [[]];
  if (i.data.trim()) {
    const table = parseTabularText(i.data, { hasHeader: true });
    if (!table.ok) return fail(table.code, tr('La tabla de datos no es válida. Usa encabezados y una fila por caso.', 'The data table is not valid. Use headers and one row per case.'));
    columns = table.data.columns.map((c) => c.name.trim());
    rows = table.data.rows;
    if (rows.length === 0) return fail('ROWS', tr('La tabla de datos no tiene filas.', 'The data table has no rows.'));
    if (rows.length > MAX_CASES) return fail('LIMIT', tr(`Máximo ${MAX_CASES} casos.`, `At most ${MAX_CASES} cases.`));
  }
  const used = new Set([...[title, ...parts.given, ...parts.when, ...parts.then].join('\n').matchAll(PLACEHOLDER)].map((m) => m[1]!));
  const missing = [...used].filter((u) => !columns.includes(u));
  if (missing.length > 0) return fail('PLACEHOLDER', tr(`Falta esta columna en la tabla de datos: ${missing.join(', ')}.`, `This column is missing from the data table: ${missing.join(', ')}.`));

  const warnings: string[] = [];
  const unused = columns.filter((c) => !used.has(c));
  if (unused.length > 0) warnings.push(tr(`Columnas que ningún texto usa: ${unused.join(', ')}.`, `Columns no text uses: ${unused.join(', ')}.`));
  if (parts.given.length === 0) warnings.push(tr('No se indicaron condiciones previas ("Dado").', 'No preconditions ("Given") were entered.'));
  const seen = new Set(rows.map((r) => JSON.stringify(r)));
  if (seen.size < rows.length) warnings.push(tr(`${rows.length - seen.size} fila(s) repetida(s).`, `${rows.length - seen.size} repeated row(s).`));
  const blanks = rows.filter((r) => columns.some((c, k) => used.has(c) && !r[k]?.trim())).length;
  if (blanks > 0) warnings.push(tr(`${blanks} caso(s) con datos vacíos.`, `${blanks} case(s) with empty data.`));

  const fill = (s: string, row: string[]) => s.replace(PLACEHOLDER, (_, k: string) => row[columns.indexOf(k)] ?? '');
  const id = (n: number) => `${i.prefix.trim()}-${String(n + 1).padStart(3, '0')}`;
  const feature = i.feature.trim();
  const word = { given: tr('Dado', 'Given'), when: tr('Cuando', 'When'), then: tr('Entonces', 'Then'), and: tr('Y', 'And') };
  const join = (lines: string[], row: string[]) => lines.map((l) => fill(l, row));
  let text: string;

  if (format === 'csv') {
    const cell = (lines: string[], row: string[]) => join(lines, row).join('\n');
    text = toCsv([
      ['ID', tr('Función', 'Feature'), tr('Título', 'Title'), tr('Condiciones', 'Preconditions'), tr('Pasos', 'Steps'), tr('Resultado esperado', 'Expected result')],
      ...rows.map((r, n) => [id(n), feature, fill(title, r), cell(parts.given, r), cell(parts.when, r), cell(parts.then, r)]),
    ]);
  } else if (format === 'gherkin') {
    const g = (s: string) => s.replace(PLACEHOLDER, '<$1>');
    const block = (first: string, lines: string[]) => lines.map((l, k) => `    ${k === 0 ? first : word.and} ${g(l)}`);
    const cell = (s: string) => s.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\r?\n/g, '\\n');
    const outline = used.size > 0;
    text = [
      `# language: ${tr('es', 'en')}`,
      `${tr('Característica', 'Feature')}: ${feature || title.replace(PLACEHOLDER, '$1')}`,
      '',
      `  ${outline ? tr('Esquema del escenario', 'Scenario Outline') : tr('Escenario', 'Scenario')}: ${g(title)}`,
      ...block(word.given, parts.given), ...block(word.when, parts.when), ...block(word.then, parts.then),
      ...(outline ? ['', `    ${tr('Ejemplos', 'Examples')}:`, ...[columns, ...rows].map((r) => `      | ${columns.map((_, k) => cell(r[k] ?? '')).join(' | ')} |`)] : []),
    ].join('\n');
    if (!outline && rows.length > 1) warnings.push(tr('Los textos no usan ninguna columna, así que hay un solo escenario.', 'No text uses a column, so there is a single scenario.'));
  } else if (format === 'criteria') {
    const and = tr(' y ', ' and ');
    text = [
      ...(feature ? [`## ${feature}`, ''] : []),
      ...rows.map((r, n) => `- [ ] **${id(n)}** ${fill(title, r)}: ${parts.given.length ? `${word.given} ${join(parts.given, r).join(and)}, ${word.when.toLowerCase()}` : word.when} ${join(parts.when, r).join(and)}, ${word.then.toLowerCase()} ${join(parts.then, r).join(and)}.`),
    ].join('\n');
  } else {
    const list = (lines: string[], row: string[], ordered: boolean) => join(lines, row).map((l, k) => `${ordered ? `${k + 1}.` : '-'} ${l}`);
    text = [
      ...(feature ? [`# ${feature}`, ''] : []),
      markdownTable(['ID', tr('Título', 'Title'), tr('Resultado', 'Result')], rows.map((r, n) => [id(n), fill(title, r), tr('Pendiente', 'Pending')])),
      ...rows.flatMap((r, n) => [
        '', `## ${id(n)}: ${fill(title, r)}`,
        ...(parts.given.length ? ['', `**${tr('Condiciones previas', 'Preconditions')}**`, '', ...list(parts.given, r, false)] : []),
        '', `**${tr('Pasos', 'Steps')}**`, '', ...list(parts.when, r, true),
        '', `**${tr('Resultado esperado', 'Expected result')}**`, '', ...list(parts.then, r, false),
      ]),
    ].join('\n');
  }
  return ok({ text, count: format === 'gherkin' && used.size === 0 ? 1 : rows.length }, warnings);
}
