import { fail, ok, type ToolResult } from '@/core/contracts';
import {
  CHARSETS,
  DEFAULT_PASSWORD_OPTIONS,
  PASSWORD_LIMITS,
  type EntropyStrengthTier,
  type PasswordGenerationOutput,
  type PasswordOptions,
} from './schema';

const UINT32_SPAN = 0x1_0000_0000; // 2^32 = 4,294,967,296
const MAX_POLICY_RETRIES_PER_ITEM = 128;

/**
 * Buffered CSPRNG Uint32 reader to minimize Web Crypto syscalls while keeping
 * strict cryptographic randomness. Zeroes buffer after consumption.
 */
class CsprngUint32Source {
  private readonly buffer = new Uint32Array(64);
  private cursor = this.buffer.length;

  nextUint32(): number {
    if (this.cursor >= this.buffer.length) {
      globalThis.crypto.getRandomValues(this.buffer);
      this.cursor = 0;
    }
    const val = this.buffer[this.cursor] ?? 0;
    this.buffer[this.cursor] = 0;
    this.cursor += 1;
    return val >>> 0;
  }

  wipe(): void {
    this.buffer.fill(0);
    this.cursor = this.buffer.length;
  }
}

/**
 * Draws an unbiased uniform integer in [0, max - 1] using strict rejection sampling
 * over 32-bit unsigned CSPRNG integers (zero modulo bias).
 */
export function unbiasedRandomIndex(max: number, drawUint32?: () => number): number {
  if (!Number.isInteger(max) || max <= 0 || max > UINT32_SPAN) {
    throw new RangeError(`max must be an integer between 1 and ${UINT32_SPAN}`);
  }
  if (max === 1) {
    return 0;
  }

  const limit = UINT32_SPAN - (UINT32_SPAN % max);
  const singleBuf = drawUint32 ? null : new Uint32Array(1);

  for (;;) {
    let sample: number;
    if (drawUint32) {
      sample = drawUint32() >>> 0;
    } else if (singleBuf) {
      globalThis.crypto.getRandomValues(singleBuf);
      sample = singleBuf[0] ?? 0;
      singleBuf[0] = 0;
    } else {
      sample = 0;
    }

    if (sample < limit) {
      return sample % max;
    }
  }
}

/**
 * Unbiased in-place Fisher-Yates shuffle driven by CSPRNG rejection sampling.
 */
export function csprngShuffleInPlace<T>(items: T[], drawUint32?: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = unbiasedRandomIndex(i + 1, drawUint32);
    const tmp = items[i]!;
    items[i] = items[j]!;
    items[j] = tmp;
  }
  return items;
}

function deduplicateChars(raw: string, excludeSet: ReadonlySet<string>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const ch of raw) {
    const code = ch.codePointAt(0) ?? 0;
    // Exclude control chars and whitespace from password alphabets
    if (code <= 0x20 || code === 0x7f) {
      continue;
    }
    if (excludeSet.has(ch) || seen.has(ch)) {
      continue;
    }
    seen.add(ch);
    out.push(ch);
  }
  return out;
}

/**
 * Checks whether a password violates the "no all-same & no 3+ identical or sequential" policy.
 * Sequential detection checks strictly monotonic ASCII runs of length >= 3 (e.g. abc, cba, 123, 321)
 * within alphanumeric characters, plus any 3 identical consecutive characters (e.g. aaa, $$$),
 * or all characters identical.
 */
export function violatesSequentialOrAllSamePolicy(candidate: string): boolean {
  if (candidate.length >= 2) {
    const first = candidate[0];
    let allSame = true;
    for (let i = 1; i < candidate.length; i++) {
      if (candidate[i] !== first) {
        allSame = false;
        break;
      }
    }
    if (allSame) return true;
  }

  for (let i = 0; i + 2 < candidate.length; i++) {
    const c0 = candidate[i]!;
    const c1 = candidate[i + 1]!;
    const c2 = candidate[i + 2]!;

    if (c0 === c1 && c1 === c2) {
      return true;
    }

    const isAlphaNum =
      /^[A-Za-z0-9]$/.test(c0) && /^[A-Za-z0-9]$/.test(c1) && /^[A-Za-z0-9]$/.test(c2);
    if (isAlphaNum) {
      const n0 = c0.charCodeAt(0);
      const n1 = c1.charCodeAt(0);
      const n2 = c2.charCodeAt(0);
      if ((n1 - n0 === 1 && n2 - n1 === 1) || (n0 - n1 === 1 && n1 - n2 === 1)) {
        return true;
      }
    }
  }

  return false;
}

