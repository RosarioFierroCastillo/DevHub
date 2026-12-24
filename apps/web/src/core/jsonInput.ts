import { ok, type ToolResult } from '@/core/contracts';
import { formatJson } from '@/tools/f1-07-json-formatter/engine';

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };

export function isJsonObject(v: JsonValue): v is { [key: string]: JsonValue } {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Strict RFC 8259 parsing on top of the F1-07 parser. With `exactNumbers`, numbers that
 * JavaScript cannot represent exactly are rejected instead of being silently rounded.
 */
export function parseJsonInput(text: string, exactNumbers: boolean): ToolResult<JsonValue> {
  const checked = formatJson(text, {
    mode: 'minify',
    indent: 2,
    sortKeys: false,
    duplicateKeyPolicy: 'reject',
    largeNumberPolicy: exactNumbers ? 'reject' : 'preserve-warn',
  });
  if (!checked.ok) return checked;
  return ok(JSON.parse(checked.data.formatted) as JsonValue, checked.warnings);
}
