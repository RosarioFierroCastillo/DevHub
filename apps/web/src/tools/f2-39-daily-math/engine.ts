import { fail, ok, type ToolResult } from '@/core/contracts';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { parseCents, share } from '@/core/text/amount';

const badAmount = (text: string, tr: Tr) => fail('AMOUNT', tr(`No se entiende la cantidad '${text.trim().slice(0, 40)}'. Escríbela como 1250.50 o 1,250.50, con máximo dos decimales.`, `The amount '${text.trim().slice(0, 40)}' is not clear. Write it like 1250.50 or 1,250.50, with two decimals at most.`));

// ---- VAT --------------------------------------------------------------------------------------------

export type Withholding = 'none' | 'fees' | 'resico';
export interface Tax {
  /** Before tax */
  base: bigint;
  vat: bigint;
  incomeHeld: bigint;
  vatHeld: bigint;
  total: bigint;
}
/** Withheld income tax, in hundredths of a percent */
const INCOME: Record<Withholding, bigint> = { none: 0n, fees: 1000n, resico: 125n };

export function computeVat(amount: string, side: 'before' | 'total', rate: number, held: Withholding, tr: Tr = ES): ToolResult<Tax> {
  const cents = parseCents(amount);
  if (cents === null) return badAmount(amount, tr);
  if (!(rate >= 0 && rate <= 100)) return fail('RATE', tr('La tasa va de 0 a 100.', 'The rate ranges from 0 to 100.'));
  const points = BigInt(Math.round(rate * 100));
  const income = INCOME[held];
  const build = (base: bigint): Tax => {
    const vat = share(base, points, 10_000n);
    const incomeHeld = share(base, income, 10_000n);
    // Companies withhold two thirds of the VAT
    const vatHeld = held === 'none' ? 0n : share(vat, 2n, 3n);
    return { base, vat, incomeHeld, vatHeld, total: base + vat - incomeHeld - vatHeld };
  };
  if (side === 'before') return ok(build(cents));
  const kept = held === 'none' ? points * 3n : points;
  const guess = share(cents, 30_000n, 30_000n + kept - income * 3n);
  // Rounding each tax can leave the total one cent away: the closest price is used
  const best = [guess, guess - 1n, guess + 1n].filter((b) => b >= 0n).map(build).sort((a, b) => Number(abs(a.total - cents) - abs(b.total - cents)))[0]!;
  if (best.total === cents) return ok(best);
  if (held === 'none') return ok({ ...best, vat: cents - best.base, total: cents });
  return ok(best, [tr('Por el redondeo de centavos no existe un precio que dé exactamente ese total. Se muestra el más cercano.', 'Because of cent rounding, no price gives exactly that total. The closest one is shown.')]);
}
const abs = (n: bigint) => (n < 0n ? -n : n);

// ---- Percentages ------------------------------------------------------------------------------------

export type PercentQuestion = 'discount' | 'of' | 'share' | 'change' | 'increase';
export interface PercentAnswer {
  result: number;
  /** Amount taken off, added or changed */
  difference?: number;
  percent?: number;
}
export function computePercent(q: PercentQuestion, a: number, b: number, second = 0, tr: Tr = ES): ToolResult<PercentAnswer> {
  if (![a, b, second].every((n) => Number.isFinite(n) && Math.abs(n) <= 1e12)) return fail('NUMBER', tr('Escribe las cantidades solo con números.', 'Enter the amounts using numbers only.'));
  switch (q) {
    case 'of': return ok({ result: (a * b) / 100 });
    case 'increase': return ok({ result: a * (1 + b / 100), difference: (a * b) / 100 });
    case 'discount': {
      if (b < 0 || b > 100 || second < 0 || second > 100) return fail('RATE', tr('El descuento va de 0 a 100.', 'The discount ranges from 0 to 100.'));
      const result = a * (1 - b / 100) * (1 - second / 100);
      return ok({ result, difference: a - result, percent: (1 - (1 - b / 100) * (1 - second / 100)) * 100 });
    }
    case 'share': return b === 0 ? fail('ZERO', tr('El total no puede ser cero.', 'The whole cannot be zero.')) : ok({ result: (a / b) * 100 });
    case 'change': return a === 0 ? fail('ZERO', tr('El valor inicial no puede ser cero.', 'The initial value cannot be zero.')) : ok({ result: ((b - a) / Math.abs(a)) * 100, difference: b - a });
  }
}

// ---- Amounts in words -------------------------------------------------------------------------------

