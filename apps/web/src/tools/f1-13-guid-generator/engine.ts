import { fail, ok, type ToolResult } from '@/core/contracts';
import {
  DEFAULT_GUID_OPTIONS,
  GUID_LIMITS,
  type GuidCasing,
  type GuidFormat,
  type GuidGenerationOutput,
  type GuidOptions,
  type GuidSeparator,
} from './schema';

const HEX_TABLE: readonly string[] = Array.from({ length: 256 }, (_, i) =>
  i.toString(16).padStart(2, '0')
);

const UUID_V4_CANONICAL_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const VALID_CASINGS: readonly GuidCasing[] = ['lower', 'upper'];
const VALID_FORMATS: readonly GuidFormat[] = [
  'standard',
  'no-hyphens',
  'braces',
  'parentheses',
  'urn',
  'sql-single-quotes',
];
const VALID_SEPARATORS: readonly GuidSeparator[] = ['newline', 'comma', 'semicolon'];

/**
 * Formats 16 random bytes into canonical lowercase RFC 4122 UUID v4
 * after applying version (4) and variant (10xx) bit masks.
 */
export function bytesToUuidV4(rawBytes: Uint8Array): string {
  if (rawBytes.length !== 16) {
    throw new Error('UUID v4 requires exactly 16 bytes.');
  }
  const b0 = rawBytes[0] ?? 0;
  const b1 = rawBytes[1] ?? 0;
  const b2 = rawBytes[2] ?? 0;
  const b3 = rawBytes[3] ?? 0;
  const b4 = rawBytes[4] ?? 0;
  const b5 = rawBytes[5] ?? 0;
  const b6 = ((rawBytes[6] ?? 0) & 0x0f) | 0x40; // Version 4 (0100xxxx)
  const b7 = rawBytes[7] ?? 0;
  const b8 = ((rawBytes[8] ?? 0) & 0x3f) | 0x80; // Variant RFC 4122 (10xxxxxx)
  const b9 = rawBytes[9] ?? 0;
  const b10 = rawBytes[10] ?? 0;
  const b11 = rawBytes[11] ?? 0;
  const b12 = rawBytes[12] ?? 0;
  const b13 = rawBytes[13] ?? 0;
  const b14 = rawBytes[14] ?? 0;
  const b15 = rawBytes[15] ?? 0;

  return (
    `${HEX_TABLE[b0]}${HEX_TABLE[b1]}${HEX_TABLE[b2]}${HEX_TABLE[b3]}-` +
    `${HEX_TABLE[b4]}${HEX_TABLE[b5]}-` +
    `${HEX_TABLE[b6]}${HEX_TABLE[b7]}-` +
    `${HEX_TABLE[b8]}${HEX_TABLE[b9]}-` +
    `${HEX_TABLE[b10]}${HEX_TABLE[b11]}${HEX_TABLE[b12]}${HEX_TABLE[b13]}${HEX_TABLE[b14]}${HEX_TABLE[b15]}`
  );
}

/**
 * Validates whether a canonical hyphenated string is a valid RFC 4122 UUID v4.
 */
export function isValidUuidV4(candidate: string): boolean {
  return UUID_V4_CANONICAL_REGEX.test(candidate);
}

function generateSingleCsprngUuidV4(): string | null {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj) {
    return null;
  }
  if (typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID().toLowerCase();
  }
  if (typeof cryptoObj.getRandomValues === 'function') {
    const buffer = new Uint8Array(16);
    cryptoObj.getRandomValues(buffer);
    return bytesToUuidV4(buffer);
  }
  return null;
}

export function formatUuid(uuidLower: string, casing: GuidCasing, format: GuidFormat): string {
  const cased = casing === 'upper' ? uuidLower.toUpperCase() : uuidLower.toLowerCase();

  switch (format) {
    case 'standard':
      return cased;
    case 'no-hyphens':
      return cased.replace(/-/g, '');
    case 'braces':
      return `{${cased}}`;
    case 'parentheses':
      return `(${cased})`;
    case 'urn':
      return `urn:uuid:${cased}`;
    case 'sql-single-quotes':
      return `'${cased}'`;
  }
}

function resolveSeparator(separator: GuidSeparator): string {
  switch (separator) {
    case 'newline':
      return '\n';
    case 'comma':
      return ', ';
    case 'semicolon':
      return '; ';
  }
}

/**
 * Generates a batch of cryptographically secure RFC 4122 UUID v4 values.
 * Strictly forbids seeds or non-cryptographic PRNGs.
 */
export function generateGuids(
  partialOptions: Partial<GuidOptions> = {}
): ToolResult<GuidGenerationOutput> {
  const rawOpts = partialOptions as Record<string, unknown>;
  if ('seed' in rawOpts && rawOpts.seed !== undefined && rawOpts.seed !== null) {
    return fail(
      'SEED_FORBIDDEN',
      'UUID v4 generation strictly uses system CSPRNG and forbids deterministic seeds.'
    );
  }

  const options: GuidOptions = {
    ...DEFAULT_GUID_OPTIONS,
    ...partialOptions,
  };

  if (
    typeof options.count !== 'number' ||
    !Number.isInteger(options.count) ||
    options.count < GUID_LIMITS.MIN_COUNT ||
    options.count > GUID_LIMITS.MAX_COUNT
  ) {
    return fail(
      'INVALID_COUNT',
      `Batch count must be an integer between ${GUID_LIMITS.MIN_COUNT} and ${GUID_LIMITS.MAX_COUNT}.`,
      { min: GUID_LIMITS.MIN_COUNT, max: GUID_LIMITS.MAX_COUNT, received: options.count }
    );
  }

  if (!VALID_CASINGS.includes(options.casing)) {
    return fail('INVALID_CASING', 'Unsupported casing option.');
  }

  if (!VALID_FORMATS.includes(options.format)) {
    return fail('INVALID_FORMAT', 'Unsupported GUID output format.');
  }

  if (!VALID_SEPARATORS.includes(options.separator)) {
    return fail('INVALID_SEPARATOR', 'Unsupported batch separator.');
  }

  const cryptoObj = globalThis.crypto;
  if (
    !cryptoObj ||
    (typeof cryptoObj.randomUUID !== 'function' && typeof cryptoObj.getRandomValues !== 'function')
  ) {
    return fail(
      'CSPRNG_UNAVAILABLE',
      'System Cryptographically Secure Pseudo-Random Number Generator (Web Crypto API) is unavailable.'
    );
  }

  const rawUuids: string[] = [];
  const items: string[] = [];

  for (let i = 0; i < options.count; i++) {
    const raw = generateSingleCsprngUuidV4();
    if (!raw) {
      return fail(
        'CSPRNG_UNAVAILABLE',
        'System Cryptographically Secure Pseudo-Random Number Generator (Web Crypto API) is unavailable.'
      );
    }
    rawUuids.push(raw);
    items.push(formatUuid(raw, options.casing, options.format));
  }

  const joiner = resolveSeparator(options.separator);
  const warnings: string[] = [];
  if (options.count >= 1000) {
    warnings.push('LARGE_BATCH');
  }

  return ok(
    {
      items,
      rawUuids,
      formattedText: items.join(joiner),
      count: options.count,
      casing: options.casing,
      format: options.format,
      separator: options.separator,
    },
    warnings
  );
}
