import { describe, expect, it } from 'vitest';
import { LIMITS } from '@/core/limits';
import { formatJson, inspectJsonNumberPrecision, type JsonErrorDetails } from './engine';
import { F107_SAMPLES } from './samples';

describe('F1-07 JSON Formatter & Validator Engine', () => {
  it('formats valid minified JSON into pretty 2-space, 4-space, and tab indentations', () => {
    const raw = '{"b":true,"a":[1,null,"hola"]}';

    const pretty2 = formatJson(raw, { mode: 'pretty', indent: 2 });
    expect(pretty2.ok).toBe(true);
    if (pretty2.ok) {
      expect(pretty2.data.formatted).toBe(
        '{\n  "b": true,\n  "a": [\n    1,\n    null,\n    "hola"\n  ]\n}'
      );
      expect(pretty2.warnings).toHaveLength(0);
    }

    const pretty4 = formatJson(raw, { mode: 'pretty', indent: 4 });
    expect(pretty4.ok).toBe(true);
    if (pretty4.ok) {
      expect(pretty4.data.formatted).toContain('\n    "b": true,');
    }

    const prettyTab = formatJson(raw, { mode: 'pretty', indent: 'tab' });
    expect(prettyTab.ok).toBe(true);
    if (prettyTab.ok) {
      expect(prettyTab.data.formatted).toContain('\n\t"b": true,');
    }
  });

  it('minifies pretty JSON and sorts keys deterministically when sortKeys is true', () => {
    const raw = '{\n  "zeta": 1,\n  "alpha": { "d": 4, "c": 3 },\n  "beta": []\n}';
    const res = formatJson(raw, { mode: 'minify', sortKeys: true });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.formatted).toBe('{"alpha":{"c":3,"d":4},"beta":[],"zeta":1}');
    }
  });

  it('prevents silent loss of duplicate keys: rejects by default and preserves with warning when configured', () => {
    const dupJson = '{\n  "id": 100,\n  "name": "first",\n  "id": 200\n}';

    const rejected = formatJson(dupJson); // default duplicateKeyPolicy: 'reject'
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) {
      expect(rejected.code).toBe('DUPLICATE_KEY');
      const details = rejected.details as JsonErrorDetails;
      expect(details.key).toBe('id');
      expect(details.path).toBe('$.id');
      expect(details.position?.line).toBe(4);
      expect(details.position?.column).toBe(3);
      expect(details.firstPosition).toEqual({ line: 2, column: 3 });
    }

    const preserved = formatJson(dupJson, {
      mode: 'minify',
      duplicateKeyPolicy: 'preserve-warn',
    });
    expect(preserved.ok).toBe(true);
    if (preserved.ok) {
      expect(preserved.data.formatted).toBe('{"id":100,"name":"first","id":200}');
      expect(preserved.data.duplicateKeys).toHaveLength(1);
      expect(preserved.warnings.length).toBeGreaterThan(0);
    }
  });

  it('detects duplicate keys even when one uses Unicode escape sequences', () => {
    const escapedDup = '{"key": 1, "\\u006bey": 2}';
    const res = formatJson(escapedDup, { duplicateKeyPolicy: 'reject' });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('DUPLICATE_KEY');
    }
  });

  it('prevents silent truncation of 64-bit integers and high-precision floats', () => {
    const bigNumbersJson =
      '{"int64Max":9223372036854775807,"uint64Max":18446744073709551615,"negInt64":-9223372036854775808,"highDec":0.1234567890123456789012345,"safeDec":19.99}';

    // Default largeNumberPolicy: 'preserve-warn'
    const preserved = formatJson(bigNumbersJson, { mode: 'pretty', indent: 2 });
    expect(preserved.ok).toBe(true);
    if (preserved.ok) {
      expect(preserved.data.formatted).toContain('"int64Max": 9223372036854775807');
      expect(preserved.data.formatted).toContain('"uint64Max": 18446744073709551615');
      expect(preserved.data.formatted).toContain('"negInt64": -9223372036854775808');
      expect(preserved.data.formatted).toContain('"highDec": 0.1234567890123456789012345');
      expect(preserved.data.largeNumbers).toHaveLength(4);
      expect(preserved.warnings.some((w) => w.includes('9223372036854775807'))).toBe(true);
    }

    // Reject policy
    const rejected = formatJson(bigNumbersJson, { largeNumberPolicy: 'reject' });
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) {
      expect(rejected.code).toBe('UNSAFE_NUMBER');
      const details = rejected.details as JsonErrorDetails;
      expect(details.raw).toBe('9223372036854775807');
      expect(details.path).toBe('$.int64Max');
    }
  });

  it('accurately classifies safe vs unsafe IEEE-754 numbers', () => {
    expect(inspectJsonNumberPrecision('9007199254740991').isUnsafe).toBe(false);
    expect(inspectJsonNumberPrecision('-9007199254740991').isUnsafe).toBe(false);
    expect(inspectJsonNumberPrecision('9007199254740992').isUnsafe).toBe(true);
    expect(inspectJsonNumberPrecision('-9007199254740992').isUnsafe).toBe(true);
    expect(inspectJsonNumberPrecision('0.1').isUnsafe).toBe(false);
    expect(inspectJsonNumberPrecision('12.50').isUnsafe).toBe(false);
    expect(inspectJsonNumberPrecision('1e400').isUnsafe).toBe(true);
  });

  it('reports exact line, column, and offset on invalid JSON syntax', () => {
    const trailingComma = '{\n  "a": 1,\n}';
    const res1 = formatJson(trailingComma);
    expect(res1.ok).toBe(false);
    if (!res1.ok) {
      expect(res1.code).toBe('SYNTAX_ERROR');
      const details = res1.details as JsonErrorDetails;
      expect(details.position?.line).toBe(2);
      expect(details.position?.column).toBe(9);
    }

    const leadingZero = '{"num": 01}';
    const res2 = formatJson(leadingZero);
    expect(res2.ok).toBe(false);
    if (!res2.ok) {
      expect(res2.code).toBe('SYNTAX_ERROR');
    }

    const unescapedNewline = '{"text": "line1\nline2"}';
    const res3 = formatJson(unescapedNewline);
    expect(res3.ok).toBe(false);
    if (!res3.ok) {
      expect(res3.code).toBe('SYNTAX_ERROR');
    }

    const trailingGarbage = '{"ok": true} extra';
    const res4 = formatJson(trailingGarbage);
    expect(res4.ok).toBe(false);
    if (!res4.ok) {
      expect(res4.code).toBe('SYNTAX_ERROR');
    }
  });

  it('preserves full Unicode (emojis, accents, CJK) and escape sequences cleanly', () => {
    const unicodeJson = '{"saludo":"¡Hola México! 🚀 漢字","control":"a\\nb\\tc\\"\\\\"}';
    const res = formatJson(unicodeJson, { mode: 'minify' });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.formatted).toBe(unicodeJson);
    }
  });

  it('rejects empty input and oversized payloads (> MAX_TEXT_BYTES)', () => {
    const empty = formatJson('   \n\t  ');
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.code).toBe('EMPTY_INPUT');
    }

    const huge = `"${'x'.repeat(LIMITS.MAX_TEXT_BYTES + 10)}"`;
    const tooLarge = formatJson(huge);
    expect(tooLarge.ok).toBe(false);
    if (!tooLarge.ok) {
      expect(tooLarge.code).toBe('INPUT_TOO_LARGE');
    }
  });

  it('validates synthetic sample payloads cleanly', () => {
    const firstSample = F107_SAMPLES[0];
    expect(firstSample).toBeDefined();
    if (firstSample) {
      const res = formatJson(firstSample.payload);
      expect(res.ok).toBe(true);
    }
  });
});