const UNITS = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const TENS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const HUNDREDS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];

/** Up to 999, in the short form used before a noun: "un", "veintiún", "treinta y un" */
function hundreds(n: number): string {
  if (n === 100) return 'cien';
  const rest = n % 100;
  const small = rest < 30 ? UNITS[rest]! : `${TENS[Math.floor(rest / 10)]}${rest % 10 ? ` y ${UNITS[rest % 10]}` : ''}`;
  return `${HUNDREDS[Math.floor(n / 100)]} ${small}`.trim().replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un');
}
function thousands(n: number, oneThousand: boolean): string {
  const [high, low] = [Math.floor(n / 1000), n % 1000];
  const head = high === 0 ? '' : high === 1 && !oneThousand ? 'mil' : `${hundreds(high)} mil`;
  return `${head} ${low ? hundreds(low) : ''}`.trim();
}
/** Whole number in Spanish, as said before a noun */
export function spanishWords(n: bigint, oneThousand = false): string {
  if (n === 0n) return 'cero';
  const parts: string[] = [];
  const names: Array<[string, string]> = [['', ''], ['millón', 'millones'], ['billón', 'billones'], ['trillón', 'trillones']];
  for (let i = names.length - 1; i >= 0; i--) {
    const block = Number((n / 10n ** BigInt(i * 6)) % 1_000_000n);
    if (block) parts.push(`${thousands(block, oneThousand)} ${names[i]![block === 1 ? 0 : 1]}`.trim());
  }
  return parts.join(' ');
}

const EN_UNITS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
export function englishWords(n: bigint): string {
  if (n === 0n) return 'zero';
  const names = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion', 'sextillion'];
  const parts: string[] = [];
  for (let i = names.length - 1; i >= 0; i--) {
    const b = Number((n / 1000n ** BigInt(i)) % 1000n);
    if (!b) continue;
    const rest = b % 100;
    const small = rest < 20 ? EN_UNITS[rest]! : `${EN_TENS[Math.floor(rest / 10)]}${rest % 10 ? `-${EN_UNITS[rest % 10]}` : ''}`;
    parts.push(`${b >= 100 ? `${EN_UNITS[Math.floor(b / 100)]} hundred` : ''} ${small} ${names[i]}`.replace(/\s+/g, ' ').trim());
  }
  return parts.join(' ');
}

export type Currency = 'MXN' | 'USD' | 'EUR';
const MONEY: Record<Currency, { es: [string, string, string]; en: [string, string] }> = {
  MXN: { es: ['peso', 'pesos', 'M.N.'], en: ['Mexican peso', 'Mexican pesos'] },
  USD: { es: ['dólar', 'dólares', 'USD'], en: ['dollar', 'dollars'] },
  EUR: { es: ['euro', 'euros', 'EUR'], en: ['euro', 'euros'] },
};
export interface WordsOptions {
  currency: Currency;
  language: 'es' | 'en';
  letters: 'first' | 'upper' | 'lower';
  /** "un mil" instead of "mil", as some banks ask for */
  oneThousand: boolean;
}
export function moneyInWords(cents: bigint, o: WordsOptions): string {
  const [whole, rest] = [cents / 100n, String(cents % 100n).padStart(2, '0')];
  const money = MONEY[o.currency];
  let text: string;
  if (o.language === 'en') text = `${englishWords(whole)} and ${rest}/100 ${money.en[whole === 1n ? 0 : 1]}`;
  else {
    const words = spanishWords(whole, o.oneThousand);
    text = `${words}${/ll[oó]n(es)?$/.test(words) ? ' de' : ''} ${money.es[whole === 1n ? 0 : 1]} ${rest}/100 `;
  }
  text = o.letters === 'upper' ? text.toUpperCase() : o.letters === 'first' ? text[0]!.toUpperCase() + text.slice(1) : text;
  return o.language === 'en' ? text : text + money.es[2];
}

export function amountsInWords(text: string, o: WordsOptions, tr: Tr = ES): ToolResult<string[]> {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length > 5000) return fail('LINES', tr('Escribe hasta 5,000 cantidades.', 'Enter up to 5,000 amounts.'));
  const out: string[] = [];
  for (const line of lines) {
    const cents = parseCents(line);
    if (cents === null) return badAmount(line, tr);
    if (cents >= 10n ** 23n) return fail('LARGE', tr('Esa cantidad es demasiado grande.', 'That amount is too large.'));
    out.push(moneyInWords(cents, o));
  }
  return ok(out);
}
