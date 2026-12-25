import { describe, expect, it } from 'vitest';
import { formatCents, parseCents } from '@/core/text/amount';
import { amountsInWords, computePercent, computeVat, moneyInWords, type Tax, type Withholding, type WordsOptions } from './engine';

describe('Amounts of money', () => {
  it('reads the usual ways to write them and rejects the unclear ones', () => {
    expect(['$1,250.50', '1250.5', ' 1 250.50 MXN', '12', '1,234,567.00', '0.100'].map(parseCents)).toEqual([125050n, 125050n, 125050n, 1200n, 123456700n, 10n]);
    expect(['1.250,50', '1,25', '12,34,567', '1.234', '-5', '', 'abc', '1.2.3'].map(parseCents)).toEqual(Array(8).fill(null));
    expect([formatCents(123456789n), formatCents(-5n)]).toEqual(['$1,234,567.89', '-$0.05']);
  });
});

describe('F2-39 VAT', () => {
  const run = (a: string, side: 'before' | 'total', rate = 16, held: Withholding = 'none'): Tax => { const r = computeVat(a, side, rate, held); if (!r.ok) throw new Error(r.message); return r.data; };
  const list = (t: Tax) => [t.base, t.vat, t.incomeHeld, t.vatHeld, t.total].map(Number);
  it('adds and removes it', () => {
    expect(list(run('1000', 'before'))).toEqual([100000, 16000, 0, 0, 116000]);
    expect(list(run('1160', 'total'))).toEqual([100000, 16000, 0, 0, 116000]);
    expect(list(run('100', 'total'))).toEqual([8621, 1379, 0, 0, 10000]);
    expect(list(run('108', 'total', 8))).toEqual([10000, 800, 0, 0, 10800]);
    expect(list(run('50', 'before', 0))).toEqual([5000, 0, 0, 0, 5000]);
  });
  it('works out the withholdings both ways', () => {
    expect(list(run('10000', 'before', 16, 'fees'))).toEqual([1000000, 160000, 100000, 106667, 953333]);
    expect(list(run('10000', 'before', 16, 'resico'))).toEqual([1000000, 160000, 12500, 106667, 1040833]);
    expect(list(run('9533.33', 'total', 16, 'fees'))).toEqual([1000000, 160000, 100000, 106667, 953333]);
  });
  it('always adds up exactly when there are no withholdings', () => {
    for (let c = 1; c < 3000; c += 7) {
      const t = run((c / 100).toFixed(2), 'total');
      expect(t.base + t.vat).toBe(BigInt(c));
      expect(t.total).toBe(BigInt(c));
    }
  });
  it('explains what is wrong', () => {
    expect(computeVat('1.250,50', 'before', 16, 'none')).toMatchObject({ ok: false, code: 'AMOUNT' });
    expect(computeVat('1', 'before', Number.NaN, 'none')).toMatchObject({ ok: false, code: 'RATE' });
  });
});

describe('F2-39 percentages', () => {
  it('answers each question', () => {
    const get = (...a: Parameters<typeof computePercent>) => { const r = computePercent(...a); if (!r.ok) return r.code; const { result, difference, percent } = r.data; return [result, difference, percent].filter((x) => x !== undefined).map((x) => Math.round(x * 100) / 100); };
    expect(get('discount', 850, 30, 10)).toEqual([535.5, 314.5, 37]);
    expect(get('increase', 200, 5)).toEqual([210, 10]);
    expect(get('of', 200, 15)).toEqual([30]);
    expect(get('share', 45, 60)).toEqual([75]);
    expect(get('change', 80, 60)).toEqual([-25, -20]);
    expect(get('share', 1, 0)).toBe('ZERO');
    expect(get('discount', 1, 130)).toBe('RATE');
    expect(get('of', Number.NaN, 1)).toBe('NUMBER');
  });
});

describe('F2-39 amounts in words', () => {
  const o: WordsOptions = { currency: 'MXN', language: 'es', letters: 'lower', oneThousand: false };
  it.each([
    ['0', 'cero pesos 00/100 M.N.'], ['1', 'un peso 00/100 M.N.'], ['0.05', 'cero pesos 05/100 M.N.'], ['16', 'dieciséis pesos 00/100 M.N.'], ['21', 'veintiún pesos 00/100 M.N.'],
    ['31.5', 'treinta y un pesos 50/100 M.N.'], ['100', 'cien pesos 00/100 M.N.'], ['101', 'ciento un pesos 00/100 M.N.'], ['555', 'quinientos cincuenta y cinco pesos 00/100 M.N.'],
    ['1000', 'mil pesos 00/100 M.N.'], ['1,250', 'mil doscientos cincuenta pesos 00/100 M.N.'], ['21,001.50', 'veintiún mil un pesos 50/100 M.N.'], ['100000', 'cien mil pesos 00/100 M.N.'],
    ['1000000', 'un millón de pesos 00/100 M.N.'], ['1000001', 'un millón un pesos 00/100 M.N.'], ['2,000,000', 'dos millones de pesos 00/100 M.N.'], ['1001000000', 'mil un millones de pesos 00/100 M.N.'],
    ['1000000000000', 'un billón de pesos 00/100 M.N.'], ['701,731,731', 'setecientos un millones setecientos treinta y un mil setecientos treinta y un pesos 00/100 M.N.'],
  ])('%s', (amount, words) => expect(moneyInWords(parseCents(amount)!, o)).toBe(words));
  it('changes the letters, the currency and the language', () => {
    expect(moneyInWords(100000n, { ...o, oneThousand: true, letters: 'first' })).toBe('Un mil pesos 00/100 M.N.');
    expect(moneyInWords(2100n, { ...o, letters: 'upper', currency: 'USD' })).toBe('VEINTIÚN DÓLARES 00/100 USD');
    expect(moneyInWords(123456705n, { ...o, language: 'en', currency: 'USD', letters: 'first' })).toBe('One million two hundred thirty-four thousand five hundred sixty-seven and 05/100 dollars');
  });
  it('writes one line per amount and points to the wrong one', () => {
    expect(amountsInWords('1\n\n 2 ', o)).toMatchObject({ ok: true, data: ['un peso 00/100 M.N.', 'dos pesos 00/100 M.N.'] });
    const bad = amountsInWords('1\n1.250,00', o);
    expect(!bad.ok && bad.message).toContain('1.250,00');
  });
});
