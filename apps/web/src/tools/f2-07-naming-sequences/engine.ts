import { fail, ok, type ToolResult } from '@/core/contracts';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { guardText, splitLines } from '@/tools/f2-05-text-operations/engine';

export type NamingStyle = 'camel' | 'pascal' | 'snake' | 'kebab' | 'constant';

export function splitWords(raw: string): string[] {
  return raw
    .replace(/(\p{Ll}|\p{N})(\p{Lu})/gu, '$1 $2')
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}
const capital = (w: string) => {
  const [first = '', ...rest] = [...w.toLowerCase()];
  return first.toUpperCase() + rest.join('');
};
export function convertName(raw: string, style: NamingStyle, ascii = false): string {
  const src = ascii ? raw.normalize('NFD').replace(/\p{Mn}/gu, '') : raw;
  const words = splitWords(src);
  if (style === 'pascal') return words.map(capital).join('');
  if (style === 'camel') return words.map((w, i) => (i === 0 ? w.toLowerCase() : capital(w))).join('');
  if (style === 'snake') return words.map((w) => w.toLowerCase()).join('_');
  if (style === 'kebab') return words.map((w) => w.toLowerCase()).join('-');
  return words.map((w) => w.toUpperCase()).join('_');
}

export function convertNames(text: string, ascii: boolean, tr: Tr = ES): ToolResult<string[][]> {
  const bad = guardText(text, tr);
  if (bad) return bad;
  const styles: NamingStyle[] = ['camel', 'pascal', 'snake', 'kebab', 'constant'];
  return ok(splitLines(text).filter((l) => l.trim()).map((l) => [l.trim(), ...styles.map((s) => convertName(l, s, ascii))]));
}

export const MAX_SEQUENCE = 100_000;

export function generateSequence(
  o: { start: number; end: number; step: number; padding: number; prefix: string; suffix: string },
  tr: Tr = ES
): ToolResult<string[]> {
  if (![o.start, o.end, o.step].every(Number.isSafeInteger)) return fail('INTEGER', tr('Inicio, fin y paso deben ser enteros.', 'Start, end and step must be integers.'));
  if (o.step === 0) return fail('STEP', tr('El paso no puede ser 0.', 'Step cannot be 0.'));
  if ((o.end - o.start) * o.step < 0) return fail('DIRECTION', tr('Con ese paso nunca se llega al final.', 'That step never reaches the end.'));
  if (!Number.isInteger(o.padding) || o.padding < 0 || o.padding > 30) return fail('PADDING', tr('Los dígitos deben estar entre 0 y 30.', 'Digits must be between 0 and 30.'));
  const count = Math.floor((o.end - o.start) / o.step) + 1;
  if (count > MAX_SEQUENCE) return fail('LIMIT', tr(`Máximo ${MAX_SEQUENCE} elementos.`, `At most ${MAX_SEQUENCE} items.`));
  return ok(
    Array.from({ length: count }, (_, i) => {
      const n = o.start + i * o.step;
      return `${o.prefix}${n < 0 ? '-' : ''}${String(Math.abs(n)).padStart(o.padding, '0')}${o.suffix}`;
    })
  );
}
