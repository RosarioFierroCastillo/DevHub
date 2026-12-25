import type { SupportedLocale } from '@/core/contracts';

const BUILTIN: Record<number, string> = {
  1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 5: '$#,##0;-$#,##0', 6: '$#,##0;-$#,##0', 7: '$#,##0.00;-$#,##0.00', 8: '$#,##0.00;-$#,##0.00', 9: '0%', 10: '0.00%', 11: '0.00E+00', 12: '# ?/?', 13: '# ??/??',
  15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM', 20: 'h:mm', 21: 'h:mm:ss', 37: '#,##0;-#,##0', 38: '#,##0;-#,##0', 39: '#,##0.00;-#,##0.00', 40: '#,##0.00;-#,##0.00',
  41: '#,##0;-#,##0;"-"', 42: '$#,##0;-$#,##0;"-"', 43: '#,##0.00;-#,##0.00;"-"', 44: '$#,##0.00;-$#,##0.00;"-"', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss.0', 48: '##0.0E+0', 49: '@',
};
export function builtinFormat(id: number, locale: SupportedLocale): string {
  if (id === 14) return locale === 'en' ? 'm/d/yyyy' : 'dd/mm/yyyy';
  if (id === 22) return locale === 'en' ? 'm/d/yyyy h:mm' : 'dd/mm/yyyy h:mm';
  return BUILTIN[id] ?? 'General';
}

