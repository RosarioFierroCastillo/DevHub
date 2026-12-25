import { unzipSync } from 'fflate';
import { fail, ok, type ToolResult } from '@/core/contracts';
import { sniffType } from '@/core/files/binary';
import { ES, type InputFile, type OutputFile, type Tr } from '@/core/schema/schemaTool';
import { writeXlsx, type XlsxCell, type XlsxSheet } from '@/core/tabular/xlsxWriter';
import { findXmlDescendants, localXmlName, parseStrictXml, type XmlElementNode } from '@/core/xml/strictXml';

export const MAX_INVOICES = 5000;
const MAX_XML = 5 * 1024 * 1024;
const MAX_UNZIPPED = 300 * 1024 * 1024;

export interface Item {
  code: string;
  sku: string;
  quantity: number;
  unit: string;
  description: string;
  price: number;
  amount: number;
  discount: number;
  vat: number;
}
export interface Payment {
  date: string;
  way: string;
  currency: string;
  amount: number;
  document: string;
  serial: string;
  number: string;
  part: string;
  documentCurrency: string;
  before: number;
  paid: number;
  after: number;
}
export interface Invoice {
  file: string;
  uuid: string;
  version: string;
  type: string;
  serial: string;
  number: string;
  date: string;
  from: { rfc: string; name: string; regime: string };
  to: { rfc: string; name: string; use: string };
  subtotal: number;
  discount: number;
  vat: number;
  ieps: number;
  vatHeld: number;
  isrHeld: number;
  iepsHeld: number;
  localTax: number;
  localHeld: number;
  total: number;
  currency: string;
  /** Pesos per unit. Null when a foreign currency comes without it */
  rate: number | null;
  way: string;
  method: string;
  place: string;
  items: Item[];
  payments: Payment[];
}

/** Attribute by its name; old invoices write them in small letters */
const get = (el: XmlElementNode | undefined, name: string): string => el?.attributes.find((a) => a.name.toLowerCase() === name.toLowerCase())?.value.trim() ?? '';
const num = (el: XmlElementNode | undefined, name: string): number => {
  const n = Number(get(el, name));
  return Number.isFinite(n) ? n : 0;
};
const kids = (el: XmlElementNode | undefined, name: string): XmlElementNode[] => (el?.children ?? []).filter((c): c is XmlElementNode => c.kind === 'element' && localXmlName(c.name) === name);
const kid = (el: XmlElementNode | undefined, name: string) => kids(el, name)[0];
const TAXES: Record<string, 'vat' | 'ieps' | 'isr'> = { '002': 'vat', iva: 'vat', '003': 'ieps', ieps: 'ieps', '001': 'isr', isr: 'isr' };
const TYPES: Record<string, string> = { ingreso: 'I', egreso: 'E', traslado: 'T' };
const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
/** Adds up the taxes of one kind */
const taxes = (group: XmlElementNode | undefined, kind: string) => group?.children.reduce((sum, c) => (c.kind === 'element' && TAXES[get(c, 'Impuesto').toLowerCase()] === kind ? sum + num(c, 'Importe') : sum), 0) ?? 0;

