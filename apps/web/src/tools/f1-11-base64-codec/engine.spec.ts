import { samplePng } from '@/core/files/binary';
import { describe, expect, it } from 'vitest';
import { LIMITS } from '@/core/limits';
import {
  decodeBase64ToBytes,
  encodeBytesToBase64Raw,
  executeBase64,
  type Base64ErrorDetails,
} from './engine';
import { F111_SAMPLE_ENCODED, F111_SAMPLE_UTF8_TEXT } from './samples';

describe('F1-11 Base64 Encoder & Decoder Engine', () => {
  it('matches official RFC 4648 Section 10 test vectors', () => {
    const vectors: Array<[string, string]> = [
      ['f', 'Zg=='],
      ['fo', 'Zm8='],
      ['foo', 'Zm9v'],
      ['foob', 'Zm9vYg=='],
      ['fooba', 'Zm9vYmE='],
      ['foobar', 'Zm9vYmFy'],
    ];

    expect(encodeBytesToBase64Raw(new Uint8Array(0))).toBe('');

    for (const [plain, encoded] of vectors) {
      const enc = executeBase64(plain, { direction: 'encode', variant: 'standard', padding: true });
      expect(enc.ok).toBe(true);
      if (enc.ok) {
        expect(enc.data.textOutput).toBe(encoded);
      }

      const dec = executeBase64(encoded, { direction: 'decode', variant: 'standard' });
      expect(dec.ok).toBe(true);
      if (dec.ok) {
        expect(dec.data.textOutput).toBe(plain);
      }
    }
  });

  it('performs lossless round-trip of full Unicode (accents, emojis, CJK)', () => {
    const unicodeText = F111_SAMPLE_UTF8_TEXT;
    const encoded = executeBase64(unicodeText, { direction: 'encode', variant: 'standard' });
    expect(encoded.ok).toBe(true);
    if (!encoded.ok) return;

    expect(encoded.data.textOutput).toBe(F111_SAMPLE_ENCODED);

    const decoded = executeBase64(encoded.data.textOutput ?? '', {
      direction: 'decode',
      variant: 'standard',
      decodeTarget: 'utf8',
    });
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.data.textOutput).toBe(unicodeText);
    }
  });

  it('performs lossless round-trip of arbitrary binary bytes 0x00..0xFF in both standard and url-safe variants', () => {
    const allBytes = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      allBytes[i] = i;
    }

    // Standard with 76-char line wrap
    const stdEnc = executeBase64(
      { kind: 'bytes', bytes: allBytes, fileName: 'probe.bin' },
      { direction: 'encode', variant: 'standard', padding: true, lineWrap76: true }
    );
    expect(stdEnc.ok).toBe(true);
    if (!stdEnc.ok) return;

    const lines = (stdEnc.data.textOutput ?? '').split('\n');
    expect(lines.length).toBeGreaterThan(1);
    expect(lines[0]?.length).toBe(76);

    const stdDec = executeBase64(stdEnc.data.textOutput ?? '', {
      direction: 'decode',
      variant: 'standard',
      decodeTarget: 'binary',
    });
    expect(stdDec.ok).toBe(true);
    if (stdDec.ok) {
      expect(Array.from(stdDec.data.bytes)).toEqual(Array.from(allBytes));
    }

    // URL-safe without padding
    const urlEnc = executeBase64(allBytes, {
      direction: 'encode',
      variant: 'url-safe',
      padding: false,
    });
    expect(urlEnc.ok).toBe(true);
    if (!urlEnc.ok) return;

    const b64Url = urlEnc.data.textOutput ?? '';
    expect(b64Url).not.toContain('+');
    expect(b64Url).not.toContain('/');
    expect(b64Url).not.toContain('=');
    expect(b64Url).toContain('-');
    expect(b64Url).toContain('_');

    const urlDec = executeBase64(b64Url, {
      direction: 'decode',
      variant: 'url-safe',
      decodeTarget: 'binary',
    });
    expect(urlDec.ok).toBe(true);
    if (urlDec.ok) {
      expect(Array.from(urlDec.data.bytes)).toEqual(Array.from(allBytes));
    }
  });

  it('strictly rejects invalid Base64 characters, mismatched variants, corrupt lengths (len % 4 === 1), and bad padding', () => {
    const badChar = executeBase64('Zm9v$YmFy', { direction: 'decode', variant: 'standard' });
    expect(badChar.ok).toBe(false);
    if (!badChar.ok) {
      expect(badChar.code).toBe('INVALID_BASE64_CHAR');
    }

    // URL-safe characters rejected in standard mode with variant hint
    const wrongVariant = executeBase64('ab-_', { direction: 'decode', variant: 'standard' });
    expect(wrongVariant.ok).toBe(false);
    if (!wrongVariant.ok) {
      expect(wrongVariant.code).toBe('INVALID_BASE64_CHAR');
      const details = wrongVariant.details as Base64ErrorDetails;
      expect(details.hintVariant).toBe('url-safe');
    }

    // Corrupt length % 4 === 1
    const corruptLen = executeBase64('abcde', { direction: 'decode', variant: 'standard' });
    expect(corruptLen.ok).toBe(false);
    if (!corruptLen.ok) {
      expect(corruptLen.code).toBe('INVALID_BASE64_LENGTH');
    }

    // Invalid padding (3 '=' or mid-string '=')
    const badPad1 = decodeBase64ToBytes('Z===');
    expect(badPad1.ok).toBe(false);
    if (!badPad1.ok) {
      expect(badPad1.code).toBe('INVALID_BASE64_PADDING');
    }

    const badPad2 = decodeBase64ToBytes('Zg=a');
    expect(badPad2.ok).toBe(false);
    if (!badPad2.ok) {
      expect(badPad2.code).toBe('INVALID_BASE64_PADDING');
    }
  });

  it('rejects non-UTF-8 binary sequences when decoding to UTF-8 text (fatal TextDecoder) while providing raw bytes in details', () => {
    const nonUtf8Bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0xff, 0xfe, 0x00]);
    const b64 = encodeBytesToBase64Raw(nonUtf8Bytes);

    const utf8Attempt = executeBase64(b64, {
      direction: 'decode',
      decodeTarget: 'utf8',
    });
    expect(utf8Attempt.ok).toBe(false);
    if (!utf8Attempt.ok) {
      expect(utf8Attempt.code).toBe('INVALID_UTF8_BYTES');
      const details = utf8Attempt.details as Base64ErrorDetails;
      expect(details.byteLength).toBe(nonUtf8Bytes.byteLength);
      expect(Array.from(details.bytes ?? [])).toEqual(Array.from(nonUtf8Bytes));
    }

    // Succeeds cleanly when decodeTarget is 'binary'
    const binAttempt = executeBase64(b64, {
      direction: 'decode',
      decodeTarget: 'binary',
    });
    expect(binAttempt.ok).toBe(true);
    if (binAttempt.ok) {
      expect(binAttempt.data.isUtf8Valid).toBe(false);
      expect(binAttempt.data.textOutput).toBeNull();
      expect(Array.from(binAttempt.data.bytes)).toEqual(Array.from(nonUtf8Bytes));
    }
  });

  it('keeps HTML/script payloads as inert plain text strings without sanitizing/mutating bytes', () => {
    const xssPayload = '<script>alert("xss")</script><img src=x onerror=alert(1)>';
    const enc = executeBase64(xssPayload, { direction: 'encode' });
    expect(enc.ok).toBe(true);
    if (!enc.ok) return;

    const dec = executeBase64(enc.data.textOutput ?? '', {
      direction: 'decode',
      decodeTarget: 'utf8',
    });
    expect(dec.ok).toBe(true);
    if (dec.ok) {
      expect(dec.data.textOutput).toBe(xssPayload);
    }
  });

  it('enforces LIMITS.MAX_TEXT_BYTES for text and LIMITS.MAX_FILE_BYTES for binary files', () => {
    const empty = executeBase64('', { direction: 'encode' });
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.code).toBe('EMPTY_INPUT');
    }

    const oversizedText = 'A'.repeat(LIMITS.MAX_TEXT_BYTES + 4);
    const encTooLarge = executeBase64(oversizedText, { direction: 'encode' });
    expect(encTooLarge.ok).toBe(false);
    if (!encTooLarge.ok) {
      expect(encTooLarge.code).toBe('INPUT_TOO_LARGE');
    }

    const decTooLarge = executeBase64(oversizedText, {
      direction: 'decode',
      decodeTarget: 'utf8',
    });
    expect(decTooLarge.ok).toBe(false);
    if (!decTooLarge.ok) {
      expect(decTooLarge.code).toBe('INPUT_TOO_LARGE');
    }

    const oversizedFile = new Uint8Array(LIMITS.MAX_FILE_BYTES + 1);
    const fileTooLarge = executeBase64(oversizedFile, { direction: 'encode' });
    expect(fileTooLarge.ok).toBe(false);
    if (!fileTooLarge.ok) {
      expect(fileTooLarge.code).toBe('FILE_TOO_LARGE');
    }
  });

  it('writes a data: URI with the type of the content, and reads it back', () => {
    const png = samplePng(8, 8);
    const encoded = executeBase64({ kind: 'bytes', bytes: png, fileName: 'a.dat', mimeType: '' }, { direction: 'encode', dataUri: true, padding: false, lineWrap76: true });
    if (!encoded.ok) throw new Error(encoded.message);
    expect(encoded.data.textOutput).toMatch(/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/);
    const decoded = executeBase64(encoded.data.textOutput!, { direction: 'decode', decodeTarget: 'auto' });
    expect(decoded).toMatchObject({ data: { isFile: true, suggestedFileName: 'decoded.png', suggestedMimeType: 'image/png' } });
    expect(decoded.ok && [...decoded.data.bytes]).toEqual([...png]);
  });

  it('decides between text and file by the content, but respects a chosen name', () => {
    const auto = { direction: 'decode', decodeTarget: 'auto' } as const;
    expect(executeBase64('SG9sYSBtdW5kbw==', auto)).toMatchObject({ data: { isFile: false, textOutput: 'Hola mundo' } });
    expect(executeBase64('/////w==', auto)).toMatchObject({ data: { isFile: true, suggestedFileName: 'decoded.bin' } });
    expect(executeBase64('JVBERi0xLjcK', { ...auto, outputFileName: 'recibo.pdf' })).toMatchObject({ data: { isFile: true, suggestedFileName: 'recibo.pdf', suggestedMimeType: 'application/pdf' } });
  });
});
