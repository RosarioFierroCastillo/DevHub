import { sanitizeSpreadsheetCell } from '@/core/security';

/** Text typed by the user must not change the structure of the generated Markdown table */
export function markdownTable(headers: string[], rows: string[][]): string {
  const cell = (s: string) => s.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
  const line = (cells: string[]) => `| ${cells.map(cell).join(' | ')} |`;
  return [line(headers), `| ${headers.map(() => '---').join(' | ')} |`, ...rows.map(line)].join('\n');
}

export function toCsv(rows: string[][]): string {
  return rows.map((r) => r.map((v) => {
    const s = sanitizeSpreadsheetCell(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(',')).join('\r\n');
}

export const nonEmptyLines = (text: string): string[] => text.split(/\r\n|\n|\r/).map((l) => l.trim()).filter(Boolean);
