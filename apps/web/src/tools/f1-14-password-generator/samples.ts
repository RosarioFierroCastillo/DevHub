import { CHARSETS, type PasswordOptions } from './schema';

export interface PasswordPresetSample {
  id: string;
  labelKey: string;
  options: PasswordOptions;
}

export const PASSWORD_PRESET_SAMPLES: readonly PasswordPresetSample[] = [
  {
    id: 'high-entropy-service',
    labelKey: 'f114.sample.serviceSecret',
    options: {
      length: 32,
      count: 5,
      uppercase: true,
      lowercase: true,
      digits: true,
      symbols: true,
      symbolMode: 'safe',
      customSymbols: CHARSETS.SAFE_SYMBOLS,
      excludeAmbiguous: true,
      requireEachSelectedSet: true,
      noSequentialOrAllSame: true,
    },
  },
  {
    id: 'alphanumeric-env-safe',
    labelKey: 'f114.sample.alphanumericSafe',
    options: {
      length: 24,
      count: 6,
      uppercase: true,
      lowercase: true,
      digits: true,
      symbols: false,
      symbolMode: 'safe',
      customSymbols: CHARSETS.SAFE_SYMBOLS,
      excludeAmbiguous: true,
      requireEachSelectedSet: true,
      noSequentialOrAllSame: false,
    },
  },
  {
    id: 'strict-custom-symbols',
    labelKey: 'f114.sample.customSymbols',
    options: {
      length: 16,
      count: 4,
      uppercase: true,
      lowercase: true,
      digits: true,
      symbols: true,
      symbolMode: 'custom',
      customSymbols: '!@#_-+=',
      excludeAmbiguous: true,
      requireEachSelectedSet: true,
      noSequentialOrAllSame: true,
    },
  },
];
