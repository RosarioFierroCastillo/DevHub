import { fail, ok, type ToolResult } from '@/core/contracts';
import { isJsonObject, parseJsonInput, type JsonValue } from '@/core/jsonInput';
import { LIMITS } from '@/core/limits';
import { ES, type OutputFile, type Tr } from '@/core/schema/schemaTool';
import { parseTabularText } from '@/core/tabular/tabularImporter';
import { writeXlsx, XLSX_MAX_CELL_CHARS, XLSX_MAX_COLUMNS, type XlsxCell, type XlsxSheet } from '@/core/tabular/xlsxWriter';
import { flattenRecord } from '@/tools/f2-04-json-to-sql/engine';

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export interface ExcelOptions {
  sheetName: string;
  fileName: string;
  /** 'text' keeps every value literal; 'auto' stores safe numbers and booleans natively */
  types: 'auto' | 'text';
}

/** Excel stores 15 significant digits; longer numbers and codes like 007 stay as text */
export function isSafeExcelNumber(v: string): boolean {
  return /^-?(0|[1-9]\d*)(\.\d+)?$/.test(v) && v.replace(/[-.]/g, '').replace(/^0+/, '').length <= 15;
}

function finish(sheets: XlsxSheet[], fileName: string, warnings: string[], tr: Tr): ToolResult<OutputFile> {
  for (const s of sheets) {
    if (s.headers.length > XLSX_MAX_COLUMNS) return fail('COLUMNS', tr('Excel admite hasta 16,384 columnas.', 'Excel supports up to 16,384 columns.'));
    if (s.rows.length > LIMITS.MAX_TABULAR_ROWS) return fail('ROWS', tr('Máximo 50,000 filas por hoja.', 'At most 50,000 rows per sheet.'));
    if (s.rows.some((r) => r.some((c) => c.value.length > XLSX_MAX_CELL_CHARS))) return fail('CELL', tr('Una celda supera 32,767 caracteres, el máximo de Excel.', 'A cell exceeds 32,767 characters, the Excel maximum.'));
  }
  const name = (fileName.trim() || 'datos').replace(/\.xlsx$/i, '');
  return ok({ name: `${name}.xlsx`, bytes: writeXlsx(sheets), mime: XLSX_MIME }, warnings);
}

export function csvToExcel(text: string, o: ExcelOptions & { hasHeader: boolean }, tr: Tr = ES): ToolResult<OutputFile> {
  const parsed = parseTabularText(text, { hasHeader: o.hasHeader });
  if (!parsed.ok) return parsed;
  const cell = (v: string): XlsxCell => ({ type: o.types === 'auto' && isSafeExcelNumber(v) ? 'number' : 'text', value: v });
  return finish([{ name: o.sheetName, headers: parsed.data.columns.map((c) => c.name), rows: parsed.data.rows.map((r) => r.map(cell)) }], o.fileName, parsed.warnings, tr);
}

/** An array becomes one sheet; an object whose values are arrays of objects becomes one sheet per key */
export function jsonToExcel(text: string, o: ExcelOptions & { flatten: boolean }, tr: Tr = ES): ToolResult<OutputFile> {
  const parsed = parseJsonInput(text, true);
  if (!parsed.ok) return parsed;
  const data = parsed.data;
  const isTable = (v: JsonValue): v is Array<{ [k: string]: JsonValue }> => Array.isArray(v) && v.length > 0 && v.every(isJsonObject);
  let sources: Array<[string, Array<{ [k: string]: JsonValue }>]>;
  if (isTable(data)) sources = [[o.sheetName, data]];
  else if (isJsonObject(data) && Object.keys(data).length > 0 && Object.values(data).every(isTable)) sources = Object.entries(data) as typeof sources;
  else if (isJsonObject(data)) sources = [[o.sheetName, [data]]];
  else return fail('SHAPE', tr('Se espera un objeto, un arreglo de objetos o un objeto con arreglos por hoja.', 'Expected an object, an array of objects or an object with one array per sheet.'));

  const warnings: string[] = [];
  const sheets: XlsxSheet[] = [];
  for (const [name, items] of sources) {
    const records: Array<Map<string, JsonValue>> = [];
    for (const item of items) {
      let flat = flattenRecord(item, o.flatten ? 'flatten' : 'json-text', tr);
      if (!flat.ok && o.flatten) {
        flat = flattenRecord(item, 'json-text', tr);
        const note = tr('Los registros con arreglos se guardaron como texto JSON sin aplanar.', 'Records containing arrays were stored as JSON text without flattening.');
        if (!warnings.includes(note)) warnings.push(note);
      }
      if (!flat.ok) return flat;
      records.push(flat.data);
    }
    const headers = [...new Set(records.flatMap((r) => [...r.keys()]))];
    sheets.push({
      name,
      headers,
      rows: records.map((r) =>
        headers.map((h): XlsxCell => {
          const v = r.get(h);
          if (v === null || v === undefined) return { type: 'text', value: '' };
          if (o.types === 'auto' && typeof v === 'number' && isSafeExcelNumber(String(v))) return { type: 'number', value: String(v) };
          if (o.types === 'auto' && typeof v === 'boolean') return { type: 'boolean', value: String(v) };
          return { type: 'text', value: String(v) };
        })
      ),
    });
  }
  return finish(sheets, o.fileName, warnings, tr);
}
