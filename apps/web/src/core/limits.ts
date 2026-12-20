export const LIMITS = {
  /** 2 MiB maximum text input for text/code/log tools */
  MAX_TEXT_BYTES: 2 * 1024 * 1024,
  /** 20 MiB maximum tabular text input (CSV/TSV/JSON) */
  MAX_TABULAR_BYTES: 20 * 1024 * 1024,
  /** 50,000 maximum tabular rows */
  MAX_TABULAR_ROWS: 50_000,
  /** 25 MiB maximum per uploaded file */
  MAX_FILE_BYTES: 25 * 1024 * 1024,
  /** 60 MiB maximum uncompressed OOXML payload inside .xlsx (anti-ZIP-bomb) */
  MAX_XLSX_UNCOMPRESSED_BYTES: 60 * 1024 * 1024,
  /** Maximum ZIP entries inside .xlsx archive */
  MAX_XLSX_ENTRIES: 256,
  /** 50,000 maximum generated SQL rows/items */
  MAX_SQL_ROWS: 50_000,
  /** 1,000 ms default Regex evaluation CPU budget */
  DEFAULT_REGEX_TIMEOUT_MS: 1_000,
  /** Character threshold to prompt before overwriting existing input */
  LARGE_INPUT_CONFIRM_CHARS: 2_000,
  /** Maximum GUID or password batch count */
  MAX_SECRET_BATCH_COUNT: 5_000,
} as const;

const utf8Encoder = new TextEncoder();

export function getUtf8ByteLength(value: string): number {
  return utf8Encoder.encode(value).byteLength;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

export function checkTextSizeLimit(
  value: string,
  maxBytes: number = LIMITS.MAX_TEXT_BYTES
): { allowed: true; bytes: number } | { allowed: false; bytes: number; maxBytes: number } {
  const bytes = getUtf8ByteLength(value);
  if (bytes > maxBytes) {
    return { allowed: false, bytes, maxBytes };
  }
  return { allowed: true, bytes };
}
