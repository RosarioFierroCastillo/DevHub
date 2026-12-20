import Papa from 'papaparse';
import { fail, ok, type ToolResult } from '@/core/contracts';
import { checkTextSizeLimit, formatBytes, LIMITS } from '@/core/limits';
import { sanitizeSpreadsheetCell } from '@/core/security';

export type LogLevel = 'FATAL' | 'ERROR' | 'WARN' | 'INFO' | 'DEBUG' | 'TRACE' | 'UNKNOWN';

export interface ParsedLogEntry {
  lineNumber: number;
  recognized: boolean;
  format: 'iso' | 'jsonl' | 'syslog' | 'access' | 'unrecognized';
  timestamp: string | null;
  level: LogLevel;
  source: string | null;
  message: string;
  raw: string;
}

export interface LogAnalyzeFilter {
  levels: LogLevel[];
  sourceQuery: string;
  messageQuery: string;
}

export interface GroupedMessageSummary {
  signature: string;
  level: LogLevel;
  count: number;
  firstLine: number;
  lastLine: number;
}

export interface LogAnalyzerOutput {
  totalLines: number;
  recognizedLines: number;
  unrecognizedLines: number;
  countsByLevel: Record<LogLevel, number>;
  entries: ParsedLogEntry[];
  filteredEntries: ParsedLogEntry[];
  groupedMessages: GroupedMessageSummary[];
  exportCsv: string;
  exportJson: string;
}

export const ALL_LOG_LEVELS: LogLevel[] = [
  'FATAL',
  'ERROR',
  'WARN',
  'INFO',
  'DEBUG',
  'TRACE',
  'UNKNOWN',
];

function normalizeLevel(raw: string): LogLevel {
  const u = raw.trim().toUpperCase();
  if (u === 'FATAL' || u === 'CRITICAL' || u === 'CRIT' || u === 'EMERG' || u === 'ALERT') {
    return 'FATAL';
  }
  if (u === 'ERROR' || u === 'ERR' || u === 'SEVERE' || u === 'FAIL') return 'ERROR';
  if (u === 'WARN' || u === 'WARNING') return 'WARN';
  if (u === 'INFO' || u === 'INFORMATION' || u === 'NOTICE') return 'INFO';
  if (u === 'DEBUG' || u === 'DBG') return 'DEBUG';
  if (u === 'TRACE' || u === 'VERBOSE' || u === 'VRB') return 'TRACE';
  return 'UNKNOWN';
}

const ISO_BRACKET_RE =
  /^(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:[.,]\d{1,6})?(?:Z|[+-]\d{2}:?\d{2})?)\s+\[?([A-Za-z]{3,11})\]?\s+(?:\[([^\]]+)\]|([A-Za-z0-9_.-]+)\s+-\s+)?(.*)$/;

const ACCESS_LOG_RE =
  /^(\S+)\s+\S+\s+\S+\s+\[([^\]]+)\]\s+"([A-Z]+\s+[^"]+)"\s+(\d{3})\s+(\S+)/;

const SYSLOG_RE =
  /^([A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2})\s+(\S+)\s+([A-Za-z0-9_.-]+)(?:\[\d+\])?:\s*(.*)$/;

function parseSingleLine(rawLine: string, lineNumber: number): ParsedLogEntry {
  const trimmed = rawLine.trim();

  // 1. JSON Lines
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const ts = obj.timestamp ?? obj.time ?? obj['@t'] ?? obj.ts ?? null;
      const lvlRaw = obj.level ?? obj.lvl ?? obj.severity ?? obj['@l'] ?? null;
      const src = obj.logger ?? obj.source ?? obj.service ?? obj.component ?? null;
      const msg = obj.message ?? obj.msg ?? obj['@m'] ?? trimmed;
      return {
        lineNumber,
        recognized: true,
        format: 'jsonl',
        timestamp: typeof ts === 'string' || typeof ts === 'number' ? String(ts) : null,
        level: typeof lvlRaw === 'string' ? normalizeLevel(lvlRaw) : 'INFO',
        source: typeof src === 'string' ? src : null,
        message: typeof msg === 'string' ? msg : JSON.stringify(msg),
        raw: rawLine,
      };
    } catch {
      // Fall through if invalid JSON
    }
  }

  // 2. ISO-8601 structured application log
  const isoMatch = ISO_BRACKET_RE.exec(rawLine);
  if (isoMatch) {
    const level = normalizeLevel(isoMatch[2] ?? '');
    if (level !== 'UNKNOWN') {
      return {
        lineNumber,
        recognized: true,
        format: 'iso',
        timestamp: isoMatch[1] ?? null,
        level,
        source: isoMatch[3] ?? isoMatch[4] ?? null,
        message: (isoMatch[5] ?? '').trim(),
        raw: rawLine,
      };
    }
  }

  // 3. Common / Combined HTTP Access Log
  const accessMatch = ACCESS_LOG_RE.exec(rawLine);
  if (accessMatch) {
    const status = Number.parseInt(accessMatch[4] ?? '200', 10);
    const level: LogLevel = status >= 500 ? 'ERROR' : status >= 400 ? 'WARN' : 'INFO';
    return {
      lineNumber,
      recognized: true,
      format: 'access',
      timestamp: accessMatch[2] ?? null,
      level,
      source: accessMatch[1] ?? null,
      message: `${accessMatch[3]} -> HTTP ${status} (${accessMatch[5]} bytes)`,
      raw: rawLine,
    };
  }

  // 4. Syslog RFC 3164
  const sysMatch = SYSLOG_RE.exec(rawLine);
  if (sysMatch) {
    const body = sysMatch[4] ?? '';
    let inferredLevel: LogLevel = 'INFO';
    if (/\b(emerg|panic|fatal|crit)\b/i.test(body)) inferredLevel = 'FATAL';
    else if (/\b(error|err|failed|failure)\b/i.test(body)) inferredLevel = 'ERROR';
    else if (/\b(warn|warning)\b/i.test(body)) inferredLevel = 'WARN';

    return {
      lineNumber,
      recognized: true,
      format: 'syslog',
      timestamp: sysMatch[1] ?? null,
      level: inferredLevel,
      source: `${sysMatch[2]}/${sysMatch[3]}`,
      message: body,
      raw: rawLine,
    };
  }

  // 5. Unrecognized line: preserve 100% faithfully without inventing data!
  return {
    lineNumber,
    recognized: false,
    format: 'unrecognized',
    timestamp: null,
    level: 'UNKNOWN',
    source: null,
    message: rawLine,
    raw: rawLine,
  };
}

