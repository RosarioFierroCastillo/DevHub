import { fail, ok, type ToolResult } from '@/core/contracts';
import { checkTextSizeLimit } from '@/core/limits';
import { ES, type Tr } from '@/core/schema/schemaTool';

export type SortMode = 'text' | 'numeric' | 'natural' | 'length';

export function splitLines(text: string): string[] {
  return text.split(/\r\n|\n|\r/);
}

/** Interprets \n, \t, \r and \\ typed in a single-line field */
export function unescapeDelimiter(raw: string): string {
  return raw.replace(/\\([ntr\\])/g, (_, c: string) => ({ n: '\n', t: '\t', r: '\r', '\\': '\\' })[c] ?? c);
}

export function guardText(text: string, tr: Tr = ES): ToolResult<never> | null {
  if (text.length === 0) return fail('EMPTY', tr('Introduce un texto.', 'Enter some text.'));
  if (!checkTextSizeLimit(text).allowed) return fail('SIZE', tr('El texto supera 2 MiB.', 'Text exceeds 2 MiB.'));
  return null;
}

export function sortLines(
  text: string,
  o: { mode: SortMode; descending: boolean; caseSensitive: boolean; locale: string },
  tr: Tr = ES
): ToolResult<string> {
  const bad = guardText(text, tr);
  if (bad) return bad;
  const lines = splitLines(text);
  const collator = new Intl.Collator(o.locale, { numeric: o.mode === 'natural', sensitivity: o.caseSensitive ? 'variant' : 'accent' });
  const warnings: string[] = [];
  const num = (s: string) => (/^\s*[+-]?\d+(\.\d+)?\s*$/.test(s) ? Number(s) : null);
  if (o.mode === 'numeric') {
    const skipped = lines.filter((l) => num(l) === null).length;
    if (skipped > 0) warnings.push(tr(`${skipped} línea(s) no numéricas quedaron al final en su orden original.`, `${skipped} non-numeric line(s) were kept last in original order.`));
  }
  const dir = o.descending ? -1 : 1;
  const sorted = [...lines].sort((a, b) => {
    if (o.mode === 'numeric') {
      const x = num(a);
      const y = num(b);
      if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
      return (x - y) * dir;
    }
    if (o.mode === 'length') return ([...a].length - [...b].length) * dir;
    return collator.compare(a, b) * dir;
  });
  return ok(sorted.join('\n'), warnings);
}

export function joinLines(
  text: string,
  o: { delimiter: string; prefix: string; suffix: string; skipEmpty: boolean },
  tr: Tr = ES
): ToolResult<string> {
  const bad = guardText(text, tr);
  if (bad) return bad;
  const lines = splitLines(text).filter((l) => !o.skipEmpty || l.trim().length > 0);
  return ok(lines.map((l) => o.prefix + l + o.suffix).join(unescapeDelimiter(o.delimiter)));
}

export function splitText(
  text: string,
  o: { delimiter: string; trim: boolean; skipEmpty: boolean },
  tr: Tr = ES
): ToolResult<string> {
  const bad = guardText(text, tr);
  if (bad) return bad;
  const delimiter = unescapeDelimiter(o.delimiter);
  if (!delimiter) return fail('DELIMITER', tr('Indica un separador.', 'Enter a delimiter.'));
  let parts = splitLines(text).flatMap((l) => l.split(delimiter));
  if (delimiter.includes('\n')) parts = text.split(delimiter);
  if (o.trim) parts = parts.map((p) => p.trim());
  if (o.skipEmpty) parts = parts.filter((p) => p.length > 0);
  return ok(parts.join('\n'));
}

export interface CleanOptions {
  trimLines: boolean;
  collapseSpaces: boolean;
  removeEmptyLines: boolean;
  removeInvisible: boolean;
  removeAccents: boolean;
}

export function cleanText(text: string, o: CleanOptions, tr: Tr = ES): ToolResult<string> {
  const bad = guardText(text, tr);
  if (bad) return bad;
  let out = text;
  if (o.removeInvisible) {
    // Zero-width joiner is preserved because emoji sequences depend on it
    out = out
      .replace(/\r\n?/g, '\n')
      .replace(/[\u200B\u200C\u2060\uFEFF\u00AD]/g, '')
      .replace(/[\u00A0\u2007\u202F]/g, ' ')
      .replace(/[^\P{Cc}\n\t]/gu, '');
  }
  if (o.removeAccents) {
    // ñ/Ñ is a distinct letter in Spanish, not an accented n
    out = out.replace(/[^ñÑ]+/g, (s) => s.normalize('NFD').replace(/n\u0303/g, 'ñ').replace(/N\u0303/g, 'Ñ').replace(/\p{Mn}/gu, '').normalize('NFC'));
  }
  let lines = splitLines(out);
  if (o.collapseSpaces) lines = lines.map((l) => l.replace(/[ \t]+/g, ' '));
  if (o.trimLines) lines = lines.map((l) => l.trim());
  if (o.removeEmptyLines) lines = lines.filter((l) => l.trim().length > 0);
  return ok(lines.join('\n'));
}
