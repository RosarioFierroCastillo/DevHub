import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { fileFrom } from '@/core/schema/schemaTool';
import { findXmlDescendants, getXmlAttr, extractXmlTextContent, parseStrictXml } from '@/core/xml/strictXml';
import { invoicesToExcel, readInvoice, totalOf } from './engine';
import { sampleInvoices } from './samples';

const NS = 'xmlns:cfdi="http://www.sat.gob.mx/cfd/4"';
const wrap = (attrs: string, inside: string) => `<cfdi:Comprobante ${NS} ${attrs}>${inside}</cfdi:Comprobante>`;
const uuid = (n: number) => `<cfdi:Complemento><tfd:TimbreFiscalDigital xmlns:tfd="t" UUID="abcdef00-0000-4000-8000-00000000000${n}"/></cfdi:Complemento>`;
const USD = wrap('Version="4.0" Fecha="2026-02-03T09:00:00" SubTotal="100" Moneda="USD" TipoCambio="18.5" Total="116" TipoDeComprobante="I"', uuid(1));
const HOTEL = wrap('Version="4.0" Fecha="2026-02-04T09:00:00" SubTotal="1000" Descuento="50" Moneda="MXN" Total="1040.5" TipoDeComprobante="I"',
  `<cfdi:Emisor Rfc="XAXX010101000" Nombre="A &amp; B"/><cfdi:Conceptos><cfdi:Concepto Descripcion="=1+1" Cantidad="1" Importe="1000"><cfdi:Impuestos><cfdi:Traslados><cfdi:Traslado Impuesto="002" Importe="152"/></cfdi:Traslados></cfdi:Impuestos></cfdi:Concepto></cfdi:Conceptos>
  <cfdi:Impuestos><cfdi:Retenciones><cfdi:Retencion Impuesto="001" Importe="95"/><cfdi:Retencion Impuesto="002" Importe="101.33"/></cfdi:Retenciones><cfdi:Traslados><cfdi:Traslado Impuesto="002" Importe="100"/><cfdi:Traslado Impuesto="002" Importe="52"/><cfdi:Traslado Impuesto="003" Importe="8"/></cfdi:Traslados></cfdi:Impuestos>
  <cfdi:Complemento><implocal:ImpuestosLocales xmlns:implocal="i" TotaldeRetenciones="0" TotaldeTraslados="28.5"/></cfdi:Complemento>${uuid(2)}`);
const PAYMENT = wrap('Version="4.0" Fecha="2026-02-05T09:00:00" SubTotal="0" Moneda="XXX" Total="0" TipoDeComprobante="P"',
  `<cfdi:Complemento><pago20:Pagos xmlns:pago20="p"><pago20:Pago FechaPago="2026-02-05T12:00:00" FormaDePagoP="03" MonedaP="MXN" Monto="300"><pago20:DoctoRelacionado IdDocumento="aa" Folio="7" NumParcialidad="1" ImpSaldoAnt="500" ImpPagado="200" ImpSaldoInsoluto="300"/><pago20:DoctoRelacionado IdDocumento="bb" ImpPagado="100"/></pago20:Pago></pago20:Pagos></cfdi:Complemento>${uuid(3)}`);
const OLD = '<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/3" version="3.2" fecha="2016-02-05T09:00:00" folio="9" subTotal="100" total="116" tipoDeComprobante="ingreso"><cfdi:Emisor rfc="XAXX010101000" nombre="Vieja"/><cfdi:Impuestos><cfdi:Traslados><cfdi:Traslado impuesto="IVA" importe="16"/></cfdi:Traslados></cfdi:Impuestos></cfdi:Comprobante>';
const run = async (...files: Array<[string, string | Uint8Array]>) => { const r = await invoicesToExcel(files.map(([n, c]) => fileFrom(n, c))); if (!r.ok) throw new Error(r.message); return r; };

