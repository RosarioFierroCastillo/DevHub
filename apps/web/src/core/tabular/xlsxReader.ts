import { unzipSync, zipSync, strToU8 } from 'fflate';
import { LIMITS } from '@/core/limits';
import {
  extractXmlTextContent,
  findXmlDescendants,
  getXmlAttr,
  localXmlName,
  parseStrictXml,
  type XmlElementNode,
} from '@/core/xml/strictXml';

export interface XlsxSheetRaw {
  name: string;
  rows: string[][];
}

export interface XlsxWorkbookData {
  sheetNames: string[];
  sheets: Record<string, string[][]>;
}

const BUILTIN_DATE_NUMFMTS = new Set([
  14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57,
]);

function isDateFormatCode(formatCode: string): boolean {
  const cleaned = formatCode
    .replace(/"[^"]*"/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\\./g, '')
    .toLowerCase();
  // Contains date/time tokens (y, d, h, s, or m adjacent to y/d/h/s) and not general numeric #/0
  if (/[#0?]/.test(cleaned)) return false;
  return /[ydhs]/.test(cleaned);
}

export function excelSerialToIsoString(serial: number): string {
  // Excel 1900 leap-year bug adjustment (serial 60 = non-existent 1900-02-29)
  const wholeDays = Math.floor(serial);
  const adjustedDays = wholeDays > 60 ? wholeDays - 1 : wholeDays - 1;
  // Base epoch: 1899-12-31 UTC
  const baseUtcMs = Date.UTC(1899, 11, 31, 0, 0, 0);
  const dayMs = adjustedDays * 86_400_000;
  const fracSeconds = Math.round((serial - wholeDays) * 86_400);
  const dt = new Date(baseUtcMs + dayMs + fracSeconds * 1000);

  const yyyy = String(dt.getUTCFullYear()).padStart(4, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');

  if (fracSeconds === 0) {
    return `${yyyy}-${mm}-${dd}`;
  }
  const hh = String(dt.getUTCHours()).padStart(2, '0');
  const mi = String(dt.getUTCMinutes()).padStart(2, '0');
  const ss = String(dt.getUTCSeconds()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`;
}

export function columnLettersToIndex(cellRef: string): number {
  let letters = '';
  for (let i = 0; i < cellRef.length; i++) {
    const c = cellRef[i];
    if (c && c >= 'A' && c <= 'Z') letters += c;
    else if (c && c >= 'a' && c <= 'z') letters += c.toUpperCase();
    else break;
  }
  if (!letters) return -1;
  let index = 0;
  for (let i = 0; i < letters.length; i++) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return index - 1;
}

const utf8Decoder = new TextDecoder('utf-8');

export function readSafeXlsx(bytes: Uint8Array): XlsxWorkbookData {
  if (bytes.byteLength > LIMITS.MAX_FILE_BYTES) {
    throw new Error(`El archivo XLSX excede el límite permitido de ${LIMITS.MAX_FILE_BYTES} bytes.`);
  }

  let entryCount = 0;
  let cumulativeUncompressed = 0;

  const files = unzipSync(bytes, {
    filter(file) {
      entryCount++;
      if (entryCount > LIMITS.MAX_XLSX_ENTRIES) {
        throw new Error(
          `Archivo XLSX rechazado: demasiadas entradas internas (>${LIMITS.MAX_XLSX_ENTRIES}).`
        );
      }
      cumulativeUncompressed += file.originalSize;
      if (cumulativeUncompressed > LIMITS.MAX_XLSX_UNCOMPRESSED_BYTES) {
        throw new Error(
          'Archivo XLSX rechazado por protección anti-ZIP-bomb (tamaño descomprimido excesivo).'
        );
      }
      // Only decompress needed XML parts; never touch VBA macros (vbaProject.bin) or external embeddings
      return (
        file.name === 'xl/workbook.xml' ||
        file.name === 'xl/_rels/workbook.xml.rels' ||
        file.name === 'xl/sharedStrings.xml' ||
        file.name === 'xl/styles.xml' ||
        (file.name.startsWith('xl/worksheets/') && file.name.endsWith('.xml'))
      );
    },
  });

  const wbBytes = files['xl/workbook.xml'];
  if (!wbBytes) {
    throw new Error('Estructura XLSX inválida: falta xl/workbook.xml.');
  }

  const wbXml = parseStrictXml(utf8Decoder.decode(wbBytes));

  // Map r:id -> target path
  const relMap = new Map<string, string>();
  const relBytes = files['xl/_rels/workbook.xml.rels'];
  if (relBytes) {
    const relXml = parseStrictXml(utf8Decoder.decode(relBytes));
    for (const rel of findXmlDescendants(relXml.root, 'Relationship')) {
      const id = getXmlAttr(rel, 'Id');
      const target = getXmlAttr(rel, 'Target');
      if (id && target) {
        const normalized = target.startsWith('/')
          ? target.slice(1)
          : target.startsWith('xl/')
            ? target
            : `xl/${target}`;
        relMap.set(id, normalized);
      }
    }
  }

  // Parse sharedStrings.xml
  const sharedStrings: string[] = [];
  const sstBytes = files['xl/sharedStrings.xml'];
  if (sstBytes) {
    const sstXml = parseStrictXml(utf8Decoder.decode(sstBytes));
    for (const child of sstXml.root.children) {
      if (child.kind === 'element' && localXmlName(child.name) === 'si') {
        const tNodes = findXmlDescendants(child, 't');
        sharedStrings.push(tNodes.map((n) => extractXmlTextContent(n)).join(''));
      }
    }
  }

  // Parse styles.xml to identify date cellXfs indices
  const dateStyleIndices = new Set<number>();
  const stylesBytes = files['xl/styles.xml'];
  if (stylesBytes) {
    const stylesXml = parseStrictXml(utf8Decoder.decode(stylesBytes));
    const customDateFmts = new Set<number>();
    for (const nf of findXmlDescendants(stylesXml.root, 'numFmt')) {
      const id = Number.parseInt(getXmlAttr(nf, 'numFmtId') ?? '', 10);
      const code = getXmlAttr(nf, 'formatCode') ?? '';
      if (!Number.isNaN(id) && isDateFormatCode(code)) {
        customDateFmts.add(id);
      }
    }
    const cellXfsNode = findXmlDescendants(stylesXml.root, 'cellXfs')[0];
    if (cellXfsNode) {
      let xfIdx = 0;
      for (const child of cellXfsNode.children) {
        if (child.kind === 'element' && localXmlName(child.name) === 'xf') {
          const numFmtId = Number.parseInt(getXmlAttr(child, 'numFmtId') ?? '0', 10);
          if (BUILTIN_DATE_NUMFMTS.has(numFmtId) || customDateFmts.has(numFmtId)) {
            dateStyleIndices.add(xfIdx);
          }
          xfIdx++;
        }
      }
    }
  }

  const sheetNodes = findXmlDescendants(wbXml.root, 'sheet');
  if (sheetNodes.length === 0) {
    throw new Error('El libro XLSX no contiene hojas de cálculo.');
  }

  const sheetNames: string[] = [];
  const sheets: Record<string, string[][]> = {};

  sheetNodes.forEach((sheetEl, idx) => {
    const name = getXmlAttr(sheetEl, 'name') ?? `Sheet${idx + 1}`;
    const rId = getXmlAttr(sheetEl, 'id') ?? '';
    const targetPath = relMap.get(rId) ?? `xl/worksheets/sheet${idx + 1}.xml`;
    const wsBytes = files[targetPath];
    sheetNames.push(name);

    if (!wsBytes) {
      sheets[name] = [];
      return;
    }

    const wsXml = parseStrictXml(utf8Decoder.decode(wsBytes));
    const rowElements = findXmlDescendants(wsXml.root, 'row');
    if (rowElements.length > LIMITS.MAX_TABULAR_ROWS + 1) {
      throw new Error(
        `La hoja '${name}' excede el límite de ${LIMITS.MAX_TABULAR_ROWS} filas.`
      );
    }

    const parsedRows: string[][] = [];
    let maxCols = 0;

    for (const rowEl of rowElements) {
      const currentRow: string[] = [];
      let sequentialCol = 0;

      for (const child of rowEl.children) {
        if (child.kind !== 'element' || localXmlName(child.name) !== 'c') continue;
        const cellEl = child as XmlElementNode;
        const ref = getXmlAttr(cellEl, 'r');
        const colIdx = ref ? columnLettersToIndex(ref) : sequentialCol;
        const targetCol = colIdx >= 0 ? colIdx : sequentialCol;
        while (currentRow.length <= targetCol) {
          currentRow.push('');
        }
        sequentialCol = targetCol + 1;

        const cellType = getXmlAttr(cellEl, 't') ?? 'n';
        const styleIdx = Number.parseInt(getXmlAttr(cellEl, 's') ?? '-1', 10);

        // Security rule: NEVER evaluate <f> formulas; read only cached value <v> or inline <is>
        const vNode = cellEl.children.find(
          (n): n is XmlElementNode => n.kind === 'element' && localXmlName(n.name) === 'v'
        );
        const isNode = cellEl.children.find(
          (n): n is XmlElementNode => n.kind === 'element' && localXmlName(n.name) === 'is'
        );

        let val = '';
        if (cellType === 'inlineStr' && isNode) {
          val = findXmlDescendants(isNode, 't')
            .map((tNode) => extractXmlTextContent(tNode))
            .join('');
        } else if (vNode) {
          const rawV = extractXmlTextContent(vNode);
          if (cellType === 's') {
            const sstIdx = Number.parseInt(rawV, 10);
            val = sharedStrings[sstIdx] ?? '';
          } else if (cellType === 'b') {
            val = rawV === '1' || rawV.toLowerCase() === 'true' ? 'true' : 'false';
          } else if (cellType === 'str' || cellType === 'e') {
            val = rawV;
          } else {
            const num = Number(rawV);
            if (!Number.isNaN(num) && dateStyleIndices.has(styleIdx)) {
              val = excelSerialToIsoString(num);
            } else {
              val = rawV;
            }
          }
        }

        currentRow[targetCol] = val;
      }

      if (currentRow.length > maxCols) maxCols = currentRow.length;
      parsedRows.push(currentRow);
    }

    // Normalize row lengths to maxCols
    for (const r of parsedRows) {
      while (r.length < maxCols) {
        r.push('');
      }
    }
    sheets[name] = parsedRows;
  });

  return { sheetNames, sheets };
}

/**
 * Helper to construct a valid minimal OOXML .xlsx byte array for deterministic tests.
 */
export function buildSimpleXlsxBytes(sheets: XlsxSheetRaw[]): Uint8Array {
  const escapeXml = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const colLetter = (idx: number): string => {
    let n = idx + 1;
    let out = '';
    while (n > 0) {
      const rem = (n - 1) % 26;
      out = String.fromCharCode(65 + rem) + out;
      n = Math.floor((n - 1) / 26);
    }
    return out;
  };

  const archive: Record<string, Uint8Array> = {};
  const wbSheetsXml = sheets
    .map(
      (s, i) =>
        `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
    )
    .join('');

  const wbRelsXml = sheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join('');

  archive['xl/workbook.xml'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${wbSheetsXml}</sheets></workbook>`
  );
  archive['xl/_rels/workbook.xml.rels'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${wbRelsXml}</Relationships>`
  );

  sheets.forEach((sheet, idx) => {
    const rowsXml = sheet.rows
      .map((row, rIdx) => {
        const cellsXml = row
          .map((cell, cIdx) => {
            const ref = `${colLetter(cIdx)}${rIdx + 1}`;
            if (cell === '') return `<c r="${ref}"/>`;
            if (/^-?\d+(\.\d+)?$/.test(cell)) {
              return `<c r="${ref}" t="n"><v>${cell}</v></c>`;
            }
            return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(cell)}</t></is></c>`;
          })
          .join('');
        return `<row r="${rIdx + 1}">${cellsXml}</row>`;
      })
      .join('');
    archive[`xl/worksheets/sheet${idx + 1}.xml`] = strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowsXml}</sheetData></worksheet>`
    );
  });

  return zipSync(archive);
}