function normalizeSignature(message: string): string {
  return message
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '<UUID>')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, '<IP>')
    .replace(/\b\d+\b/g, '<N>')
    .trim()
    .slice(0, 180);
}

export function analyzeLogs(
  input: string,
  filter?: Partial<LogAnalyzeFilter>
): ToolResult<LogAnalyzerOutput> {
  const sizeCheck = checkTextSizeLimit(input, LIMITS.MAX_TEXT_BYTES);
  if (!sizeCheck.allowed) {
    return fail(
      'LOG_TOO_LARGE',
      `El archivo de log supera el límite de ${formatBytes(sizeCheck.maxBytes)}.`
    );
  }

  if (input.trim().length === 0) {
    return fail('LOG_EMPTY', 'Pega o carga líneas de log para analizar.');
  }

  const rawLines = input.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  // Drop trailing empty newline after last EOL if present
  if (rawLines.length > 1 && rawLines[rawLines.length - 1] === '') {
    rawLines.pop();
  }

  const countsByLevel: Record<LogLevel, number> = {
    FATAL: 0,
    ERROR: 0,
    WARN: 0,
    INFO: 0,
    DEBUG: 0,
    TRACE: 0,
    UNKNOWN: 0,
  };

  let recognizedLines = 0;
  let unrecognizedLines = 0;

  const entries = rawLines.map((line, idx) => {
    const parsed = parseSingleLine(line, idx + 1);
    countsByLevel[parsed.level]++;
    if (parsed.recognized) recognizedLines++;
    else unrecognizedLines++;
    return parsed;
  });

  const activeLevels = new Set<LogLevel>(filter?.levels ?? ALL_LOG_LEVELS);
  const srcQuery = (filter?.sourceQuery ?? '').trim().toLowerCase();
  const msgQuery = (filter?.messageQuery ?? '').trim().toLowerCase();

  const filteredEntries = entries.filter((e) => {
    if (!activeLevels.has(e.level)) return false;
    if (srcQuery && !(e.source ?? '').toLowerCase().includes(srcQuery)) return false;
    if (
      msgQuery &&
      !e.message.toLowerCase().includes(msgQuery) &&
      !e.raw.toLowerCase().includes(msgQuery)
    ) {
      return false;
    }
    return true;
  });

  const groupMap = new Map<string, GroupedMessageSummary>();
  for (const e of filteredEntries) {
    const sig = `${e.level}::${normalizeSignature(e.message)}`;
    const existing = groupMap.get(sig);
    if (existing) {
      existing.count++;
      existing.lastLine = e.lineNumber;
    } else {
      groupMap.set(sig, {
        signature: normalizeSignature(e.message),
        level: e.level,
        count: 1,
        firstLine: e.lineNumber,
        lastLine: e.lineNumber,
      });
    }
  }

  const groupedMessages = Array.from(groupMap.values()).sort((a, b) => b.count - a.count);

  const csvRows: string[][] = [
    ['line', 'recognized', 'format', 'timestamp', 'level', 'source', 'message'],
    ...filteredEntries.map((e) => [
      String(e.lineNumber),
      String(e.recognized),
      e.format,
      sanitizeSpreadsheetCell(e.timestamp ?? '', true),
      e.level,
      sanitizeSpreadsheetCell(e.source ?? '', true),
      sanitizeSpreadsheetCell(e.message, true),
    ]),
  ];

  const warnings: string[] = [];
  if (unrecognizedLines > 0) {
    warnings.push(
      `${unrecognizedLines} línea(s) no coincidieron con un formato estructurado conocido (p. ej. trazas multilínea) y se conservaron intactas como UNKNOWN.`
    );
  }

  return ok(
    {
      totalLines: entries.length,
      recognizedLines,
      unrecognizedLines,
      countsByLevel,
      entries,
      filteredEntries,
      groupedMessages,
      exportCsv: Papa.unparse(csvRows),
      exportJson: JSON.stringify(filteredEntries, null, 2),
    },
    warnings
  );
}
