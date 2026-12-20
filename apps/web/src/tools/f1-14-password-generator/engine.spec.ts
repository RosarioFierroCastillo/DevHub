import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHARSETS } from './schema';
import {
  csprngShuffleInPlace,
  generatePasswords,
  unbiasedRandomIndex,
  violatesSequentialOrAllSamePolicy,
} from './engine';

describe('F1-14 Secure Password Generator Engine', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses strict rejection sampling in unbiasedRandomIndex with zero modulo bias', () => {
    // For max = 10, 2^32 = 4_294_967_296 -> 4_294_967_296 % 10 === 6
    // Rejection threshold limit = 4_294_967_290 (0xFFFFFFFA).
    // Values >= 4_294_967_290 (i.e. 4_294_967_290 .. 4_294_967_295) MUST be rejected!
    const scriptedValues = [
      4_294_967_295, // rejected
      4_294_967_290, // rejected (exact boundary)
      4_294_967_289, // accepted! 4_294_967_289 % 10 === 9
    ];
    let calls = 0;
    const draw = () => scriptedValues[calls++] ?? 0;

    const result = unbiasedRandomIndex(10, draw);
    expect(calls).toBe(3);
    expect(result).toBe(9);
  });

  it('never invokes Math.random() during password generation', () => {
    const mathSpy = vi.spyOn(Math, 'random');
    const res = generatePasswords({ length: 24, count: 20 });
    expect(res.ok).toBe(true);
    expect(mathSpy).not.toHaveBeenCalled();
  });

  it('excludes all ambiguous characters (0, O, o, 1, l, I, |) when excludeAmbiguous is enabled', () => {
    const res = generatePasswords({
      length: 64,
      count: 50,
      uppercase: true,
      lowercase: true,
      digits: true,
      symbols: true,
      symbolMode: 'full',
      excludeAmbiguous: true,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const ambiguousChars = [...CHARSETS.AMBIGUOUS];
    for (const pw of res.data.passwords) {
      for (const ch of ambiguousChars) {
        expect(pw.includes(ch)).toBe(false);
      }
    }
  });

  it('guarantees at least one character from each enabled set and uniformly shuffles positions', () => {
    const res = generatePasswords({
      length: 12,
      count: 80,
      uppercase: true,
      lowercase: true,
      digits: true,
      symbols: true,
      symbolMode: 'safe',
      excludeAmbiguous: false,
      requireEachSelectedSet: true,
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    let firstPosIsSymbolCount = 0;
    for (const pw of res.data.passwords) {
      expect(pw).toHaveLength(12);
      expect(/[A-Z]/.test(pw)).toBe(true);
      expect(/[a-z]/.test(pw)).toBe(true);
      expect(/[0-9]/.test(pw)).toBe(true);
      expect([...pw].some((c) => CHARSETS.SAFE_SYMBOLS.includes(c))).toBe(true);
      if (CHARSETS.SAFE_SYMBOLS.includes(pw[0]!)) {
        firstPosIsSymbolCount += 1;
      }
    }
    // Without Fisher-Yates shuffle, symbol was pushed 4th so position 0 would NEVER be a symbol!
    expect(firstPosIsSymbolCount).toBeGreaterThan(0);
  });

  it('rejects incompatible rules cleanly with descriptive error codes', () => {
    const noSet = generatePasswords({
      uppercase: false,
      lowercase: false,
      digits: false,
      symbols: false,
    });
    expect(noSet.ok).toBe(false);
    if (!noSet.ok) expect(noSet.code).toBe('NO_CHARSET_SELECTED');

    const tooShortForRequired = generatePasswords({
      length: 3,
      uppercase: true,
      lowercase: true,
      digits: true,
      symbols: true,
      requireEachSelectedSet: true,
    });
    expect(tooShortForRequired.ok).toBe(false);
    if (!tooShortForRequired.ok) {
      expect(tooShortForRequired.code).toBe('LENGTH_TOO_SHORT_FOR_REQUIRED_SETS');
    }

    // Custom empty or all-ambiguous symbol set
    const emptyAfterAmbiguous = generatePasswords({
      length: 12,
      uppercase: false,
      lowercase: false,
      digits: false,
      symbols: true,
      symbolMode: 'custom',
      customSymbols: '|',
      excludeAmbiguous: true,
    });
    expect(emptyAfterAmbiguous.ok).toBe(false);
    if (!emptyAfterAmbiguous.ok) {
      expect(emptyAfterAmbiguous.code).toBe('EMPTY_EFFECTIVE_CHARSET');
    }

    // Single-character custom symbol pool with anti-repetition enabled
    const impossiblePolicy = generatePasswords({
      length: 8,
      uppercase: false,
      lowercase: false,
      digits: false,
      symbols: true,
      symbolMode: 'custom',
      customSymbols: '!',
      excludeAmbiguous: false,
      noSequentialOrAllSame: true,
    });
    expect(impossiblePolicy.ok).toBe(false);
    if (!impossiblePolicy.ok) {
      expect(impossiblePolicy.code).toBe('INCOMPATIBLE_POLICY');
    }
  });

  it('detects length < requiredSets when length boundaries or options conflict', () => {
    // Length below MIN_LENGTH (when requireEachSelectedSet=false, triggers INVALID_LENGTH; otherwise LENGTH_TOO_SHORT_FOR_REQUIRED_SETS)
    const tooShort = generatePasswords({ length: 3, requireEachSelectedSet: false });
    expect(tooShort.ok).toBe(false);
    if (!tooShort.ok) expect(tooShort.code).toBe('INVALID_LENGTH');

    const tooShortForSets = generatePasswords({ length: 3, requireEachSelectedSet: true });
    expect(tooShortForSets.ok).toBe(false);
    if (!tooShortForSets.ok) expect(tooShortForSets.code).toBe('LENGTH_TOO_SHORT_FOR_REQUIRED_SETS');

    // Over MAX_COUNT
    const tooMany = generatePasswords({ count: 501 });
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) expect(tooMany.code).toBe('INVALID_COUNT');

    // Seed forbidden
    const seeded = generatePasswords({
      length: 16,
      ...({ seed: 42 } as Record<string, unknown>),
    });
    expect(seeded.ok).toBe(false);
    if (!seeded.ok) expect(seeded.code).toBe('SEED_FORBIDDEN');
  });

  it('emits warning when password length is below 12 characters', () => {
    const res = generatePasswords({ length: 8, count: 2 });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.warnings).toContain('SHORT_PASSWORD_LENGTH');
    }
  });

  it('enforces anti-sequential and anti-repeat policy accurately', () => {
    expect(violatesSequentialOrAllSamePolicy('aaaa')).toBe(true);
    expect(violatesSequentialOrAllSamePolicy('x123z')).toBe(true);
    expect(violatesSequentialOrAllSamePolicy('xCBAz')).toBe(true);
    expect(violatesSequentialOrAllSamePolicy('a$$$b')).toBe(true);
    expect(violatesSequentialOrAllSamePolicy('K9#mP2!vQ7')).toBe(false);

    const res = generatePasswords({
      length: 20,
      count: 40,
      noSequentialOrAllSame: true,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      for (const pw of res.data.passwords) {
        expect(violatesSequentialOrAllSamePolicy(pw)).toBe(false);
      }
    }
  });

  it('shuffles arrays deterministically given a scripted Uint32 source', () => {
    const arr = ['A', 'B', 'C', 'D'];
    const seq = [0, 0, 0];
    let idx = 0;
    csprngShuffleInPlace(arr, () => seq[idx++] ?? 0);
    expect(arr).toEqual(['B', 'C', 'D', 'A']);
  });
});
