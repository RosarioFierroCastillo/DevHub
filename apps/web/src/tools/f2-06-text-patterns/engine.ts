import { fail, ok, type ToolResult } from '@/core/contracts';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { guardText, splitLines } from '@/tools/f2-05-text-operations/engine';

export type PatternKind = 'email' | 'ipv4' | 'phone' | 'date' | 'number' | 'url';

const PATTERNS: Record<PatternKind, RegExp> = {
  email: /(?<![\w.+-])[A-Za-z0-9][A-Za-z0-9._%+-]{0,63}@(?:[A-Za-z0-9-]{1,63}\.){1,8}[A-Za-z]{2,24}(?![\w-])/g,
  ipv4: /(?<![\d.])\d{1,3}(?:\.\d{1,3}){3}(?![\d]|\.\d)/g,
  phone: /(?<![\w.-])(?:\+\d{1,3}[ -]?)?(?:\(\d{2,3}\)[ -]?)?\d{2,4}(?:[ -]\d{2,4}){1,3}(?![\w-])|(?<![\w.-])\+?\d{10,13}(?![\w-])/g,
  date: /(?<!\d)(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/-]\d{1,2}[/-]\d{4})(?!\d)/g,
  number: /(?<![\w.])[+-]?\d+(?:,\d{3})*(?:\.\d+)?(?![\w]|\.\d)/g,
  url: /\bhttps?:\/\/[^\s<>"']{1,2000}/gi,
};

function validDate(y: number, m: number, d: number): boolean {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function accept(kind: PatternKind, value: string): boolean {
  if (kind === 'ipv4') return value.split('.').every((p) => Number(p) <= 255);
  if (kind === 'phone') {
    const digits = value.replace(/\D/g, '').length;
    return digits >= 10 && digits <= 15 && !accept('date', value);
  }
  if (kind === 'date') {
    const p = value.split(/[/-]/).map(Number) as [number, number, number];
    if (/^\d{4}-/.test(value)) return validDate(p[0], p[1], p[2]);
    return validDate(p[2], p[1], p[0]) || validDate(p[2], p[0], p[1]);
  }
  return true;
}

export interface PatternMatch {
  kind: PatternKind;
  value: string;
  line: number;
}

export function findPatterns(text: string, kinds: PatternKind[]): PatternMatch[] {
  const out: PatternMatch[] = [];
  splitLines(text).forEach((line, i) => {
    for (const kind of kinds) {
      for (const m of line.matchAll(PATTERNS[kind])) {
        const value = kind === 'url' ? m[0].replace(/[.,;:!?)\]]+$/, '') : m[0];
        if (accept(kind, value)) out.push({ kind, value, line: i + 1 });
      }
    }
  });
  return out;
}

export function extractPatterns(text: string, kinds: PatternKind[], unique: boolean, tr: Tr = ES): ToolResult<PatternMatch[]> {
  const bad = guardText(text, tr);
  if (bad) return bad;
  if (kinds.length === 0) return fail('KIND', tr('Selecciona al menos un tipo de dato.', 'Select at least one data type.'));
  let found = findPatterns(text, kinds);
  if (unique) {
    const seen = new Set<string>();
    found = found.filter((m) => !seen.has(`${m.kind}\0${m.value}`) && seen.add(`${m.kind}\0${m.value}`));
  }
  return ok(found, [tr('Detección por reglas: puede omitir formatos poco comunes o incluir falsos positivos.', 'Rule-based detection: it may miss unusual formats or include false positives.')]);
}

export interface ReplaceResult {
  text: string;
  counts: Array<{ from: string; to: string; count: number }>;
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Applies literal rules top to bottom; each rule sees the output of the previous one */
export function replaceMany(
  text: string,
  rulesText: string,
  o: { caseSensitive: boolean; wholeWord: boolean },
  tr: Tr = ES
): ToolResult<ReplaceResult> {
  const bad = guardText(text, tr);
  if (bad) return bad;
  const counts: ReplaceResult['counts'] = [];
  let out = text;
  for (const [i, line] of splitLines(rulesText).entries()) {
    if (!line.trim()) continue;
    const at = line.indexOf('=>');
    const from = at < 0 ? '' : line.slice(0, at).trim();
    if (!from) return fail('RULE', tr(`Regla ${i + 1}: usa buscar => reemplazo.`, `Rule ${i + 1}: use find => replacement.`));
    const to = line.slice(at + 2).trim();
    const edge = o.wholeWord ? ['(?<![\\p{L}\\p{N}_])', '(?![\\p{L}\\p{N}_])'] : ['', ''];
    const re = new RegExp(edge[0] + escapeRegex(from) + edge[1], o.caseSensitive ? 'gu' : 'giu');
    let count = 0;
    out = out.replace(re, () => {
      count++;
      return to;
    });
    if (out.length > 20_000_000) return fail('LIMIT', tr('El resultado es demasiado grande.', 'The result is too large.'));
    counts.push({ from, to, count });
  }
  if (counts.length === 0) return fail('RULE', tr('Agrega al menos una regla.', 'Add at least one rule.'));
  return ok({ text: out, counts });
}

export interface TextStats {
  characters: number;
  charactersNoSpaces: number;
  words: number;
  uniqueWords: number;
  lines: number;
  nonEmptyLines: number;
  bytes: number;
  top: Array<[string, number]>;
}

export function countText(text: string, tr: Tr = ES): ToolResult<TextStats> {
  const bad = guardText(text, tr);
  if (bad) return bad;
  const words = text.match(/[\p{L}\p{N}]+(?:['’_-][\p{L}\p{N}]+)*/gu) ?? [];
  const freq = new Map<string, number>();
  for (const w of words) freq.set(w.toLowerCase(), (freq.get(w.toLowerCase()) ?? 0) + 1);
  const lines = splitLines(text);
  return ok({
    characters: [...text].length,
    charactersNoSpaces: [...text.replace(/\s/g, '')].length,
    words: words.length,
    uniqueWords: freq.size,
    lines: lines.length,
    nonEmptyLines: lines.filter((l) => l.trim()).length,
    bytes: new TextEncoder().encode(text).length,
    top: [...freq].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 20),
  });
}
