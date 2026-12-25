import { strToU8, zipSync } from 'fflate';
import { encodeXmlAttr, encodeXmlText } from '@/core/xml/strictXml';

export type XlsxCell = {
  type: 'text' | 'number' | 'boolean';
  value: string;
  /** How a number is shown. A date is the number of days Excel counts */
  look?: 'money' | 'date';
};
const LOOKS = { money: 2, date: 3 } as const;

export interface XlsxSheet {
  name: string;
  headers: string[];
  rows: XlsxCell[][];
  /** Width of each column, in letters */
  widths?: number[];
}

export const XLSX_MAX_CELL_CHARS = 32_767;
export const XLSX_MAX_COLUMNS = 16_384;

export function columnLetters(index: number): string {
  let out = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
  return out;
}

/** Excel sheet names: up to 31 characters, without []:*?/\ and unique ignoring case */
export function safeSheetNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((raw, i) => {
    const base = raw.replace(/[[\]:*?/\\]/g, '_').replace(/^'+|'+$/g, '').trim().slice(0, 31) || `Hoja${i + 1}`;
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base.slice(0, 31 - String(n).length - 1)}_${n}`;
    used.add(name.toLowerCase());
    return name;
  });
}

// eslint-disable-next-line no-control-regex
const FORBIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006';
const CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

/** Writes a complete OOXML workbook. Text is always stored as a literal string, never as a formula. */
export function writeXlsx(sheets: XlsxSheet[]): Uint8Array {
  const names = safeSheetNames(sheets.map((s) => s.name));
  const text = (ref: string, v: string, style = '') =>
    `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${encodeXmlText(v.replace(FORBIDDEN, ''))}</t></is></c>`;
  const files: Record<string, Uint8Array> = {};
  const add = (path: string, xml: string) => {
    files[path] = strToU8(HEAD + xml);
  };
  sheets.forEach((s, i) => {
    const header = `<row r="1">${s.headers.map((h, c) => text(`${columnLetters(c)}1`, h, ' s="1"')).join('')}</row>`;
    const body = s.rows.map((row, r) => {
      const cells = row.map((cell, c) => {
        const ref = `${columnLetters(c)}${r + 2}`;
        if (cell.value === '') return '';
        if (cell.type === 'number') return `<c r="${ref}"${cell.look ? ` s="${LOOKS[cell.look]}"` : ''}><v>${Number(cell.value)}</v></c>`;
        if (cell.type === 'boolean') return `<c r="${ref}" t="b"><v>${cell.value === 'true' ? 1 : 0}</v></c>`;
        return text(ref, cell.value);
      });
      return `<row r="${r + 2}">${cells.join('')}</row>`;
    });
    add(
      `xl/worksheets/sheet${i + 1}.xml`,
      `<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${s.widths?.length ? `<cols>${s.widths.map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : ''}<sheetData>${header}${body.join('')}</sheetData></worksheet>`
    );
  });
  add('[Content_Types].xml', `<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${CT}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${CT}.worksheet+xml"/>`).join('')}</Types>`);
  add('_rels/.rels', `<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  add('xl/workbook.xml', `<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${names.map((n, i) => `<sheet name="${encodeXmlAttr(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`);
  add('xl/_rels/workbook.xml.rels', `<Relationships xmlns="${PKG}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`);
  add('xl/styles.xml', `<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`);
  return zipSync(files);
}
