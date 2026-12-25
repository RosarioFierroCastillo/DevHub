import { fail, ok, type ToolResult } from '@/core/contracts';
import { cleanBase64, detectFormat } from '@/core/files/base64Text';
import { checkTextSizeLimit, formatBytes, getUtf8ByteLength } from '@/core/limits';
import { sanitizeFileName } from '@/core/security';
import {
  BASE64_LIMITS,
  DEFAULT_BASE64_OPTIONS,
  type Base64CodecOptions,
  type Base64CodecOutput,
  type Base64ErrorDetails,
  type Base64InputPayload,
  type Base64Variant,
} from './schema';

export * from './schema';

const STANDARD_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const URL_SAFE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function buildDecodeTable(alphabet: string): Int16Array {
  const table = new Int16Array(128).fill(-1);
  for (let i = 0; i < alphabet.length; i++) {
    const code = alphabet.charCodeAt(i);
    if (code < 128) {
      table[code] = i;
    }
  }
  return table;
}

const STANDARD_DECODE_TABLE = buildDecodeTable(STANDARD_ALPHABET);
const URL_SAFE_DECODE_TABLE = buildDecodeTable(URL_SAFE_ALPHABET);

const utf8Encoder = new TextEncoder();
const fatalUtf8Decoder = new TextDecoder('utf-8', { fatal: true });

export function formatHexPreview(bytes: Uint8Array, maxPreviewBytes: number = 64): string {
  const count = Math.min(bytes.byteLength, maxPreviewBytes);
  if (count === 0) return '';
  const parts: string[] = [];
  for (let i = 0; i < count; i++) {
    const b = bytes[i] ?? 0;
    parts.push(b.toString(16).padStart(2, '0').toUpperCase());
  }
  const suffix = bytes.byteLength > maxPreviewBytes ? ' …' : '';
  return `${parts.join(' ')}${suffix}`;
}

export function wrapBase64Lines(encoded: string, lineLength: number = 76): string {
  if (encoded.length <= lineLength) {
    return encoded;
  }
  const lines: string[] = [];
  for (let i = 0; i < encoded.length; i += lineLength) {
    lines.push(encoded.slice(i, i + lineLength));
  }
  return lines.join('\n');
}

/**
 * Pure RFC 4648 chunked Base64 encoder safe for large Uint8Array buffers (up to 25 MiB+).
 */
export function encodeBytesToBase64Raw(
  bytes: Uint8Array,
  options?: { variant?: Base64Variant; padding?: boolean; lineWrap76?: boolean }
): string {
  const variant = options?.variant ?? 'standard';
  const usePadding = options?.padding ?? true;
  const wrap76 = options?.lineWrap76 === true && variant === 'standard';
  const alphabet = variant === 'url-safe' ? URL_SAFE_ALPHABET : STANDARD_ALPHABET;

  const len = bytes.byteLength;
  if (len === 0) {
    return '';
  }

  const chunks: string[] = [];
  // 12,288 bytes = 4,096 triplets -> 16,384 chars per chunk
  const CHUNK_BYTES = 12_288;
  const fullTripletEnd = len - (len % 3);

  for (let offset = 0; offset < fullTripletEnd; offset += CHUNK_BYTES) {
    const sliceEnd = Math.min(offset + CHUNK_BYTES, fullTripletEnd);
    let segment = '';
    for (let i = offset; i < sliceEnd; i += 3) {
      const b0 = bytes[i] ?? 0;
      const b1 = bytes[i + 1] ?? 0;
      const b2 = bytes[i + 2] ?? 0;
      const n = (b0 << 16) | (b1 << 8) | b2;
      segment +=
        (alphabet[(n >>> 18) & 63] ?? '') +
        (alphabet[(n >>> 12) & 63] ?? '') +
        (alphabet[(n >>> 6) & 63] ?? '') +
        (alphabet[n & 63] ?? '');
    }
    chunks.push(segment);
  }

  const rem = len - fullTripletEnd;
  if (rem === 1) {
    const b0 = bytes[fullTripletEnd] ?? 0;
    const tail =
      (alphabet[(b0 >>> 2) & 63] ?? '') +
      (alphabet[(b0 << 4) & 63] ?? '') +
      (usePadding ? '==' : '');
    chunks.push(tail);
  } else if (rem === 2) {
    const b0 = bytes[fullTripletEnd] ?? 0;
    const b1 = bytes[fullTripletEnd + 1] ?? 0;
    const n = (b0 << 8) | b1;
    const tail =
      (alphabet[(n >>> 10) & 63] ?? '') +
      (alphabet[(n >>> 4) & 63] ?? '') +
      (alphabet[(n << 2) & 63] ?? '') +
      (usePadding ? '=' : '');
    chunks.push(tail);
  }

  const joined = chunks.join('');
  return wrap76 ? wrapBase64Lines(joined, 76) : joined;
}