export function readInvoice(xml: string, file: string): Invoice | null {
  const { root } = parseStrictXml(xml);
  if (localXmlName(root.name) !== 'Comprobante') return null;
  const [from, to, tax, extra] = [kid(root, 'Emisor'), kid(root, 'Receptor'), kid(root, 'Impuestos'), kids(root, 'Complemento')];
  const stamp = extra.flatMap((c) => findXmlDescendants(c, 'TimbreFiscalDigital'))[0];
  const local = extra.flatMap((c) => findXmlDescendants(c, 'ImpuestosLocales'))[0];
  const [moved, held] = [kid(tax, 'Traslados'), kid(tax, 'Retenciones')];
  const currency = (get(root, 'Moneda') || 'MXN').toUpperCase();
  const rate = num(root, 'TipoCambio');
  const type = get(root, 'TipoDeComprobante');
  return {
    file,
    uuid: get(stamp, 'UUID').toUpperCase(),
    version: get(root, 'Version'),
    type: TYPES[type.toLowerCase()] ?? type.toUpperCase(),
    serial: get(root, 'Serie'),
    number: get(root, 'Folio'),
    date: get(root, 'Fecha'),
    from: { rfc: get(from, 'Rfc'), name: get(from, 'Nombre'), regime: get(from, 'RegimenFiscal') || get(kid(from, 'RegimenFiscal'), 'Regimen') },
    to: { rfc: get(to, 'Rfc'), name: get(to, 'Nombre'), use: get(to, 'UsoCFDI') },
    subtotal: num(root, 'SubTotal'),
    discount: num(root, 'Descuento'),
    vat: cents(taxes(moved, 'vat')),
    ieps: cents(taxes(moved, 'ieps')),
    vatHeld: cents(taxes(held, 'vat')),
    isrHeld: cents(taxes(held, 'isr')),
    iepsHeld: cents(taxes(held, 'ieps')),
    localTax: num(local, 'TotaldeTraslados'),
    localHeld: num(local, 'TotaldeRetenciones'),
    total: num(root, 'Total'),
    currency,
    rate: currency === 'MXN' || currency === 'XXX' ? 1 : rate > 0 ? rate : null,
    way: get(root, 'FormaPago'),
    method: get(root, 'MetodoPago'),
    place: get(root, 'LugarExpedicion'),
    items: kids(kid(root, 'Conceptos'), 'Concepto').map((c) => ({
      code: get(c, 'ClaveProdServ'), sku: get(c, 'NoIdentificacion'), quantity: num(c, 'Cantidad'), unit: get(c, 'Unidad') || get(c, 'ClaveUnidad'), description: get(c, 'Descripcion'),
      price: num(c, 'ValorUnitario'), amount: num(c, 'Importe'), discount: num(c, 'Descuento'), vat: cents(taxes(kid(kid(c, 'Impuestos'), 'Traslados'), 'vat')),
    })),
    payments: extra.flatMap((c) => findXmlDescendants(c, 'Pago')).flatMap((p) => {
      const own = { date: get(p, 'FechaPago'), way: get(p, 'FormaDePagoP'), currency: get(p, 'MonedaP'), amount: num(p, 'Monto') };
      const documents = kids(p, 'DoctoRelacionado');
      return (documents.length ? documents : [undefined]).map((d) => ({
        ...own, document: get(d, 'IdDocumento').toUpperCase(), serial: get(d, 'Serie'), number: get(d, 'Folio'), part: get(d, 'NumParcialidad'),
        documentCurrency: get(d, 'MonedaDR'), before: num(d, 'ImpSaldoAnt'), paid: num(d, 'ImpPagado'), after: num(d, 'ImpSaldoInsoluto'),
      }));
    }),
  };
}

const WAYS: Record<string, string> = {
  '01': 'Efectivo', '02': 'Cheque nominativo', '03': 'Transferencia electrónica', '04': 'Tarjeta de crédito', '05': 'Monedero electrónico', '06': 'Dinero electrónico', '08': 'Vales de despensa',
  12: 'Dación en pago', 13: 'Pago por subrogación', 14: 'Pago por consignación', 15: 'Condonación', 17: 'Compensación', 23: 'Novación', 24: 'Confusión', 25: 'Remisión de deuda',
  26: 'Prescripción o caducidad', 27: 'A satisfacción del acreedor', 28: 'Tarjeta de débito', 29: 'Tarjeta de servicios', 30: 'Aplicación de anticipos', 31: 'Intermediario pagos', 99: 'Por definir',
};
const named = (code: string, names: Record<string, string>) => (names[code] ? `${code} ${names[code]}` : code);
const typeName = (code: string, tr: Tr) => ({ I: tr('Ingreso', 'Income'), E: tr('Egreso', 'Credit note'), P: tr('Pago', 'Payment'), N: tr('Nómina', 'Payroll'), T: tr('Traslado', 'Transfer') })[code] ?? code;

const text = (value: string): XlsxCell => ({ type: 'text', value });
const plain = (n: number): XlsxCell => ({ type: 'number', value: String(n) });
const money = (n: number): XlsxCell => ({ type: 'number', value: String(n), look: 'money' });
/** Days since the start of the Excel calendar, without the hour, so a filter by day works */
const day = (iso: string): XlsxCell => {
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso);
  return m ? { type: 'number', value: String(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!) / 86_400_000 + 25_569), look: 'date' } : text(iso);
};

