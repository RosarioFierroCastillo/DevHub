import { ok, type ToolResult } from '@/core/contracts';
import { sniffType } from '@/core/files/binary';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { detectDelimiter, parseTabularText } from '@/core/tabular/tabularImporter';
import { parseStrictXml } from '@/core/xml/strictXml';
import { guardText, splitLines } from '@/tools/f2-05-text-operations/engine';
import { parseLocalDate } from '@/tools/f2-03-sql-dates-where/engine';
import type { DetectedFormat } from './formats';

export interface Candidate {
  format: DetectedFormat;
  /** 3: a parser accepted it. 2: strong structure. 1: compatible but ambiguous */
  confidence: 1 | 2 | 3;
  reason: string;
}

const tryJson = (s: string): unknown => {
  try {
    return JSON.parse(s) as unknown;
  } catch {
    return undefined;
  }
};
const isContainer = (v: unknown) => typeof v === 'object' && v !== null;

function decodeBase64(s: string): Uint8Array | null {
  try {
    return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}
function printable(b: Uint8Array): boolean {
  try {
    // eslint-disable-next-line no-control-regex
    return b.length > 0 && !/[\u0000-\u0008\u000e-\u001f]/.test(new TextDecoder('utf-8', { fatal: true }).decode(b));
  } catch {
    return false;
  }
}

/** Every check runs; ties are broken by this fixed order */
const PRECEDENCE: DetectedFormat[] = ['jwt', 'certificate', 'json', 'jsonl', 'xml', 'html', 'guid', 'cron', 'ip', 'url', 'log', 'sql', 'csv', 'date', 'timestamp', 'base64', 'hex', 'list'];

export function detectFormats(input: string, tr: Tr = ES): ToolResult<Candidate[]> {
  const bad = guardText(input, tr);
  if (bad) return bad;
  const text = input.replace(/^\ufeff/, '').trim();
  const lines = splitLines(text).map((l) => l.trim()).filter(Boolean);
  const sample = lines.slice(0, 200);
  const every = (test: (l: string) => boolean) => sample.length > 0 && sample.every(test);
  const out: Candidate[] = [];
  const add = (format: DetectedFormat, confidence: Candidate['confidence'], es: string, en: string) => out.push({ format, confidence, reason: tr(es, en) });

  const jwt = /^([\w-]+)\.([\w-]+)\.[\w-]*$/.exec(text);
  if (jwt) {
    const head = decodeBase64(jwt[1]!);
    if (head && isContainer(tryJson(new TextDecoder().decode(head)))) add('jwt', 3, 'Tres partes y un encabezado JSON válido.', 'Three parts and a valid JSON header.');
  }
  if (/-----BEGIN CERTIFICATE-----/.test(text)) add('certificate', 3, 'Contiene un bloque de certificado PEM.', 'Contains a PEM certificate block.');
  const json = tryJson(text);
  if (isContainer(json)) add('json', 3, 'El analizador JSON lo aceptó.', 'The JSON parser accepted it.');
  else if (/^[{[]/.test(text) && /[}\]]$/.test(text) && /["']\s*:|^\[/.test(text)) add('json', 1, 'Parece JSON, pero tiene errores de sintaxis.', 'Looks like JSON but has syntax errors.');
  if (lines.length > 1 && !isContainer(json) && every((l) => isContainer(tryJson(l)))) add('jsonl', 3, 'Cada línea es un JSON válido.', 'Each line is valid JSON.');
  if (/^<!doctype html|^<html[\s>]/i.test(text)) add('html', 3, 'Empieza como documento HTML.', 'Starts as an HTML document.');
  else if (text.startsWith('<')) {
    try {
      parseStrictXml(text);
      add('xml', 3, 'El analizador XML lo aceptó.', 'The XML parser accepted it.');
    } catch {
      add('xml', 1, 'Tiene etiquetas, pero no es XML válido.', 'Has tags but is not valid XML.');
      if (/<(?:div|p|span|a|table|ul|br|img|h[1-6])\b/i.test(text)) add('html', 2, 'Usa etiquetas comunes de HTML.', 'Uses common HTML tags.');
    }
  }
  if (every((l) => /^\{?[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\}?[,;]?$/i.test(l))) add('guid', 3, 'Todos los valores son GUID.', 'All values are GUIDs.');
  if (lines.length === 1 && /^(?:(?:[\d*]+(?:[-/,][\d*]+)*|\?)\s+){2,}(?:[\dA-Z*?#]+(?:[-/,#][\dA-Z*]+)*\s*){2,5}$/i.test(text) && [5, 6, 7].includes(text.split(/\s+/).length) && /[*?]/.test(text)) add('cron', 2, 'Tiene los campos de una expresión cron.', 'Has the fields of a cron expression.');
  if (every((l) => /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?!$)|(?=\/|$))){4}(?:\/\d{1,2})?$/.test(l))) add('ip', 3, 'Todos los valores son direcciones IPv4.', 'All values are IPv4 addresses.');
  if (every((l) => /^https?:\/\/[^\s]+$/i.test(l))) add('url', 3, 'Todos los valores son direcciones web.', 'All values are web addresses.');

  const logLine = /^(?:<\d+>)?\W{0,2}(?:\d{4}[-/]\d{2}[-/]\d{2}[T ]\d{2}:\d{2}|\d{2}[-/]\w{2,3}[-/]\d{4}[: ]\d{2}:\d{2}|[A-Z][a-z]{2}\s+\d{1,2} \d{2}:\d{2}:\d{2})|\b(?:TRACE|DEBUG|INFO|WARN(?:ING)?|ERROR|FATAL|CRITICAL)\b/;
  const logs = sample.filter((l) => logLine.test(l) && l.length > 24).length;
  if (logs > 0 && logs >= sample.length * 0.5) add('log', logs === sample.length && lines.length > 1 ? 2 : 1, `${logs} de ${sample.length} líneas tienen fecha o nivel de log.`, `${logs} of ${sample.length} lines have a log date or level.`);

  const sql = text.replace(/^(?:\s*--[^\n]*\n|\s*\/\*[\s\S]*?\*\/)+/, '').trim();
  if (/^(?:SELECT\b[\s\S]+\bFROM\b|INSERT\s+INTO\b|UPDATE\b[\s\S]+\bSET\b|DELETE\s+FROM\b|(?:CREATE|ALTER|DROP)\s+(?:OR\s+(?:REPLACE|ALTER)\s+)?(?:UNIQUE\s+)?(?:TABLE|VIEW|INDEX|PROC(?:EDURE)?|FUNCTION|DATABASE|SCHEMA)\b|WITH\s+\w+\s+AS\s*\(|MERGE\s+(?:INTO\s+)?\w|DECLARE\s+@)/i.test(sql)) add('sql', 2, 'Empieza con una instrucción SQL completa.', 'Starts with a complete SQL statement.');
  else if (/^SELECT\b|\bWHERE\b[\s\S]*(?:=|\bIN\b)/i.test(sql)) add('sql', 1, 'Contiene fragmentos de SQL.', 'Contains SQL fragments.');

  if (lines.length > 1 && !out.some((c) => c.confidence === 3)) {
    const delimiter = detectDelimiter(text);
    if (lines[0]!.includes(delimiter)) {
      const parsed = parseTabularText(text, { hasHeader: true });
      if (parsed.ok && parsed.data.columns.length > 1 && parsed.warnings.length === 0) {
        const name = { ',': tr('coma', 'comma'), ';': tr('punto y coma', 'semicolon'), '\t': tr('tabulador', 'tab'), '|': tr('barra', 'pipe') }[delimiter];
        add('csv', 2, `${parsed.data.columns.length} columnas constantes separadas por ${name}.`, `${parsed.data.columns.length} consistent columns separated by ${name}.`);
      } else add('csv', 1, 'Usa separadores, pero las columnas no son constantes.', 'Uses delimiters but columns are not consistent.');
    }
  }
  const slash = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/;
  if (every((l) => parseLocalDate(l) !== null || /^\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:?\d{2})$/.test(l))) add('date', 3, 'Todos los valores son fechas ISO.', 'All values are ISO dates.');
  else if (every((l) => slash.test(l))) {
    const parts = sample.map((l) => slash.exec(l)!.slice(1, 3).map(Number) as [number, number]);
    const dmy = parts.every(([a, b]) => a >= 1 && a <= 31 && b >= 1 && b <= 12);
    const mdy = parts.every(([a, b]) => a >= 1 && a <= 12 && b >= 1 && b <= 31);
    if (dmy && mdy) add('date', 1, 'Fechas ambiguas: puede ser día/mes o mes/día.', 'Ambiguous dates: could be day/month or month/day.');
    else if (dmy || mdy) add('date', 2, dmy ? 'Fechas en orden día/mes/año.' : 'Fechas en orden mes/día/año.', dmy ? 'Dates in day/month/year order.' : 'Dates in month/day/year order.');
  }
  if (every((l) => /^(?:1\d{9}|1\d{12})$/.test(l))) add('timestamp', 2, 'Números en el rango de fechas Unix recientes.', 'Numbers in the range of recent Unix timestamps.');

  const compact = text.replace(/\s/g, '');
  if (/^[0-9a-f]+$/i.test(compact) && compact.length >= 8 && compact.length % 2 === 0 && !/^\d+$/.test(compact)) add('hex', [32, 40, 64, 128].includes(compact.length) && lines.length === 1 ? 2 : 1, `${compact.length / 2} bytes en hexadecimal; con 32, 40, 64 o 128 caracteres suele ser un hash.`, `${compact.length / 2} bytes in hexadecimal; 32, 40, 64 or 128 characters is usually a hash.`);
  if (/^[A-Za-z0-9+/_-]+={0,2}$/.test(compact) && compact.length >= 8 && compact.length % 4 !== 1 && !/^\d+$/.test(compact) && (lines.length === 1 || lines.slice(0, -1).every((l) => l.length === lines[0]!.length))) {
    const bytes = decodeBase64(compact);
    if (bytes && sniffType(bytes) !== 'unknown') add('base64', 3, `Al decodificar aparece un archivo ${sniffType(bytes).toUpperCase()}.`, `Decoding reveals a ${sniffType(bytes).toUpperCase()} file.`);
    else if (bytes && printable(bytes)) add('base64', 2, 'Al decodificar se obtiene texto legible.', 'Decoding yields readable text.');
    else if (bytes && (compact.endsWith('=') || /[+/]/.test(compact))) add('base64', 1, 'Usa el alfabeto Base64, pero el contenido no es texto.', 'Uses the Base64 alphabet but the content is not text.');
  }
  if (lines.length > 1 && !out.some((c) => ['json', 'xml', 'html', 'jsonl', 'certificate'].includes(c.format))) {
    const short = sample.every((l) => l.length <= 100) && !out.some((c) => c.format === 'csv' && c.confidence > 1);
    add('list', short ? 2 : 1, `${lines.length} líneas con un valor cada una.`, `${lines.length} lines with one value each.`);
  } else if (lines.length === 1 && out.every((c) => c.confidence < 2) && text.split(/[,;|\t]/).length > 2) add('list', 1, 'Varios valores en una línea.', 'Several values on one line.');

  out.sort((a, b) => b.confidence - a.confidence || PRECEDENCE.indexOf(a.format) - PRECEDENCE.indexOf(b.format));
  const tie = out.length > 1 && out[0]!.confidence === out[1]!.confidence;
  return ok(out, [
    ...(out.length === 0 ? [tr('No se reconoció ningún formato. Elígelo manualmente.', 'No format was recognized. Choose it manually.')] : []),
    ...(tie || out[0]?.confidence === 1 ? [tr('Resultado ambiguo: confirma el formato en la lista.', 'Ambiguous result: confirm the format in the list.')] : []),
  ]);
}
