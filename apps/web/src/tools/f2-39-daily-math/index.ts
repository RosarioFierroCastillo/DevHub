import { defineSchemaTool, mapResult, type ToolValues } from '@/core/schema/schemaTool';
import type { Currency, PercentQuestion, Withholding } from './engine';

const asks = (...q: PercentQuestion[]) => (v: ToolValues) => q.includes(v.str('question') as PercentQuestion);

export const f239aTool = defineSchemaTool({
  id: 'F2-39A', slug: 'calculadora-iva', category: 'time-calc', phase: 2,
  title: ['Calculadora de IVA', 'Mexican VAT calculator'],
  description: ['Agrega o quita el IVA, y calcula las retenciones de honorarios y RESICO.', 'Adds or removes VAT, and works out the withholdings for fees and RESICO.'],
  keywords: ['iva', 'impuesto', 'desglosar', 'sin iva', 'mas iva', 'retencion', 'isr', 'honorarios', 'resico', 'vat', 'tax'],
  icon: 'Calculator', required: ['amount'], fileName: 'iva.txt',
  fields: [
    { key: 'amount', kind: 'text', label: ['Cantidad', 'Amount'], placeholder: '1,250.00' },
    { key: 'side', kind: 'select', label: ['Esa cantidad es', 'That amount is'], options: [['before', ['Antes de impuestos', 'Before taxes']], ['total', ['El total a pagar', 'The total to pay']]] },
    { key: 'rate', kind: 'select', label: ['Tasa de IVA', 'VAT rate'], options: [['16', ['16 % (general)', '16% (general)']], ['8', ['8 % (frontera)', '8% (border)']], ['0', ['0 %', '0%']], ['other', ['Otra', 'Other']]] },
    { key: 'other', kind: 'number', label: ['Otra tasa (%)', 'Other rate (%)'], default: '16', showIf: (v) => v.str('rate') === 'other' },
    { key: 'held', kind: 'select', label: ['Retenciones', 'Withholdings'], options: [['none', ['Ninguna', 'None']], ['fees', ['Honorarios o renta a una empresa', 'Fees or rent paid by a company']], ['resico', ['RESICO a una empresa', 'RESICO paid by a company']]], help: ['Honorarios y renta: 10 % de ISR. RESICO: 1.25 % de ISR. En ambos, dos terceras partes del IVA. Confírmalo con tu contador.', 'Fees and rent: 10% income tax. RESICO: 1.25%. Both: two thirds of the VAT. Check with your accountant.'] },
  ],
  sample: () => ({ amount: '1,250.00' }),
  run: async (v, { tr }) => {
    const [{ computeVat, moneyInWords }, { formatCents }] = await Promise.all([import('./engine'), import('@/core/text/amount')]);
    const rate = v.str('rate') === 'other' ? v.num('other') : Number(v.str('rate'));
    const held = v.str('held') as Withholding;
    return mapResult(computeVat(v.str('amount'), v.str('side') as 'before' | 'total', rate, held, tr), (t) => ({
      stats: [
        [tr('Subtotal', 'Subtotal'), formatCents(t.base)] as const,
        [tr(`IVA ${rate} %`, `VAT ${rate}%`), formatCents(t.vat)] as const,
        ...(held === 'none' ? [] : [[tr('ISR retenido', 'Income tax withheld'), formatCents(-t.incomeHeld)] as const, [tr('IVA retenido', 'VAT withheld'), formatCents(-t.vatHeld)] as const]),
        [tr('Total a pagar', 'Total to pay'), formatCents(t.total)] as const,
        [tr('Total en letra', 'Total in words'), moneyInWords(t.total, { currency: 'MXN', language: tr('es', 'en') as 'es' | 'en', letters: 'first', oneThousand: false })] as const,
      ],
    }));
  },
});