function classifyEntropy(entropyBits: number): EntropyStrengthTier {
  if (entropyBits < 50) return 'weak';
  if (entropyBits < 75) return 'moderate';
  if (entropyBits < 100) return 'strong';
  return 'very-strong';
}

export function generatePasswords(
  partialOptions: Partial<PasswordOptions> = {}
): ToolResult<PasswordGenerationOutput> {
  const rawOpts = partialOptions as Record<string, unknown>;
  if ('seed' in rawOpts && rawOpts.seed !== undefined && rawOpts.seed !== null) {
    return fail(
      'SEED_FORBIDDEN',
      'Password generation strictly uses system CSPRNG and forbids deterministic seeds.'
    );
  }

  const options: PasswordOptions = {
    ...DEFAULT_PASSWORD_OPTIONS,
    ...partialOptions,
  };

  if (
    typeof options.length !== 'number' ||
    !Number.isInteger(options.length) ||
    options.length < 1 ||
    options.length > PASSWORD_LIMITS.MAX_LENGTH
  ) {
    return fail(
      'INVALID_LENGTH',
      `Password length must be an integer between ${PASSWORD_LIMITS.MIN_LENGTH} and ${PASSWORD_LIMITS.MAX_LENGTH}.`,
      { min: PASSWORD_LIMITS.MIN_LENGTH, max: PASSWORD_LIMITS.MAX_LENGTH }
    );
  }

  if (
    typeof options.count !== 'number' ||
    !Number.isInteger(options.count) ||
    options.count < PASSWORD_LIMITS.MIN_COUNT ||
    options.count > PASSWORD_LIMITS.MAX_COUNT
  ) {
    return fail(
      'INVALID_COUNT',
      `Batch count must be an integer between ${PASSWORD_LIMITS.MIN_COUNT} and ${PASSWORD_LIMITS.MAX_COUNT}.`,
      { min: PASSWORD_LIMITS.MIN_COUNT, max: PASSWORD_LIMITS.MAX_COUNT }
    );
  }

  if (!options.uppercase && !options.lowercase && !options.digits && !options.symbols) {
    return fail('NO_CHARSET_SELECTED', 'At least one character set must be selected.');
  }

  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || typeof cryptoObj.getRandomValues !== 'function') {
    return fail(
      'CSPRNG_UNAVAILABLE',
      'System Cryptographically Secure Pseudo-Random Number Generator (Web Crypto API) is unavailable.'
    );
  }

  const ambiguousSet = options.excludeAmbiguous
    ? new Set<string>([...CHARSETS.AMBIGUOUS])
    : new Set<string>();

  const enabledSets: { id: string; chars: string[] }[] = [];

  if (options.uppercase) {
    enabledSets.push({
      id: 'uppercase',
      chars: deduplicateChars(CHARSETS.UPPERCASE, ambiguousSet),
    });
  }
  if (options.lowercase) {
    enabledSets.push({
      id: 'lowercase',
      chars: deduplicateChars(CHARSETS.LOWERCASE, ambiguousSet),
    });
  }
  if (options.digits) {
    enabledSets.push({
      id: 'digits',
      chars: deduplicateChars(CHARSETS.DIGITS, ambiguousSet),
    });
  }
  if (options.symbols) {
    const rawSymbols =
      options.symbolMode === 'custom'
        ? options.customSymbols
        : options.symbolMode === 'full'
          ? CHARSETS.FULL_SYMBOLS
          : CHARSETS.SAFE_SYMBOLS;
    enabledSets.push({
      id: 'symbols',
      chars: deduplicateChars(rawSymbols, ambiguousSet),
    });
  }

  for (const setEntry of enabledSets) {
    if (setEntry.chars.length === 0) {
      return fail(
        'EMPTY_EFFECTIVE_CHARSET',
        `Selected character set "${setEntry.id}" has no valid characters left after exclusions.`,
        { emptySet: setEntry.id }
      );
    }
  }

  if (options.requireEachSelectedSet && options.length < enabledSets.length) {
    return fail(
      'LENGTH_TOO_SHORT_FOR_REQUIRED_SETS',
      `Length (${options.length}) cannot be smaller than the number of required character sets (${enabledSets.length}).`,
      { length: options.length, requiredSets: enabledSets.length }
    );
  }

  if (options.length < PASSWORD_LIMITS.MIN_LENGTH) {
    return fail(
      'INVALID_LENGTH',
      `Password length must be an integer between ${PASSWORD_LIMITS.MIN_LENGTH} and ${PASSWORD_LIMITS.MAX_LENGTH}.`,
      { min: PASSWORD_LIMITS.MIN_LENGTH, max: PASSWORD_LIMITS.MAX_LENGTH }
    );
  }

  const unionSet = new Set<string>();
  for (const setEntry of enabledSets) {
    for (const ch of setEntry.chars) {
      unionSet.add(ch);
    }
  }
  const pool = Array.from(unionSet);

  if (pool.length === 0) {
    return fail('EMPTY_EFFECTIVE_CHARSET', 'Effective character pool is empty.');
  }

  if (options.noSequentialOrAllSame && pool.length < 2 && options.length >= 2) {
    return fail(
      'INCOMPATIBLE_POLICY',
      'Anti-repetition policy requires at least 2 distinct characters in the effective pool.'
    );
  }

  const source = new CsprngUint32Source();
  const draw = () => source.nextUint32();
  const passwords: string[] = [];

  try {
    for (let item = 0; item < options.count; item++) {
      let generated: string | null = null;
      const maxAttempts = options.noSequentialOrAllSame ? MAX_POLICY_RETRIES_PER_ITEM : 1;

      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const chars: string[] = [];

        if (options.requireEachSelectedSet) {
          for (const setEntry of enabledSets) {
            const idx = unbiasedRandomIndex(setEntry.chars.length, draw);
            chars.push(setEntry.chars[idx]!);
          }
          while (chars.length < options.length) {
            const idx = unbiasedRandomIndex(pool.length, draw);
            chars.push(pool[idx]!);
          }
          csprngShuffleInPlace(chars, draw);
        } else {
          for (let pos = 0; pos < options.length; pos++) {
            const idx = unbiasedRandomIndex(pool.length, draw);
            chars.push(pool[idx]!);
          }
        }

        const candidate = chars.join('');
        if (!options.noSequentialOrAllSame || !violatesSequentialOrAllSamePolicy(candidate)) {
          generated = candidate;
          break;
        }
      }

      if (generated === null) {
        return fail(
          'INCOMPATIBLE_POLICY',
          'Could not satisfy strict anti-sequential / anti-repetition policy with the narrow selected character pool. Expand the character pool or disable the policy.'
        );
      }

      passwords.push(generated);
    }
  } finally {
    source.wipe();
  }

  const entropyBits = Math.round(options.length * Math.log2(pool.length) * 10) / 10;
  const strengthTier = classifyEntropy(entropyBits);

  const warnings: string[] = [];
  if (options.length < PASSWORD_LIMITS.RECOMMENDED_MIN_LENGTH) {
    warnings.push('SHORT_PASSWORD_LENGTH');
  }
  if (entropyBits < 60) {
    warnings.push('LOW_ENTROPY');
  }

  return ok(
    {
      passwords,
      formattedText: passwords.join('\n'),
      length: options.length,
      count: options.count,
      poolSize: pool.length,
      activeSetCount: enabledSets.length,
      entropyBits,
      strengthTier,
    },
    warnings
  );
}
