/** What a text from a PDF is worth in a spreadsheet, without guessing when there is doubt */
export type CellValue = { kind: 'text'; text: string } | { kind: 'number'; value: number; format: string };
export interface NumberStyle {
  /** Which sign separates the decimals */
  decimal: '.' | ',';
  /** Order of the dates; null when the document does not make it clear */
  dates: 'dmy' | 'mdy' | null;
}

const DATE = /^(\d{1,2})([/-])(\d{1,2})\2(\d{4})$/;
export function detectStyle(texts: string[]): NumberStyle {
  let [dot, comma, dmy, mdy] = [0, 0, 0, 0];
  for (const raw of texts) {
    const t = raw.trim();
    if (/\d(?:,\d{3})+(?:\.\d+)?(?!\d)/.test(t) && /,\d{3}[,.]|\.\d{1,2}(?!\d)/.test(t)) dot++;
    else if (/^\D{0,4}\d+\.\d{1,2}\D{0,2}$/.test(t)) dot++;
    if (/\d(?:\.\d{3})+,\d+/.test(t) || /\d\.\d{3}\.\d{3}/.test(t) || /^\D{0,4}\d+,\d{1,2}\D{0,2}$/.test(t)) comma++;
    const d = DATE.exec(t);
    if (d && +d[1]! > 12) dmy++;
    if (d && +d[3]! > 12) mdy++;
  }
  return { decimal: comma > dot ? ',' : '.', dates: dmy && !mdy ? 'dmy' : mdy && !dmy ? 'mdy' : null };
}

const text = (t: string): CellValue => ({ kind: 'text', text: t });

export function readCell(raw: string, style: NumberStyle): CellValue {
  const t = raw.replace(/\s+/g, ' ').trim();
  const date = DATE.exec(t);
  if (date) {
    if (!style.dates) return text(t);
    const [a, b, year] = [+date[1]!, +date[3]!, +date[4]!];
    const [day, month] = style.dates === 'dmy' ? [a, b] : [b, a];
    const at = new Date(Date.UTC(year, month - 1, day));
    if (year < 1901 || at.getUTCMonth() !== month - 1 || at.getUTCDate() !== day) return text(t);
    return { kind: 'number', value: at.getTime() / 86_400_000 + 25_569, format: style.dates === 'dmy' ? 'dd/mm/yyyy' : 'mm/dd/yyyy' };
  }
  const m = /^(\()?([-−+])?\s?((?:US|MX|MXN|USD)?\s?[$€£¥]|(?:MXN|USD|EUR))?\s?([-−])?(\d[\d., ]*)\s?(%|€)?(\))?$/.exec(t);
  if (!m || !!m[1] !== !!m[7]) return text(t);
  const digits = m[5]!.trim();
  const group = style.decimal === '.' ? ',' : '.';
  const [whole = '', part, extra] = digits.split(style.decimal);
  if (extra !== undefined || (part !== undefined && !/^\d+$/.test(part))) return text(t);
  const plain = /^\d+$/.test(whole);
  const grouped = new RegExp(`^\\d{1,3}(?:[${group} ]\\d{3})+$`).test(whole);
  // Codes such as 00123, telephone numbers and very long numbers must stay as they are
  if (!plain && !grouped) return text(t);
  const bare = whole.replace(/\D/g, '');
  if ((bare.length > 1 && bare.startsWith('0')) || bare.length + (part?.length ?? 0) > 15 || (whole.includes(' ') && part === undefined && !m[3])) return text(t);
  if (plain && bare.length >= 10 && part === undefined && !m[3]) return text(t);
  let value = Number(`${bare}.${part ?? '0'}`);
  if (m[2] === '-' || m[2] === '−' || m[4] || m[1]) value = -value;
  const decimals = part?.length ?? 0;
  if (m[6] === '%') value = Number((value / 100).toFixed(decimals + 4));
  const zeros = decimals ? `.${'0'.repeat(decimals)}` : '';
  let format = (grouped ? '#,##0' : '0') + zeros;
  if (m[6] === '%') format += '%';
  else if (m[3]) format = `"${m[3].trim()}"${format}`;
  else if (m[6]) format += ' "€"';
  if (m[1]) format = `${format}_);(${format})`;
  return { kind: 'number', value, format: format === '0' ? 'General' : format };
}