function isAsciiWhitespace(code: number): boolean {
  return code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d;
}

/**
 * Strictly validates and decodes a Base64 / Base64URL string into a Uint8Array.
 */
export function decodeBase64ToBytes(
  rawInput: string,
  options?: { variant?: Base64Variant; maxDecodedBytes?: number }
): ToolResult<{ bytes: Uint8Array; cleanedLength: number }> {
  const variant = options?.variant ?? 'standard';
  const maxDecodedBytes = options?.maxDecodedBytes ?? BASE64_LIMITS.MAX_FILE_BYTES;
  const decodeTable = variant === 'url-safe' ? URL_SAFE_DECODE_TABLE : STANDARD_DECODE_TABLE;

  // Fast scan for ASCII whitespace; rebuild cleanly in linear chunks only if present
  let hasWhitespace = false;
  for (let i = 0; i < rawInput.length; i++) {
    if (isAsciiWhitespace(rawInput.charCodeAt(i))) {
      hasWhitespace = true;
      break;
    }
  }

  let cleaned: string;
  if (!hasWhitespace) {
    cleaned = rawInput;
  } else {
    const parts: string[] = [];
    let segStart = 0;
    for (let i = 0; i < rawInput.length; i++) {
      if (isAsciiWhitespace(rawInput.charCodeAt(i))) {
        if (i > segStart) {
          parts.push(rawInput.slice(segStart, i));
        }
        segStart = i + 1;
      }
    }
    if (segStart < rawInput.length) {
      parts.push(rawInput.slice(segStart));
    }
    cleaned = parts.join('');
  }

  const totalLen = cleaned.length;
  if (totalLen === 0) {
    return fail('EMPTY_INPUT', 'Base64 input is empty.');
  }

  let firstPadIndex = -1;
  for (let i = 0; i < totalLen; i++) {
    const code = cleaned.charCodeAt(i);
    if (code === 0x3d) {
      // '='
      firstPadIndex = i;
      break;
    }
    const val = code < 128 ? (decodeTable[code] ?? -1) : -1;
    if (val === -1) {
      const ch = cleaned[i] ?? '';
      let hintVariant: Base64Variant | undefined;
      if (variant === 'standard' && (ch === '-' || ch === '_')) {
        hintVariant = 'url-safe';
      } else if (variant === 'url-safe' && (ch === '+' || ch === '/')) {
        hintVariant = 'standard';
      }
      const hintMsg = hintVariant
        ? ` (character belongs to '${hintVariant}' variant)`
        : '';
      return fail(
        'INVALID_BASE64_CHAR',
        `Invalid Base64 character "${ch}" at position ${i}${hintMsg}.`,
        { offset: i, character: ch, hintVariant } satisfies Base64ErrorDetails
      );
    }
  }

  if (firstPadIndex !== -1) {
    for (let i = firstPadIndex; i < totalLen; i++) {
      if (cleaned.charCodeAt(i) !== 0x3d) {
        return fail(
          'INVALID_BASE64_PADDING',
          `Invalid character "${cleaned[i] ?? ''}" after '=' padding at position ${i}.`,
          { offset: i, character: cleaned[i] } satisfies Base64ErrorDetails
        );
      }
    }
    const padCount = totalLen - firstPadIndex;
    if (totalLen % 4 !== 0 || padCount > 2) {
      return fail(
        'INVALID_BASE64_PADDING',
        `Invalid Base64 padding length (${padCount} '=' character(s), total length ${totalLen}).`,
        { offset: firstPadIndex } satisfies Base64ErrorDetails
      );
    }
  }

  const dataLen = firstPadIndex === -1 ? totalLen : firstPadIndex;
  const rem = dataLen % 4;
  if (rem === 1) {
    return fail(
      'INVALID_BASE64_LENGTH',
      `Corrupt Base64 length (${dataLen} data characters; remainder 1 mod 4 cannot encode whole bytes).`
    );
  }

  const fullQuads = Math.floor(dataLen / 4);
  const tailBytes = rem === 2 ? 1 : rem === 3 ? 2 : 0;
  const outByteLength = fullQuads * 3 + tailBytes;

  if (outByteLength > maxDecodedBytes) {
    const errCode =
      maxDecodedBytes <= BASE64_LIMITS.MAX_TEXT_BYTES ? 'INPUT_TOO_LARGE' : 'FILE_TOO_LARGE';
    return fail(
      errCode,
      `Decoded payload (${formatBytes(outByteLength)}) exceeds limit (${formatBytes(maxDecodedBytes)}).`,
      { byteLength: outByteLength, maxBytes: maxDecodedBytes } satisfies Base64ErrorDetails
    );
  }

  const out = new Uint8Array(outByteLength);
  let inIdx = 0;
  let outIdx = 0;

  for (let q = 0; q < fullQuads; q++) {
    const c0 = decodeTable[cleaned.charCodeAt(inIdx)] ?? 0;
    const c1 = decodeTable[cleaned.charCodeAt(inIdx + 1)] ?? 0;
    const c2 = decodeTable[cleaned.charCodeAt(inIdx + 2)] ?? 0;
    const c3 = decodeTable[cleaned.charCodeAt(inIdx + 3)] ?? 0;
    inIdx += 4;

    const triple = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    out[outIdx] = (triple >>> 16) & 0xff;
    out[outIdx + 1] = (triple >>> 8) & 0xff;
    out[outIdx + 2] = triple & 0xff;
    outIdx += 3;
  }

  const warnings: string[] = [];

  if (rem === 2) {
    const c0 = decodeTable[cleaned.charCodeAt(inIdx)] ?? 0;
    const c1 = decodeTable[cleaned.charCodeAt(inIdx + 1)] ?? 0;
    if ((c1 & 0x0f) !== 0) {
      warnings.push('Non-canonical trailing padding bits detected in final Base64 quantum.');
    }
    out[outIdx] = ((c0 << 2) | (c1 >>> 4)) & 0xff;
  } else if (rem === 3) {
    const c0 = decodeTable[cleaned.charCodeAt(inIdx)] ?? 0;
    const c1 = decodeTable[cleaned.charCodeAt(inIdx + 1)] ?? 0;
    const c2 = decodeTable[cleaned.charCodeAt(inIdx + 2)] ?? 0;
    if ((c2 & 0x03) !== 0) {
      warnings.push('Non-canonical trailing padding bits detected in final Base64 quantum.');
    }
    const pair = (c0 << 10) | (c1 << 4) | (c2 >>> 2);
    out[outIdx] = (pair >>> 8) & 0xff;
    out[outIdx + 1] = pair & 0xff;
  }

  return ok({ bytes: out, cleanedLength: totalLen }, warnings);
}

