import { fail, ok, type ToolResult } from '@/core/contracts';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { guardText, splitLines } from '@/tools/f2-05-text-operations/engine';
import { findPatterns } from '@/tools/f2-06-text-patterns/engine';
import { parseIp } from '@/tools/f2-16-network-local/engine';

export type SensitiveKind = 'secret' | 'field' | 'term' | 'email' | 'card' | 'mxid' | 'ip' | 'phone' | 'url';
export type MaskStyle = 'numbered' | 'label' | 'partial';

export interface AnonymizeOptions {
  kinds: SensitiveKind[];
  /** Names whose values are hidden in key=value, key: value, JSON and XML */
  fields: string[];
  terms: string[];
  style: MaskStyle;
}
export interface Replacement {
  kind: SensitiveKind;
  line: number;
  original: string;
  replacement: string;
}

interface Span {
  start: number;
  end: number;
  kind: SensitiveKind;
}

const LABEL: Record<SensitiveKind, string> = { secret: 'SECRETO', field: 'CAMPO', term: 'TEXTO', email: 'EMAIL', card: 'TARJETA', mxid: 'ID', ip: 'IP', phone: 'TEL', url: 'URL' };
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function luhn(digits: string): boolean {
  let sum = 0;
  [...digits].reverse().forEach((c, i) => {
    const n = Number(c) * (i % 2 ? 2 : 1);
    sum += n > 9 ? n - 9 : n;
  });
  return sum % 10 === 0;
}

function collect(line: string, o: AnonymizeOptions): Span[] {
  const spans: Span[] = [];
  const add = (kind: SensitiveKind, start: number, value: string) => value && spans.push({ kind, start, end: start + value.length });
  const scan = (kind: SensitiveKind, re: RegExp, accept: (m: RegExpMatchArray) => boolean = () => true) => {
    for (const m of line.matchAll(re)) if (accept(m)) add(kind, m.index + m[0].length - (m[1] ?? m[0]).length, m[1] ?? m[0]);
  };
  const has = (k: SensitiveKind) => o.kinds.includes(k);
  if (has('secret')) {
    scan('secret', /\bBearer\s+([A-Za-z0-9._~+/=-]{8,})/gi);
    scan('secret', /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g);
    scan('secret', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b|\bgh[pousr]_[A-Za-z0-9]{30,}\b/g);
    // Password inside a URL: scheme://user:password@host
    for (const m of line.matchAll(/\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:([^\s/@]+)@/gi)) add('secret', m.index + m[0].length - 1 - m[1]!.length, m[1]!);
  }
  if (o.fields.length > 0) {
    const names = o.fields.map(escapeRegex).join('|');
    scan('field', new RegExp(`(?<![\\w-])["']?(?:${names})["']?\\s*[:=]\\s*"((?:[^"\\\\]|\\\\.)*)`, 'gi'));
    scan('field', new RegExp(`(?<![\\w-])["']?(?:${names})["']?\\s*[:=]\\s*'([^']*)`, 'gi'));
    scan('field', new RegExp(`(?<![\\w-])["']?(?:${names})["']?\\s*[:=]\\s*([^\\s"',;&}\\]]+)`, 'gi'));
    scan('field', new RegExp(`<(?:\\w+:)?(?:${names})(?:\\s[^<>]*)?>([^<]+)`, 'gi'));
  }
  if (o.terms.length > 0) scan('term', new RegExp(`(?<![\\p{L}\\p{N}_])(?:${o.terms.map(escapeRegex).join('|')})(?![\\p{L}\\p{N}_])`, 'giu'));
  if (has('card')) scan('card', /(?<![\w.-])\d(?:[ -]?\d){12,18}(?![\w-])/g, (m) => luhn(m[0].replace(/\D/g, '')));
  // Mexican CURP and RFC
  if (has('mxid')) scan('mxid', /(?<![\w&])(?:[A-Z]{4}\d{6}[HMX][A-Z]{5}[A-Z\d]\d|[A-ZÑ&]{3,4}\d{6}[A-Z\d]{3})(?![\w])/g);
  if (has('ip')) scan('ip', /(?<![\w:.])(?:[0-9a-f]{0,4}:){2,7}(?:[0-9a-f]{0,4}|\d{1,3}(?:\.\d{1,3}){3})(?![\w:])/gi, (m) => /[0-9a-f]{2}/i.test(m[0]) && parseIp(m[0]) !== null);
  // Values come from the shared detector in left-to-right order per kind
  const shared = (['email', 'ipv4', 'phone', 'url'] as const).filter((k) => has(k === 'ipv4' ? 'ip' : k));
  const from: Record<string, number> = {};
  for (const m of shared.length ? findPatterns(line, shared) : []) {
    const at = line.indexOf(m.value, from[m.kind] ?? 0);
    from[m.kind] = at + m.value.length;
    add(m.kind === 'ipv4' ? 'ip' : (m.kind as SensitiveKind), at, m.value);
  }
  return spans;
}