describe('F2-38 invoices', () => {
  it('reads taxes, withholdings and local taxes without counting them twice', () => {
    expect(readInvoice(HOTEL, 'h.xml')).toMatchObject({ vat: 152, ieps: 8, isrHeld: 95, vatHeld: 101.33, localTax: 28.5, discount: 50, total: 1040.5, from: { name: 'A & B' }, uuid: 'ABCDEF00-0000-4000-8000-000000000002', items: [{ description: '=1+1', vat: 152 }] });
    expect(readInvoice(OLD, 'o.xml')).toMatchObject({ version: '3.2', type: 'I', number: '9', vat: 16, total: 116, from: { name: 'Vieja' }, rate: 1 });
    expect(readInvoice('<otro/>', 'x.xml')).toBeNull();
  });
  it('joins loose files and ZIPs, drops repeated ones and lists the unreadable', async () => {
    const zip = zipSync({ 'mes/usd.xml': strToU8(USD), 'mes/leeme.txt': strToU8('x'), '__MACOSX/._usd.xml': strToU8('x') });
    const r = await run(['sat.zip', zip], ['otra-vez.xml', `\uFEFF${USD}`], ['pago.xml', PAYMENT], ['hotel.xml', HOTEL], ['roto.xml', '<a'], ['nota.xml', '<nota/>']);
    expect(r.data.invoices.map((i) => i.file)).toEqual(['usd.xml', 'hotel.xml', 'pago.xml']);
    expect(r.data.repeated).toBe(1);
    expect(r.data.problems.map((p) => p[0])).toEqual(['roto.xml', 'nota.xml']);
    expect(totalOf(r.data.invoices, 'I')).toBe(3186.5);
    expect(r.warnings).toHaveLength(2);
  });
  it('writes dates and money as numbers, and texts that look like formulas as text', async () => {
    const r = await run(['hotel.xml', HOTEL], ['pago.xml', PAYMENT], ['roto.xml', '<a']);
    const parts = unzipSync(r.data.file.bytes);
    const book = parseStrictXml(strFromU8(parts['xl/workbook.xml']!)).root;
    expect(findXmlDescendants(book, 'sheet').map((s) => getXmlAttr(s, 'name'))).toEqual(['Facturas', 'Conceptos', 'Pagos', 'No leídos']);
    const cells = (n: number) => new Map(findXmlDescendants(parseStrictXml(strFromU8(parts[`xl/worksheets/sheet${n}.xml`]!)).root, 'c').map((c) => [getXmlAttr(c, 'r'), c]));
    const invoices = cells(1);
    expect(extractXmlTextContent(invoices.get('A2')!)).toBe('46057'); // 4 February 2026
    expect(getXmlAttr(invoices.get('A2')!, 's')).toBe('3');
    expect([extractXmlTextContent(invoices.get('R1')!), extractXmlTextContent(invoices.get('R2')!)]).toEqual(['Total', '1040.5']);
    expect(getXmlAttr(cells(2).get('D2')!, 't')).toBe('inlineStr');
    const payments = cells(3);
    expect(['J2', 'J3'].map((k) => extractXmlTextContent(payments.get(k)!))).toEqual(['200', '100']);
  });
  it('warns about foreign currency without exchange rate and rejects what is not an invoice', async () => {
    const r = await run(['a.xml', USD.replace('TipoCambio="18.5"', '')]);
    expect(totalOf(r.data.invoices, 'I')).toBe(0);
    expect(r.warnings.join()).toContain('tipo de cambio');
    expect(await invoicesToExcel([])).toMatchObject({ ok: false, code: 'COUNT' });
    expect(await invoicesToExcel([fileFrom('a.xml', '<!DOCTYPE a [<!ENTITY x SYSTEM "file:///c">]><a>&x;</a>')])).toMatchObject({ ok: false, code: 'NONE' });
  });
  it('is quick with a month of invoices', async () => {
    const [, xml] = sampleInvoices()[0]!;
    const many = Array.from({ length: 600 }, (_, i) => [`f${i}.xml`, xml.replace(/UUID="[^"]+"/, `UUID="X${i}"`)] as [string, string]);
    const start = performance.now();
    expect((await run(...many)).data.invoices).toHaveLength(600);
    expect(performance.now() - start).toBeLessThan(5000);
  });
});