function normalizeInputPayload(
  input: Base64InputPayload | string | Uint8Array
): Base64InputPayload {
  if (typeof input === 'string') {
    return { kind: 'text', text: input };
  }
  if (input instanceof Uint8Array) {
    return { kind: 'bytes', bytes: input };
  }
  return input;
}

function encodeAs(bytes: Uint8Array, mime: string, o: Base64CodecOptions): string {
  const dataUri = o.dataUri && o.variant === 'standard';
  const body = encodeBytesToBase64Raw(bytes, {
    variant: o.variant,
    padding: o.padding || dataUri,
    lineWrap76: o.lineWrap76 && !dataUri,
  });
  return dataUri ? `data:${mime};base64,${body}` : body;
}

export function executeBase64(
  rawInput: Base64InputPayload | string | Uint8Array,
  partialOptions?: Partial<Base64CodecOptions>
): ToolResult<Base64CodecOutput> {
  const options: Base64CodecOptions = {
    ...DEFAULT_BASE64_OPTIONS,
    ...partialOptions,
  };

  const payload = normalizeInputPayload(rawInput);
  const warnings: string[] = [];

  if (options.direction === 'encode') {
    if (options.variant === 'url-safe' && options.lineWrap76) {
      warnings.push(
        'RFC 2045 76-character line wrapping is disabled for URL-safe Base64 to preserve URL safety.'
      );
    }

    if (payload.kind === 'text') {
      if (payload.text.length === 0) {
        return fail('EMPTY_INPUT', 'Text input to encode cannot be empty.');
      }

      const sizeCheck = checkTextSizeLimit(payload.text, BASE64_LIMITS.MAX_TEXT_BYTES);
      if (!sizeCheck.allowed) {
        return fail(
          'INPUT_TOO_LARGE',
          `Text size (${formatBytes(sizeCheck.bytes)}) exceeds the ${formatBytes(sizeCheck.maxBytes)} limit.`,
          {
            byteLength: sizeCheck.bytes,
            maxBytes: sizeCheck.maxBytes,
          } satisfies Base64ErrorDetails
        );
      }

      const sourceBytes = utf8Encoder.encode(payload.text);
      const encoded = encodeAs(sourceBytes, 'text/plain;charset=utf-8', options);

      return ok(
        {
          direction: 'encode',
          isFile: false,
          variant: options.variant,
          textOutput: encoded,
          bytes: sourceBytes,
          isUtf8Valid: true,
          hexPreview: formatHexPreview(sourceBytes),
          inputByteLength: sourceBytes.byteLength,
          outputByteLength: getUtf8ByteLength(encoded),
          suggestedFileName: sanitizeFileName('encoded.b64.txt'),
          suggestedMimeType: 'text/plain;charset=utf-8',
        },
        warnings
      );
    }

    // Binary file encoding
    const fileBytes = payload.bytes;
    if (fileBytes.byteLength === 0) {
      return fail('EMPTY_INPUT', 'Binary input to encode cannot be empty.');
    }

    if (fileBytes.byteLength > BASE64_LIMITS.MAX_FILE_BYTES) {
      return fail(
        'FILE_TOO_LARGE',
        `File size (${formatBytes(fileBytes.byteLength)}) exceeds the ${formatBytes(BASE64_LIMITS.MAX_FILE_BYTES)} limit.`,
        {
          byteLength: fileBytes.byteLength,
          maxBytes: BASE64_LIMITS.MAX_FILE_BYTES,
        } satisfies Base64ErrorDetails
      );
    }

    // The content is more reliable than the type the system gives, which is often empty
    const mime = detectFormat(fileBytes)?.mime ?? (payload.mimeType || 'application/octet-stream');
    const encoded = encodeAs(fileBytes, mime, options);

    const baseName = payload.fileName ? `${payload.fileName}.b64.txt` : 'file.b64.txt';

    return ok(
      {
        direction: 'encode',
        isFile: false,
        variant: options.variant,
        textOutput: encoded,
        bytes: fileBytes,
        isUtf8Valid: true,
        hexPreview: formatHexPreview(fileBytes),
        inputByteLength: fileBytes.byteLength,
        outputByteLength: encoded.length,
        suggestedFileName: sanitizeFileName(baseName, 'file.b64.txt'),
        suggestedMimeType: 'text/plain;charset=utf-8',
      },
      warnings
    );
  }

  // Direction === 'decode'
  let base64Source: string;
  if (payload.kind === 'text') {
    base64Source = payload.text;
  } else {
    if (payload.bytes.byteLength > BASE64_LIMITS.MAX_BINARY_BASE64_CHARS) {
      return fail(
        'FILE_TOO_LARGE',
        `Base64 file (${formatBytes(payload.bytes.byteLength)}) exceeds maximum allowed size.`,
        {
          byteLength: payload.bytes.byteLength,
          maxBytes: BASE64_LIMITS.MAX_FILE_BYTES,
        } satisfies Base64ErrorDetails
      );
    }
    try {
      base64Source = fatalUtf8Decoder.decode(payload.bytes);
    } catch {
      return fail(
        'INVALID_BASE64_CHAR',
        'Uploaded Base64 file contains non-ASCII/non-UTF-8 bytes.'
      );
    }
  }

  const { body, mime: declaredMime } = cleanBase64(base64Source);

  if (options.decodeTarget === 'utf8') {
    const sizeCheck = checkTextSizeLimit(base64Source, BASE64_LIMITS.MAX_TEXT_BYTES);
    if (!sizeCheck.allowed) {
      return fail(
        'INPUT_TOO_LARGE',
        `Base64 text (${formatBytes(sizeCheck.bytes)}) exceeds the ${formatBytes(sizeCheck.maxBytes)} text limit. Switch to Binary File mode for files up to ${formatBytes(BASE64_LIMITS.MAX_FILE_BYTES)}.`,
        {
          byteLength: sizeCheck.bytes,
          maxBytes: sizeCheck.maxBytes,
        } satisfies Base64ErrorDetails
      );
    }
  } else if (base64Source.length > BASE64_LIMITS.MAX_BINARY_BASE64_CHARS) {
    return fail(
      'FILE_TOO_LARGE',
      `Base64 payload exceeds maximum ${formatBytes(BASE64_LIMITS.MAX_FILE_BYTES)} decoded file limit.`,
      {
        byteLength: base64Source.length,
        maxBytes: BASE64_LIMITS.MAX_FILE_BYTES,
      } satisfies Base64ErrorDetails
    );
  }

  const maxDecoded =
    options.decodeTarget === 'utf8' ? BASE64_LIMITS.MAX_TEXT_BYTES : BASE64_LIMITS.MAX_FILE_BYTES;

  const decodedRes = decodeBase64ToBytes(body, {
    variant: options.variant,
    maxDecodedBytes: maxDecoded,
  });

  if (!decodedRes.ok) {
    return decodedRes;
  }

  const decodedBytes = decodedRes.data.bytes;
  warnings.push(...decodedRes.warnings);

  let decodedUtf8: string | null = null;
  let isUtf8Valid = false;
  try {
    decodedUtf8 = fatalUtf8Decoder.decode(decodedBytes);
    isUtf8Valid = true;
  } catch {
    isUtf8Valid = false;
  }

  const hexPreview = formatHexPreview(decodedBytes);

  if (options.decodeTarget === 'utf8' && !isUtf8Valid) {
    return fail(
      'INVALID_UTF8_BYTES',
      `Decoded ${formatBytes(decodedBytes.byteLength)} of valid Base64, but the byte stream is not valid UTF-8 text. Switch target to Binary File or download the raw binary payload.`,
      {
        bytes: decodedBytes,
        byteLength: decodedBytes.byteLength,
        hexPreview,
      } satisfies Base64ErrorDetails
    );
  }

  const detected = detectFormat(decodedBytes);
  const isFile =
    options.decodeTarget === 'binary' ||
    (options.decodeTarget === 'auto' &&
      (!isUtf8Valid || detected !== null || decodedBytes.byteLength > BASE64_LIMITS.MAX_TEXT_BYTES));

  // What the person wrote wins; the defaults give way to what the content says
  const chosenName = options.outputFileName.trim();
  const chosenMime = options.outputMimeType.trim();
  const named = chosenName.length > 0 && chosenName !== DEFAULT_BASE64_OPTIONS.outputFileName;
  const typed = chosenMime.length > 0 && chosenMime !== DEFAULT_BASE64_OPTIONS.outputMimeType;
  const extension = detected?.extension ?? (isUtf8Valid ? 'txt' : 'bin');
  const safeOutName = sanitizeFileName(named ? chosenName : `decoded.${extension}`, 'decoded.bin');
  const safeMime = typed
    ? chosenMime
    : (detected?.mime ??
      declaredMime ??
      (isUtf8Valid ? 'text/plain;charset=utf-8' : DEFAULT_BASE64_OPTIONS.outputMimeType));

  return ok(
    {
      direction: 'decode',
      isFile,
      variant: options.variant,
      textOutput: decodedUtf8,
      bytes: decodedBytes,
      isUtf8Valid,
      hexPreview,
      inputByteLength: getUtf8ByteLength(base64Source),
      outputByteLength: decodedBytes.byteLength,
      suggestedFileName: safeOutName,
      suggestedMimeType: safeMime,
    },
    warnings
  );
}