type Token = { kind: 'text' | 'code' | 'fill'; value: string };
/** Separates literal text from the codes that Excel replaces */
function tokens(section: string): { list: Token[]; condition?: [string, number]; color?: string } {
  const list: Token[] = [];
  let condition: [string, number] | undefined;
  let color: string | undefined;
  for (let i = 0; i < section.length; i++) {
    const c = section[i]!;
    if (c === '"') {
      const end = section.indexOf('"', i + 1);
      list.push({ kind: 'text', value: section.slice(i + 1, end < 0 ? undefined : end) });
      i = end < 0 ? section.length : end;
    } else if (c === '\\' || c === '!') list.push({ kind: 'text', value: section[++i] ?? '' });
    else if (c === '_') {
      i++;
      list.push({ kind: 'text', value: ' ' });
    } else if (c === '*') list.push({ kind: 'fill', value: section[++i] ?? ' ' });
    else if (c === '[') {
      const end = section.indexOf(']', i);
      const inner = section.slice(i + 1, end < 0 ? undefined : end);
      i = end < 0 ? section.length : end;
      const money = /^\$([^-]*)/.exec(inner);
      const test = /^([<>=]+)(-?[\d.]+)$/.exec(inner);
      if (money) list.push({ kind: 'text', value: money[1]! });
      else if (test) condition = [test[1]!, Number(test[2])];
      else if (/^(?:h+|m+|s+)$/i.test(inner)) list.push({ kind: 'code', value: `[${inner.toLowerCase()}]` });
      else color = { red: 'ff0000', rojo: 'ff0000', blue: '0000ff', azul: '0000ff', green: '00ff00', verde: '00ff00' }[inner.toLowerCase()] ?? color;
    } else {
      const m = /^(?:General|AM\/PM|A\/P|y+|m+|d+|h+|s+|a\.?m\.?\/p\.?m\.?|E[+-]|[0#?.,%/@]|[^])/i.exec(section.slice(i))!;
      i += m[0].length - 1;
      const code = /^(?:General|AM\/PM|A\/P|y+|m+|d+|h+|s+|a\.?m\.?\/p\.?m\.?|E[+-]|[0#?.,%/@])$/i.test(m[0]);
      list.push({ kind: code ? 'code' : 'text', value: m[0] });
    }
  }
  return { list, ...(condition ? { condition } : {}), ...(color ? { color } : {}) };
}

/** Splits by ; outside quotes */
function sections(code: string): string[] {
  const out = [''];
  let quoted = false;
  for (let i = 0; i < code.length; i++) {
    const c = code[i]!;
    if (c === '\\' && !quoted) {
      out[out.length - 1] += c + (code[++i] ?? '');
      continue;
    }
    if (c === '"') quoted = !quoted;
    if (c === ';' && !quoted) out.push('');
    else out[out.length - 1] += c;
  }
  return out;
}

export function isDateFormat(code: string): boolean {
  const list = tokens(sections(code)[0] ?? '').list;
  return list.some((t) => t.kind === 'code' && /^(?:\[?[hms]+\]?|y+|d+)$/i.test(t.value)) && !list.some((t) => t.kind === 'code' && /^General$/i.test(t.value));
}

/** Days since 1900 to calendar parts, including Excel's nonexistent 29 February 1900 */
function parts(serial: number, base1904: boolean): Date {
  const days = base1904 ? serial + 1462 : serial;
  return new Date(Math.round((days - (days < 60 ? 25_568 : 25_569)) * 86_400) * 1000);
}

function general(v: number): string {
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e11 || a < 1e-9) {
    const [m, e] = v.toExponential(5).split('e') as [string, string];
    const n = Number(e);
    return `${m.replace(/\.?0+$/, '')}E${n < 0 ? '-' : '+'}${String(Math.abs(n)).padStart(2, '0')}`;
  }
  const whole = Math.trunc(a).toString().length;
  return String(Number(v.toFixed(Math.max(0, 10 - whole))));
}

function dateText(v: number, list: Token[], locale: SupportedLocale, base1904: boolean): string {
  const d = parts(v, base1904);
  const lang = locale === 'en' ? 'en-US' : 'es-MX';
  const word = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(lang, { ...o, timeZone: 'UTC' }).format(d).replace('.', '');
  const half = list.some((t) => /^a/i.test(t.value) && t.kind === 'code');
  const codes = list.map((t, i) => ({ ...t, i }));
  const near = (i: number, step: 1 | -1) => {
    for (let k = i + step; k >= 0 && k < codes.length; k += step) if (codes[k]!.kind === 'code' && /[ymdhs]/i.test(codes[k]!.value)) return codes[k]!.value.toLowerCase();
    return '';
  };
  const pad = (n: number, size: number) => String(n).padStart(size, '0');
  return codes.map((t) => {
    if (t.kind !== 'code') return t.kind === 'text' ? t.value : '';
    const c = t.value.toLowerCase();
    if (/^y+$/.test(c)) return c.length <= 2 ? pad(d.getUTCFullYear() % 100, 2) : String(d.getUTCFullYear());
    if (/^d+$/.test(c)) return c.length <= 2 ? pad(d.getUTCDate(), c.length) : word({ weekday: c.length === 3 ? 'short' : 'long' });
    if (/^m+$/.test(c)) {
      // m means minutes next to hours or seconds
      if (c.length <= 2 && (/h/.test(near(t.i, -1)) || /s/.test(near(t.i, 1)))) return pad(d.getUTCMinutes(), c.length);
      return c.length <= 2 ? pad(d.getUTCMonth() + 1, c.length) : word({ month: c.length === 3 ? 'short' : 'long' });
    }
    if (/^h+$/.test(c)) return pad(half ? d.getUTCHours() % 12 || 12 : d.getUTCHours(), c.length);
    if (/^s+$/.test(c)) return pad(d.getUTCSeconds(), c.length);
    if (c === '[h]' || c === '[hh]') return String(Math.floor(v * 24 + 1e-9));
    if (/^\[m+\]$/.test(c)) return String(Math.floor(v * 1440 + 1e-6));
    if (/^\[s+\]$/.test(c)) return String(Math.round(v * 86_400));
    if (/^a/.test(c)) return d.getUTCHours() < 12 ? 'a. m.' : 'p. m.';
    return c === '0' ? '0' : t.value;
  }).join('').replace(/a\. m\.|p\. m\./, (x) => (locale === 'en' ? (x[0] === 'a' ? 'AM' : 'PM') : x));
}

function numberText(v: number, list: Token[]): string {
  const codes = list.filter((t) => t.kind === 'code').map((t) => t.value);
  if (codes.some((c) => /^general$/i.test(c))) return list.map((t) => (t.kind === 'text' ? t.value : /^general$/i.test(t.value) ? general(v) : '')).join('');
  if (codes.includes('/')) {
    // Fractions: the closest one with up to two digits
    const whole = codes.indexOf('/') > 1 ? Math.trunc(v) : 0;
    const rest = Math.abs(v - whole);
    let best = [0, 1];
    for (let den = 1; den < (codes.slice(codes.indexOf('/')).length > 2 ? 100 : 10); den++) if (Math.abs(rest - Math.round(rest * den) / den) < Math.abs(rest - best[0]! / best[1]!) - 1e-9) best = [Math.round(rest * den), den];
    return best[0] === 0 ? String(Math.round(v)) : `${whole || ''} ${best[0]}/${best[1]}`.trim();
  }
  let x = Math.abs(v) * 100 ** codes.filter((c) => c === '%').length;
  const point = codes.indexOf('.');
  const exp = codes.findIndex((c) => /^E/i.test(c));
  const end = exp >= 0 ? exp : codes.length;
  const digits = (from: number, to: number) => codes.slice(from, to).filter((c) => /[0#?]/.test(c));
  const before = digits(0, point >= 0 ? point : end);
  const after = point >= 0 ? digits(point, end) : [];
  // Commas after the last digit divide by a thousand each
  const lastDigit = codes.reduce((n, c, i) => (/[0#?]/.test(c) ? i : n), -1);
  const firstDigit = codes.findIndex((c) => /[0#?]/.test(c));
  x /= 1000 ** codes.filter((c, i) => c === ',' && i > lastDigit).length;
  const grouped = codes.some((c, i) => c === ',' && i > firstDigit && i < lastDigit);
  let power = 0;
  if (exp >= 0 && x !== 0) {
    power = Math.floor(Math.log10(x) + 1e-12);
    x /= 10 ** power;
  }
  const [int = '0', dec = ''] = (x < 1e21 ? x.toFixed(Math.min(20, after.length)) : String(x)).split('.');
  const least = before.filter((c) => c === '0').length;
  let left = (int === '0' && least === 0 ? '' : int).padStart(least, '0');
  if (grouped) left = left.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  let right = dec;
  for (let i = after.length - 1; i >= 0 && after[i] !== '0' && right.endsWith('0'); i--) right = right.slice(0, -1);
  let wrote = false;
  let inExp = false;
  return list.map((t) => {
    if (t.kind !== 'code') return t.kind === 'text' ? t.value : '';
    if (t.value === '%') return '%';
    if (/^E/i.test(t.value)) {
      inExp = true;
      return `E${power < 0 ? '-' : t.value[1] === '+' ? '+' : ''}${String(Math.abs(power)).padStart(2, '0')}`;
    }
    if (inExp || !/[0#?.,]/.test(t.value) || wrote) return '';
    wrote = true;
    return left + (right || (point >= 0 && after.length === 0) ? `.${right}` : '');
  }).join('');
}

/** Writes a number the way Excel shows it */
export function formatNumber(v: number, code: string, locale: SupportedLocale, base1904 = false): { text: string; color?: string } {
  const all = sections(code).map(tokens);
  let pick = all[0]!;
  let negative = v < 0;
  const holds = ([op, n]: [string, number]) => (op === '>' ? v > n : op === '<' ? v < n : op === '>=' ? v >= n : op === '<=' ? v <= n : op === '=' ? v === n : v !== n);
  if (all.some((s) => s.condition)) pick = all.find((s) => s.condition && holds(s.condition)) ?? all.find((s) => !s.condition) ?? pick;
  else if (v < 0 && all.length > 1) {
    pick = all[1]!;
    negative = false;
  } else if (v === 0 && all.length > 2) pick = all[2]!;
  const isDate = pick.list.some((t) => t.kind === 'code' && /^(?:\[?[hms]+\]?|y+|d+)$/i.test(t.value));
  const text = isDate ? (v < 0 ? '#####' : dateText(v, pick.list, locale, base1904)) : (negative && !pick.list.some((t) => /general/i.test(t.value)) ? '-' : '') + numberText(v, pick.list);
  return { text: /^-[0.,]*$/.test(text) ? text.slice(1) : text, ...(pick.color ? { color: pick.color } : {}) };
}
/** Text cells may also have a format, such as "Folio "@ */
export function formatText(v: string, code: string): string {
  const all = sections(code);
  const own = all.length > 3 ? all[3]! : all.find((s) => /(?<!\\)@/.test(s));
  return own === undefined ? v : tokens(own).list.map((t) => (t.kind === 'text' ? t.value : t.value === '@' ? v : '')).join('');
}
