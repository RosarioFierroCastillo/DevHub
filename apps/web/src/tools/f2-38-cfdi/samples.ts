/** Made-up invoices with the generic RFC codes of the SAT */
const CFDI = 'xmlns:cfdi="http://www.sat.gob.mx/cfd/4" xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital"';
const stamp = (n: number) => `<tfd:TimbreFiscalDigital Version="1.1" UUID="00000000-0000-4000-8000-00000000000${n}" FechaTimbrado="2026-01-1${n}T10:05:00"/>`;
const PEOPLE = '<cfdi:Emisor Rfc="XAXX010101000" Nombre="PAPELERÍA DE EJEMPLO" RegimenFiscal="601"/><cfdi:Receptor Rfc="XAXX010101000" Nombre="CLIENTE FICTICIO" UsoCFDI="G03" DomicilioFiscalReceptor="64000" RegimenFiscalReceptor="616"/>';

export function sampleInvoices(): Array<[name: string, xml: string]> {
  const sale = (n: number, type: string, item: string, quantity: number, price: number) => {
    const base = quantity * price;
    const vat = (base * 0.16).toFixed(2);
    const tax = `<cfdi:Traslados><cfdi:Traslado Base="${base.toFixed(2)}" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.160000" Importe="${vat}"/></cfdi:Traslados>`;
    return `<?xml version="1.0" encoding="UTF-8"?>\n<cfdi:Comprobante ${CFDI} Version="4.0" Serie="A" Folio="${100 + n}" Fecha="2026-01-1${n}T10:00:00" SubTotal="${base.toFixed(2)}" Moneda="MXN" Total="${(base + Number(vat)).toFixed(2)}" TipoDeComprobante="${type}" FormaPago="03" MetodoPago="PUE" LugarExpedicion="64000">${PEOPLE}<cfdi:Conceptos><cfdi:Concepto ClaveProdServ="44121600" Cantidad="${quantity}" ClaveUnidad="H87" Unidad="Pieza" Descripcion="${item}" ValorUnitario="${price.toFixed(2)}" Importe="${base.toFixed(2)}" ObjetoImp="02"><cfdi:Impuestos>${tax}</cfdi:Impuestos></cfdi:Concepto></cfdi:Conceptos><cfdi:Impuestos TotalImpuestosTrasladados="${vat}">${tax}</cfdi:Impuestos><cfdi:Complemento>${stamp(n)}</cfdi:Complemento></cfdi:Comprobante>`;
  };
  return [
    ['factura-101.xml', sale(1, 'I', 'Caja de hojas blancas', 4, 850)],
    ['factura-102.xml', sale(2, 'I', 'Silla &quot;ejecutiva&quot;', 2, 1999.5)],
    ['nota-credito-103.xml', sale(3, 'E', 'Devolución de hojas blancas', 1, 850)],
  ];
}