function partial(value: string, kind: SensitiveKind): string {
  if (['secret', 'field', 'term'].includes(kind)) return '****';
  if (kind === 'email') return `${value[0]}***@${value.slice(value.indexOf('@') + 1).replace(/^[^.]+/, '***')}`;
  if (kind === 'ip' && value.includes('.') && !value.includes(':')) return `${value.split('.').slice(0, 2).join('.')}.x.x`;
  if (kind === 'card' || kind === 'phone') {
    const total = value.replace(/\D/g, '').length;
    let seen = 0;
    return value.replace(/\d/g, (d) => (++seen > total - 4 ? d : '*'));
  }
  return `${value.slice(0, 2)}****`;
}

export function anonymize(text: string, o: AnonymizeOptions, tr: Tr = ES): ToolResult<{ text: string; replacements: Replacement[] }> {
  const bad = guardText(text, tr);
  if (bad) return bad;
  if (o.kinds.length + o.fields.length + o.terms.length === 0) return fail('RULES', tr('Elige al menos un tipo de dato.', 'Choose at least one data type.'));
  if (o.fields.length + o.terms.length > 200) return fail('RULES', tr('Máximo 200 campos y textos.', 'At most 200 fields and terms.'));
  const priority = Object.keys(LABEL) as SensitiveKind[];
  const known = new Map<string, string>();
  const counters: Partial<Record<SensitiveKind, number>> = {};
  const replacements: Replacement[] = [];
  const lines = splitLines(text).map((line, n) => {
    // Rules listed first win; a span that touches an accepted one only keeps its uncovered part
    const taken: Span[] = [];
    for (const s of collect(line, o).sort((a, b) => priority.indexOf(a.kind) - priority.indexOf(b.kind) || a.start - b.start)) {
      let pieces = [s];
      for (const t of taken) {
        pieces = pieces.flatMap((p) => (p.end <= t.start || p.start >= t.end ? [p] : [{ ...p, end: Math.min(p.end, t.start) }, { ...p, start: Math.max(p.start, t.end) }].filter((x) => x.end > x.start)));
      }
      taken.push(...pieces);
    }
    let out = '';
    let at = 0;
    for (const s of taken.sort((a, b) => a.start - b.start)) {
      const original = line.slice(s.start, s.end);
      const key = `${s.kind}\0${original.toLowerCase()}`;
      let replacement = o.style === 'label' ? `[${LABEL[s.kind]}]` : o.style === 'partial' ? partial(original, s.kind) : known.get(key);
      if (replacement === undefined) {
        counters[s.kind] = (counters[s.kind] ?? 0) + 1;
        replacement = `[${LABEL[s.kind]}_${counters[s.kind]}]`;
        known.set(key, replacement);
      }
      out += line.slice(at, s.start) + replacement;
      at = s.end;
      replacements.push({ kind: s.kind, line: n + 1, original, replacement });
    }
    return out + line.slice(at);
  });
  return ok({ text: lines.join('\n'), replacements }, [
    tr('Revisa el resultado antes de compartirlo: las reglas no detectan todos los datos sensibles, como nombres o direcciones.', 'Review the result before sharing: the rules do not detect all sensitive data, such as names or addresses.'),
    ...(o.style === 'partial' ? [tr('El enmascarado parcial conserva parte de los datos.', 'Partial masking keeps part of the data.')] : []),
  ]);
}

export interface CleanLogOptions {
  ansi: boolean;
  blank: boolean;
  repeated: boolean;
  timestamps: boolean;
  dropLevels: string[];
}

export function cleanLog(text: string, o: CleanLogOptions, tr: Tr = ES): ToolResult<{ text: string; before: number; after: number }> {
  const bad = guardText(text, tr);
  if (bad) return bad;
  const source = splitLines(text);
  const drop = o.dropLevels.length > 0 ? new RegExp(`(?<![\\w])(?:${o.dropLevels.map(escapeRegex).join('|')})(?![\\w])`) : null;
  const out: Array<{ line: string; count: number }> = [];
  for (let line of source) {
    if (o.ansi) {
      // eslint-disable-next-line no-control-regex
      line = line.replace(/\u001b(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007\u001b]*(?:\u0007|\u001b\\)|[@-Z\\-_])/g, '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');
    }
    // Only the beginning is checked so a message that mentions a level is kept
    if (drop?.test(line.slice(0, 80))) continue;
    if (o.timestamps) line = line.replace(/^\s*\[?(?:\d{4}[-/]\d{2}[-/]\d{2}[T ])?\d{2}:\d{2}:\d{2}(?:[.,]\d{1,9})?(?:Z|\s?[+-]\d{2}:?\d{2})?\]?\s*/, '');
    if (o.blank && !line.trim()) continue;
    const last = out[out.length - 1];
    if (o.repeated && last?.line === line) last.count++;
    else out.push({ line, count: 1 });
  }
  return ok({ text: out.map((x) => (x.count > 1 ? `${x.line}  (x${x.count})` : x.line)).join('\n'), before: source.length, after: out.length });
}