type Column<T> = readonly [title: string, width: number, cell: (row: T) => XlsxCell];
const sheet = <T>(name: string, rows: T[], columns: ReadonlyArray<Column<T>>): XlsxSheet => ({ name, headers: columns.map((c) => c[0]), widths: columns.map((c) => c[1]), rows: rows.map((r) => columns.map((c) => c[2](r))) });

export function toWorkbook(invoices: Invoice[], problems: string[][], tr: Tr = ES): Uint8Array {
  const sheets: XlsxSheet[] = [sheet<Invoice>(tr('Facturas', 'Invoices'), invoices, [
    [tr('Fecha', 'Date'), 12, (i) => day(i.date)],
    [tr('Tipo', 'Type'), 10, (i) => text(typeName(i.type, tr))],
    [tr('Serie', 'Series'), 9, (i) => text(i.serial)],
    [tr('Folio', 'Number'), 11, (i) => text(i.number)],
    [tr('RFC emisor', 'Issuer RFC'), 16, (i) => text(i.from.rfc)],
    [tr('Nombre emisor', 'Issuer name'), 34, (i) => text(i.from.name)],
    [tr('RFC receptor', 'Recipient RFC'), 16, (i) => text(i.to.rfc)],
    [tr('Nombre receptor', 'Recipient name'), 34, (i) => text(i.to.name)],
    ['Subtotal', 13, (i) => money(i.subtotal)],
    [tr('Descuento', 'Discount'), 12, (i) => money(i.discount)],
    [tr('IVA', 'VAT'), 12, (i) => money(i.vat)],
    ['IEPS', 11, (i) => money(i.ieps)],
    [tr('IVA retenido', 'VAT withheld'), 13, (i) => money(i.vatHeld)],
    [tr('ISR retenido', 'Income tax withheld'), 13, (i) => money(i.isrHeld)],
    [tr('IEPS retenido', 'IEPS withheld'), 13, (i) => money(i.iepsHeld)],
    [tr('Impuestos locales', 'Local taxes'), 17, (i) => money(i.localTax)],
    [tr('Locales retenidos', 'Local taxes withheld'), 17, (i) => money(i.localHeld)],
    ['Total', 13, (i) => money(i.total)],
    [tr('Moneda', 'Currency'), 9, (i) => text(i.currency)],
    [tr('Tipo de cambio', 'Exchange rate'), 14, (i) => (i.rate === null ? text('') : plain(i.rate))],
    [tr('Total en pesos', 'Total in pesos'), 15, (i) => (i.rate === null ? text('') : money(cents(i.total * i.rate)))],
    [tr('Forma de pago', 'Form of payment'), 28, (i) => text(named(i.way, WAYS))],
    [tr('Método de pago', 'Payment method'), 34, (i) => text(named(i.method, { PUE: 'Pago en una sola exhibición', PPD: 'Pago en parcialidades o diferido' }))],
    [tr('Uso del CFDI', 'CFDI use'), 12, (i) => text(i.to.use)],
    [tr('Régimen emisor', 'Issuer regime'), 15, (i) => text(i.from.regime)],
    [tr('Código postal', 'Postal code'), 13, (i) => text(i.place)],
    [tr('Folio fiscal (UUID)', 'Fiscal folio (UUID)'), 39, (i) => text(i.uuid)],
    [tr('Versión', 'Version'), 9, (i) => text(i.version)],
    [tr('Archivo', 'File'), 42, (i) => text(i.file)],
  ])];
  const label = (i: Invoice) => [i.serial, i.number].filter(Boolean).join('-');
  const items = invoices.flatMap((i) => i.items.map((c) => ({ i, c })));
  if (items.length) sheets.push(sheet<{ i: Invoice; c: Item }>(tr('Conceptos', 'Items'), items, [
    [tr('Fecha', 'Date'), 12, ({ i }) => day(i.date)],
    [tr('Factura', 'Invoice'), 14, ({ i }) => text(label(i))],
    [tr('Nombre emisor', 'Issuer name'), 34, ({ i }) => text(i.from.name || i.from.rfc)],
    [tr('Descripción', 'Description'), 50, ({ c }) => text(c.description)],
    [tr('Cantidad', 'Quantity'), 10, ({ c }) => plain(c.quantity)],
    [tr('Unidad', 'Unit'), 12, ({ c }) => text(c.unit)],
    [tr('Precio unitario', 'Unit price'), 14, ({ c }) => money(c.price)],
    [tr('Importe', 'Amount'), 13, ({ c }) => money(c.amount)],
    [tr('Descuento', 'Discount'), 12, ({ c }) => money(c.discount)],
    [tr('IVA', 'VAT'), 12, ({ c }) => money(c.vat)],
    [tr('Moneda', 'Currency'), 9, ({ i }) => text(i.currency)],
    [tr('Clave SAT', 'SAT code'), 11, ({ c }) => text(c.code)],
    [tr('Código', 'SKU'), 14, ({ c }) => text(c.sku)],
    [tr('Folio fiscal (UUID)', 'Fiscal folio (UUID)'), 39, ({ i }) => text(i.uuid)],
  ]));
  const payments = invoices.flatMap((i) => i.payments.map((p) => ({ i, p })));
  if (payments.length) sheets.push(sheet<{ i: Invoice; p: Payment }>(tr('Pagos', 'Payments'), payments, [
    [tr('Fecha de pago', 'Payment date'), 14, ({ p }) => day(p.date)],
    [tr('Nombre emisor', 'Issuer name'), 34, ({ i }) => text(i.from.name || i.from.rfc)],
    [tr('Nombre receptor', 'Recipient name'), 34, ({ i }) => text(i.to.name || i.to.rfc)],
    [tr('Forma de pago', 'Form of payment'), 28, ({ p }) => text(named(p.way, WAYS))],
    [tr('Monto del pago', 'Payment amount'), 15, ({ p }) => money(p.amount)],
    [tr('Moneda', 'Currency'), 9, ({ p }) => text(p.currency)],
    [tr('Factura pagada', 'Invoice paid'), 15, ({ p }) => text([p.serial, p.number].filter(Boolean).join('-'))],
    [tr('Parcialidad', 'Instalment'), 11, ({ p }) => text(p.part)],
    [tr('Saldo anterior', 'Previous balance'), 15, ({ p }) => money(p.before)],
    [tr('Pagado', 'Paid'), 13, ({ p }) => money(p.paid)],
    [tr('Saldo pendiente', 'Balance due'), 15, ({ p }) => money(p.after)],
    [tr('Moneda de la factura', 'Invoice currency'), 19, ({ p }) => text(p.documentCurrency)],
    [tr('Folio fiscal pagado', 'Fiscal folio paid'), 39, ({ p }) => text(p.document)],
    [tr('Folio fiscal del pago', 'Fiscal folio of the payment'), 39, ({ i }) => text(i.uuid)],
  ]));
  if (problems.length) sheets.push({ name: tr('No leídos', 'Not read'), headers: [tr('Archivo', 'File'), tr('Motivo', 'Reason')], widths: [50, 60], rows: problems.map((r) => r.map(text)) });
  return writeXlsx(sheets);
}

