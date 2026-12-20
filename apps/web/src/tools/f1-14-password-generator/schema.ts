export type SymbolPresetMode = 'safe' | 'full' | 'custom';

export type EntropyStrengthTier = 'weak' | 'moderate' | 'strong' | 'very-strong';

export interface PasswordOptions {
  length: number;
  count: number;
  uppercase: boolean;
  lowercase: boolean;
  digits: boolean;
  symbols: boolean;
  symbolMode: SymbolPresetMode;
  customSymbols: string;
  excludeAmbiguous: boolean;
  requireEachSelectedSet: boolean;
  noSequentialOrAllSame: boolean;
}

export interface PasswordGenerationOutput {
  passwords: string[];
  formattedText: string;
  length: number;
  count: number;
  poolSize: number;
  activeSetCount: number;
  entropyBits: number;
  strengthTier: EntropyStrengthTier;
}

export const PASSWORD_LIMITS = {
  MIN_LENGTH: 4,
  MAX_LENGTH: 256,
  RECOMMENDED_MIN_LENGTH: 12,
  MIN_COUNT: 1,
  MAX_COUNT: 500,
} as const;

export const CHARSETS = {
  UPPERCASE: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  LOWERCASE: 'abcdefghijklmnopqrstuvwxyz',
  DIGITS: '0123456789',
  SAFE_SYMBOLS: '!@#$%^&*()-_=+[]{}?',
  FULL_SYMBOLS: '!@#$%^&*()-_=+[]{};:,.<>?/|~',
  AMBIGUOUS: '0Oo1lI|',
} as const;

export const DEFAULT_PASSWORD_OPTIONS: PasswordOptions = {
  length: 20,
  count: 5,
  uppercase: true,
  lowercase: true,
  digits: true,
  symbols: true,
  symbolMode: 'safe',
  customSymbols: CHARSETS.SAFE_SYMBOLS,
  excludeAmbiguous: true,
  requireEachSelectedSet: true,
  noSequentialOrAllSame: false,
};
