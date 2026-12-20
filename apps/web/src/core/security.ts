/**
 * Security utilities for CSV/Excel formula-injection mitigation, HTML escaping,
 * safe filenames, clipboard interaction, and local Blob downloads.
 */

const FORMULA_TRIGGER_REGEX = /^[=+\-@\t\r]/;

/**
 * Mitigates spreadsheet formula injection (CSV/TSV/Excel) by prefixing dangerous leading
 * characters with an apostrophe unless explicit technical export mode is selected AND
 * the value is a valid plain signed number (e.g. -42.5).
 */
export function sanitizeSpreadsheetCell(value: string, safeMode: boolean = true): string {
  if (!safeMode || value.length === 0) {
    return value;
  }
  if (FORMULA_TRIGGER_REGEX.test(value)) {
    // Plain negative/positive numeric literals without formula expressions are safe if pure digits/decimal
    if (/^[+-]\d+(\.\d+)?$/.test(value)) {
      return value;
    }
    return `'${value}`;
  }
  return value;
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeFileName(name: string, fallback: string = 'resultado.txt'): string {
  let cleaned = '';
  for (let i = 0; i < name.length; i++) {
    const ch = name[i] ?? '';
    const code = name.charCodeAt(i);
    if (code <= 0x1f || '<>:"/\\|?*'.includes(ch)) {
      cleaned += '_';
    } else {
      cleaned += ch;
    }
  }
  cleaned = cleaned.replace(/\s+/g, '_').replace(/^\.+/, '').slice(0, 120);
  return cleaned.length > 0 ? cleaned : fallback;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback intentionally omitted if permission denied; return false cleanly
      return false;
    }
  }
  return false;
}

export function downloadBlob(content: BlobPart, fileName: string, mimeType: string): void {
  const safeName = sanitizeFileName(fileName);
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = safeName;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
