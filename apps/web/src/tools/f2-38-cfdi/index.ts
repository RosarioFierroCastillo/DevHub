import { defineSchemaTool, fileFrom, mapResult } from '@/core/schema/schemaTool';

export const f238Tool = defineSchemaTool({
  id: 'F2-38', slug: 'facturas-xml-a-excel', category: 'lists-tables', phase: 2, mode: 'manual', sensitive: true,
  title: ['Facturas XML a Excel', 'XML invoices to Excel'],
  description: ['Junta muchas facturas del SAT (CFDI) en una sola tabla de Excel, con impuestos, conceptos y pagos.', 'Joins many Mexican invoices (CFDI) in a single Excel table, with taxes, items and payments.'],
  keywords: ['factura', 'cfdi', 'sat', 'xml', 'excel', 'contabilidad', 'iva', 'uuid', 'nota de credito', 'complemento de pago', 'invoice'],
  icon: 'ReceiptText', fileName: 'facturas.txt',
  fields: [{ key: 'files', kind: 'files', multiple: true, accept: '.xml,.zip,text/xml,application/xml,application/zip', label: ['Facturas en XML o ZIP', 'XML or ZIP invoices'], help: ['Puedes elegir muchas a la vez, o el ZIP tal como lo entrega el SAT. No revisa si una factura fue cancelada.', 'You can choose many at once, or the ZIP as the SAT delivers it. It does not check whether an invoice was cancelled.'] }],
  sample: async () => ({ files: (await import('./samples')).sampleInvoices().map(([name, xml]) => fileFrom(name, xml, 'text/xml')) }),
  run: async (v, { tr, locale, signal }) => {
    const { invoicesToExcel, totalOf, typeName } = await import('./engine');
    const pesos = (n: number) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'MXN', currencyDisplay: 'narrowSymbol' }).format(n);
    const plain = (n: number) => new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
    return mapResult(await invoicesToExcel(v.files('files'), signal, tr), (r) => {
      const has = (type: string) => r.invoices.some((i) => i.type === type);
      return {
        stats: [
          [tr('Facturas leídas', 'Invoices read'), String(r.invoices.length)] as const,
          [tr('Ingresos, en pesos', 'Income, in pesos'), pesos(totalOf(r.invoices, 'I'))] as const,
          [tr('IVA de ingresos', 'VAT on income'), pesos(totalOf(r.invoices, 'I', (i) => i.vat))] as const,
          ...(has('E') ? [[tr('Notas de crédito, en pesos', 'Credit notes, in pesos'), pesos(totalOf(r.invoices, 'E'))] as const] : []),
          ...(has('N') ? [[tr('Nómina', 'Payroll'), pesos(totalOf(r.invoices, 'N'))] as const] : []),
          ...(has('P') ? [[tr('Comprobantes de pago', 'Payment receipts'), String(r.invoices.filter((i) => i.type === 'P').length)] as const] : []),
        ],
        files: [r.file],
        tables: [
          { title: tr('Vista previa', 'Preview'), headers: [tr('Fecha', 'Date'), tr('Tipo', 'Type'), tr('Folio', 'Number'), tr('Emisor', 'Issuer'), tr('Receptor', 'Recipient'), 'Subtotal', tr('IVA', 'VAT'), 'Total', tr('Moneda', 'Currency')], rows: r.invoices.map((i) => [i.date.slice(0, 10), typeName(i.type, tr), [i.serial, i.number].filter(Boolean).join('-'), i.from.name || i.from.rfc, i.to.name || i.to.rfc, plain(i.subtotal), plain(i.vat), plain(i.total), i.currency]) },
          ...(r.problems.length ? [{ title: tr('No leídos', 'Not read'), headers: [tr('Archivo', 'File'), tr('Motivo', 'Reason')], rows: r.problems }] : []),
        ],
      };
    });
  },
});