function decode(bytes: Uint8Array): string {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 200));
  const declared = /^\s*<\?xml[^>]*encoding=["']([\w-]+)["']/i.exec(head)?.[1] ?? 'utf-8';
  try { return new TextDecoder(declared).decode(bytes); } catch { return new TextDecoder().decode(bytes); }
}

export interface CfdiResult {
  file: OutputFile;
  invoices: Invoice[];
  repeated: number;
  problems: string[][];
}

export async function invoicesToExcel(files: InputFile[], signal?: AbortSignal, tr: Tr = ES): Promise<ToolResult<CfdiResult>> {
  if (files.length === 0) return fail('COUNT', tr('Agrega tus facturas en XML, o el ZIP que descargaste del SAT.', 'Add your XML invoices, or the ZIP downloaded from the SAT.'));
  const sources: Array<{ name: string; bytes: Uint8Array }> = [];
  const problems: string[][] = [];
  let unzipped = 0;
  for (const f of files) {
    if (sniffType(f.bytes) !== 'zip') { sources.push(f); continue; }
    let tooMuch = false;
    try {
      const inside = unzipSync(f.bytes, {
        filter: (e) => {
          if (!/\.xml$/i.test(e.name) || /(^|\/)(__MACOSX\/|\._)/.test(e.name) || e.originalSize > MAX_XML || tooMuch) return false;
          unzipped += e.originalSize;
          tooMuch = unzipped > MAX_UNZIPPED;
          return !tooMuch;
        },
      });
      for (const [name, bytes] of Object.entries(inside)) sources.push({ name: name.split('/').at(-1)!, bytes });
    } catch {
      problems.push([f.name, tr('El ZIP está dañado o tiene contraseña.', 'The ZIP is damaged or has a password.')]);
    }
    if (tooMuch) return fail('SIZE', tr('El contenido de los ZIP pesa demasiado. Divide las facturas en partes.', 'The contents of the ZIP files are too large. Split the invoices into parts.'));
  }
  if (sources.length > MAX_INVOICES) return fail('MANY', tr(`Son ${sources.length} archivos y el máximo es de ${MAX_INVOICES}. Hazlo en partes, por ejemplo por mes.`, `There are ${sources.length} files and the maximum is ${MAX_INVOICES}. Do it in parts, such as by month.`));
  const invoices: Invoice[] = [];
  const seen = new Set<string>();
  let repeated = 0;
  for (const [n, s] of sources.entries()) {
    if (n % 50 === 49) await new Promise((r) => setTimeout(r));
    if (signal?.aborted) return fail('CANCELLED', tr('Operación cancelada.', 'Operation cancelled.'));
    if (s.bytes.length > MAX_XML) { problems.push([s.name, tr('El archivo es demasiado grande para ser una factura.', 'The file is too large to be an invoice.')]); continue; }
    let one: Invoice | null;
    try {
      one = readInvoice(decode(s.bytes), s.name);
    } catch {
      problems.push([s.name, tr('No es un XML válido o está incompleto.', 'It is not a valid XML or it is incomplete.')]);
      continue;
    }
    if (!one) { problems.push([s.name, tr('Es un XML, pero no de una factura (CFDI).', 'It is an XML, but not of an invoice (CFDI).')]); continue; }
    if (one.uuid && seen.has(one.uuid)) { repeated++; continue; }
    seen.add(one.uuid);
    invoices.push(one);
  }
  if (invoices.length === 0) return fail('NONE', problems.length === 1 ? `${problems[0]![0]}: ${problems[0]![1]}` : tr('Ninguno de los archivos es una factura en XML.', 'None of the files is an XML invoice.'));
  invoices.sort((a, b) => a.date.localeCompare(b.date));
  const warnings = [
    ...(problems.length ? [tr(`No se pudieron leer ${problems.length} archivo(s). Están en la hoja "No leídos".`, `${problems.length} file(s) could not be read. They are in the "Not read" sheet.`)] : []),
    ...(repeated ? [tr(`Se quitaron ${repeated} factura(s) repetida(s).`, `${repeated} repeated invoice(s) removed.`)] : []),
    ...(invoices.some((i) => i.rate === null) ? [tr('Hay facturas en otra moneda sin tipo de cambio: no se suman a los totales en pesos.', 'Some invoices in another currency have no exchange rate: they are not added to the totals in pesos.')] : []),
    ...(invoices.some((i) => !i.uuid) ? [tr('Hay facturas sin folio fiscal: puede que no estén timbradas.', 'Some invoices have no fiscal folio: they may not be stamped.')] : []),
  ];
  return ok({ file: { name: tr('facturas.xlsx', 'invoices.xlsx'), bytes: toWorkbook(invoices, problems, tr), mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }, invoices, repeated, problems }, warnings);
}

/** Sum in pesos of the invoices of one type */
export const totalOf = (invoices: Invoice[], type: string, pick: (i: Invoice) => number = (i) => i.total) => cents(invoices.reduce((sum, i) => (i.type === type && i.rate !== null ? sum + pick(i) * i.rate : sum), 0));
export { typeName };