export const f239bTool = defineSchemaTool({
  id: 'F2-39B', slug: 'porcentajes-descuentos', category: 'time-calc', phase: 2,
  title: ['Porcentajes y descuentos', 'Percentages and discounts'],
  description: ['Calcula descuentos, aumentos, qué porcentaje es una cantidad de otra y cuánto cambió un precio.', 'Works out discounts, increases, what percentage one amount is of another and how much a price changed.'],
  keywords: ['porcentaje', 'descuento', 'rebaja', 'aumento', 'por ciento', 'oferta', 'percentage', 'discount'],
  icon: 'Percent', fileName: 'porcentaje.txt',
  fields: [
    { key: 'question', kind: 'select', label: ['¿Qué quieres saber?', 'What do you want to know?'], options: [['discount', ['Precio con descuento', 'Price with a discount']], ['increase', ['Cantidad con aumento', 'Amount with an increase']], ['of', ['Cuánto es un porcentaje de una cantidad', 'A percentage of an amount']], ['share', ['Qué porcentaje es una parte del total', 'What percentage a part is']], ['change', ['Cuánto subió o bajó algo', 'How much something went up or down']]] },
    { key: 'amount', kind: 'number', label: ['Cantidad', 'Amount'], showIf: asks('discount', 'increase', 'of') },
    { key: 'percent', kind: 'number', label: ['Porcentaje', 'Percentage'], showIf: asks('discount', 'increase', 'of') },
    { key: 'second', kind: 'number', label: ['Descuento adicional (%)', 'Extra discount (%)'], default: '', showIf: asks('discount'), help: ['Para ofertas como "30 % más 10 %".', 'For offers such as "30% plus 10%".'] },
    { key: 'part', kind: 'number', label: ['Parte', 'Part'], showIf: asks('share') },
    { key: 'whole', kind: 'number', label: ['Total', 'Whole'], showIf: asks('share') },
    { key: 'before', kind: 'number', label: ['Valor anterior', 'Previous value'], showIf: asks('change') },
    { key: 'after', kind: 'number', label: ['Valor nuevo', 'New value'], showIf: asks('change') },
  ],
  sample: () => ({ question: 'discount', amount: '850', percent: '30', second: '10' }),
  run: async (v, { tr, locale }) => {
    const q = v.str('question') as PercentQuestion;
    const [a, b] = q === 'share' ? ['part', 'whole'] : q === 'change' ? ['before', 'after'] : ['amount', 'percent'];
    if (v.str(a!) === '' || v.str(b!) === '') return { ok: true, data: {}, warnings: [] };
    const { computePercent } = await import('./engine');
    const n = (x: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(Object.is(x, -0) ? 0 : x);
    return mapResult(computePercent(q, v.num(a!), v.num(b!), q === 'discount' && v.str('second') ? v.num('second') : 0, tr), (r) => ({
      stats: q === 'discount' ? [[tr('Pagas', 'You pay'), n(r.result)] as const, [tr('Ahorras', 'You save'), n(r.difference!)] as const, [tr('Descuento real', 'Real discount'), `${n(r.percent!)} %`] as const]
        : q === 'increase' ? [[tr('Resultado', 'Result'), n(r.result)] as const, [tr('Aumento', 'Increase'), n(r.difference!)] as const]
          : q === 'of' ? [[tr('Resultado', 'Result'), n(r.result)] as const]
            : q === 'share' ? [[tr('Es el', 'It is'), `${n(r.result)} %`] as const]
              : [[r.result < 0 ? tr('Bajó', 'It went down') : tr('Subió', 'It went up'), `${n(Math.abs(r.result))} %`] as const, [tr('Diferencia', 'Difference'), n(r.difference!)] as const],
    }));
  },
});

export const f239cTool = defineSchemaTool({
  id: 'F2-39C', slug: 'cantidad-en-letra', category: 'time-calc', phase: 2,
  title: ['Cantidad en letra', 'Amount in words'],
  description: ['Escribe con letra una o muchas cantidades, para cheques, recibos, pagarés y contratos.', 'Writes one or many amounts in words, for cheques, receipts, promissory notes and contracts.'],
  keywords: ['cantidad en letra', 'numero a letras', 'importe', 'cheque', 'recibo', 'pagare', 'pesos', 'amount in words'],
  icon: 'SpellCheck', required: ['amounts'], fileName: 'cantidades.txt',
  fields: [
    { key: 'currency', kind: 'select', label: ['Moneda', 'Currency'], options: [['MXN', ['Pesos mexicanos', 'Mexican pesos']], ['USD', ['Dólares', 'Dollars']], ['EUR', ['Euros', 'Euros']]] },
    { key: 'letters', kind: 'select', label: ['Letras', 'Letters'], options: [['first', ['Mayúscula al inicio', 'First letter capital']], ['upper', ['TODO EN MAYÚSCULAS', 'ALL CAPITALS']], ['lower', ['todo en minúsculas', 'all small letters']]] },
    { key: 'language', kind: 'select', label: ['Idioma del texto', 'Language of the text'], options: [['es', ['Español', 'Spanish']], ['en', ['Inglés', 'English']]] },
    { key: 'one', kind: 'checkbox', label: ['Escribir "un mil" en lugar de "mil"', 'Write "un mil" instead of "mil"'], showIf: (v) => v.str('language') === 'es' },
    { key: 'amounts', kind: 'textarea', rows: 5, label: ['Cantidades, una por línea', 'Amounts, one per line'], placeholder: '1,250.00' },
  ],
  sample: () => ({ amounts: '1,250.00\n21,001.50\n1,000,000' }),
  run: async (v, { tr }) => {
    const { amountsInWords } = await import('./engine');
    return mapResult(amountsInWords(v.str('amounts'), { currency: v.str('currency') as Currency, language: v.str('language') as 'es' | 'en', letters: v.str('letters') as 'first', oneThousand: v.bool('one') }, tr), (lines) => ({ text: lines.join('\n') }));
  },
});
