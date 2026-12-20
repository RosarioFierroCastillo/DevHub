import { afterEach, describe, expect, it, vi } from 'vitest';
import { GUID_LIMITS } from './schema';
import { bytesToUuidV4, formatUuid, generateGuids, isValidUuidV4 } from './engine';

describe('F1-13 GUID / UUID v4 Generator Engine', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('generates valid RFC 4122 UUID v4 strings with version nibble 4 and variant nibble 8|9|a|b', () => {
    const res = generateGuids({
      count: 250,
      casing: 'lower',
      format: 'standard',
      separator: 'newline',
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.items).toHaveLength(250);
    for (const uuid of res.data.items) {
      expect(isValidUuidV4(uuid)).toBe(true);
      expect(uuid[14]).toBe('4');
      expect(['8', '9', 'a', 'b']).toContain(uuid[19]);
    }
  });

  it('guarantees batch uniqueness across 2,000 generated UUIDs', () => {
    const res = generateGuids({ count: 2000 });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const unique = new Set(res.data.rawUuids);
    expect(unique.size).toBe(2000);
    expect(res.warnings).toContain('LARGE_BATCH');
  });

  it('masks arbitrary 16-byte arrays into compliant RFC 4122 v4 layout via bytesToUuidV4', () => {
    const allZero = new Uint8Array(16).fill(0x00);
    const allOnes = new Uint8Array(16).fill(0xff);

    const uuidZero = bytesToUuidV4(allZero);
    const uuidOnes = bytesToUuidV4(allOnes);

    expect(uuidZero).toBe('00000000-0000-4000-8000-000000000000');
    expect(uuidOnes).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
    expect(isValidUuidV4(uuidZero)).toBe(true);
    expect(isValidUuidV4(uuidOnes)).toBe(true);
  });

  it('never invokes Math.random() and uses Web Crypto CSPRNG', () => {
    const mathRandomSpy = vi.spyOn(Math, 'random');
    const res = generateGuids({ count: 25 });
    expect(res.ok).toBe(true);
    expect(mathRandomSpy).not.toHaveBeenCalled();
  });

  it('falls back to crypto.getRandomValues cleanly when crypto.randomUUID is absent', () => {
    const origCrypto = globalThis.crypto;
    const mockGetRandomValues = vi.fn(<T extends ArrayBufferView>(arr: T): T => {
      const view = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
      for (let i = 0; i < view.length; i++) {
        view[i] = (i * 17 + 43) & 0xff;
      }
      return arr;
    });

    vi.stubGlobal('crypto', {
      getRandomValues: mockGetRandomValues,
    });

    try {
      const res = generateGuids({ count: 3, casing: 'upper', format: 'braces' });
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      expect(mockGetRandomValues).toHaveBeenCalledTimes(3);
      for (const raw of res.data.rawUuids) {
        expect(isValidUuidV4(raw)).toBe(true);
      }
      expect(res.data.items[0]).toMatch(/^\{[0-9A-F-]{36}\}$/);
    } finally {
      vi.stubGlobal('crypto', origCrypto);
    }
  });

  it('rejects any attempt to pass a seed parameter', () => {
    const res = generateGuids({
      count: 5,
      ...({ seed: '12345' } as Record<string, unknown>),
    });
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.code).toBe('SEED_FORBIDDEN');
  });

  it('enforces batch count boundaries (1 .. MAX_SECRET_BATCH_COUNT)', () => {
    expect(generateGuids({ count: 0 }).ok).toBe(false);
    expect(generateGuids({ count: -5 }).ok).toBe(false);
    expect(generateGuids({ count: 1.5 }).ok).toBe(false);
    expect(generateGuids({ count: Number.NaN }).ok).toBe(false);

    const overMax = generateGuids({ count: GUID_LIMITS.MAX_COUNT + 1 });
    expect(overMax.ok).toBe(false);
    if (!overMax.ok) {
      expect(overMax.code).toBe('INVALID_COUNT');
    }

    const exactMax = generateGuids({ count: GUID_LIMITS.MAX_COUNT });
    expect(exactMax.ok).toBe(true);
  });

  it('formats all supported representations and separators accurately', () => {
    const sample = '550e8400-e29b-41d4-a716-446655440000';
    expect(formatUuid(sample, 'lower', 'standard')).toBe(sample);
    expect(formatUuid(sample, 'upper', 'standard')).toBe('550E8400-E29B-41D4-A716-446655440000');
    expect(formatUuid(sample, 'lower', 'no-hyphens')).toBe('550e8400e29b41d4a716446655440000');
    expect(formatUuid(sample, 'upper', 'braces')).toBe('{550E8400-E29B-41D4-A716-446655440000}');
    expect(formatUuid(sample, 'lower', 'parentheses')).toBe('(550e8400-e29b-41d4-a716-446655440000)');
    expect(formatUuid(sample, 'upper', 'urn')).toBe(
      'urn:uuid:550E8400-E29B-41D4-A716-446655440000'
    );
    expect(formatUuid(sample, 'lower', 'sql-single-quotes')).toBe(
      "'550e8400-e29b-41d4-a716-446655440000'"
    );

    const commaBatch = generateGuids({
      count: 3,
      format: 'sql-single-quotes',
      separator: 'comma',
    });
    expect(commaBatch.ok).toBe(true);
    if (commaBatch.ok) {
      expect(commaBatch.data.formattedText.split(', ')).toHaveLength(3);
    }
  });
});
