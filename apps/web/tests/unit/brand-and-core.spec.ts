import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import {
  AUTHORIZED_BUILD_MAX_PHASE,
  calculateContrastRatio,
  FALLBACK_BRAND_CONFIG,
  isSafeAssetOrLinkUrl,
  validateBrandConfig,
} from '@/config/brandSchema';
import { checkTextSizeLimit, LIMITS } from '@/core/limits';
import { escapeHtml, sanitizeFileName, sanitizeSpreadsheetCell } from '@/core/security';
import { useAppStore } from '@/stores/appStore';

describe('Brand Schema, Security & WCAG AA Validator (F1-A)', () => {
  it('validates default provisional brand configuration with WCAG AA >= 4.5:1 contrast', () => {
    const result = validateBrandConfig(FALLBACK_BRAND_CONFIG);
    expect(result.usedFallback).toBe(false);
    expect(result.warnings).toEqual([]);

    const lightContrast = calculateContrastRatio(
      result.config.theme.light.text,
      result.config.theme.light.background
    );
    const darkContrast = calculateContrastRatio(
      result.config.theme.dark.text,
      result.config.theme.dark.background
    );
    expect(lightContrast).toBeGreaterThanOrEqual(4.5);
    expect(darkContrast).toBeGreaterThanOrEqual(4.5);
  });

  it('rejects javascript:, data:, protocol-relative //, HTML tags, and CSS url() injections in brand.json', () => {
    expect(isSafeAssetOrLinkUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeAssetOrLinkUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeAssetOrLinkUrl('//evil.example/logo.svg')).toBe(false);
    expect(isSafeAssetOrLinkUrl('/branding/custom.svg')).toBe(true);
    expect(isSafeAssetOrLinkUrl('https://brand.example/privacy')).toBe(true);

    const malicious = {
      schemaVersion: 1,
      brand: {
        name: '<b>Acme <script>alert(1)</script></b>',
        shortName: 'Acme',
        tagline: 'Tagline',
        logoUrl: 'javascript:alert(1)',
        faviconUrl: 'http://insecure.example/fav.ico',
        contactUrl: 'javascript:void(0)',
      },
      theme: {
        light: { ...FALLBACK_BRAND_CONFIG.theme.light, text: '#eeeeee', background: '#ffffff' },
        dark: FALLBACK_BRAND_CONFIG.theme.dark,
        fontFamily: 'url(https://evil.example/track); expression(alert(1))',
        radius: '9999vw',
      },
      features: {
        maxEnabledPhase: 3,
      },
    };

    const validated = validateBrandConfig(malicious);
    expect(validated.config.brand.name).not.toContain('<');
    expect(validated.config.brand.name).not.toContain('>');
    expect(validated.config.brand.logoUrl).toBe('/branding/logo.svg');
    expect(validated.config.brand.contactUrl).toBeNull();
    expect(validated.config.theme.fontFamily).toBe(FALLBACK_BRAND_CONFIG.theme.fontFamily);
    expect(validated.config.theme.radius).toBe('8px');
    // Authorized build phase enforced regardless of public JSON
    expect(validated.config.features.maxEnabledPhase).toBe(AUTHORIZED_BUILD_MAX_PHASE);
    expect(validated.warnings.some((w) => w.includes('WCAG AA'))).toBe(true);
  });
});

describe('Security & Input Limits Helpers (F1-A)', () => {
  it('neutralizes CSV/Excel formula injection triggers while preserving plain negative numbers', () => {
    expect(sanitizeSpreadsheetCell('=CMD|\' /C calc\'!A0', true)).toBe('\'=CMD|\' /C calc\'!A0');
    expect(sanitizeSpreadsheetCell('+SUM(A1:A5)', true)).toBe('\'+SUM(A1:A5)');
    expect(sanitizeSpreadsheetCell('@IMPORTXML()', true)).toBe('\'@IMPORTXML()');
    expect(sanitizeSpreadsheetCell('-HYPERLINK("http://x")', true)).toBe('\'-HYPERLINK("http://x")');
    expect(sanitizeSpreadsheetCell('-125.45', true)).toBe('-125.45');
    expect(sanitizeSpreadsheetCell('=SUM(A1:A2)', false)).toBe('=SUM(A1:A2)');
  });

  it('escapes HTML entities and sanitizes filenames safely', () => {
    expect(escapeHtml('<img src=x onerror="alert(1)">')).toBe(
      '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;'
    );
    expect(sanitizeFileName('../../etc/passwd')).toBe('_.._etc_passwd');
  });

  it('enforces UTF-8 byte limits accurately', () => {
    const okCheck = checkTextSizeLimit('Hola mundo', 100);
    expect(okCheck.allowed).toBe(true);
    const overCheck = checkTextSizeLimit('a'.repeat(105), 100);
    expect(overCheck.allowed).toBe(false);
    expect(LIMITS.MAX_TEXT_BYTES).toBe(2 * 1024 * 1024);
  });
});

describe('Local Preferences Privacy Invariant (F1-A)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    window.localStorage.clear();
  });

  it('stores only theme, locale, favorite IDs, and recent IDs/timestamps without sensitive payloads', () => {
    const store = useAppStore();
    store.setThemeMode('dark');
    store.toggleFavorite('F1-01');
    store.recordRecentTool('F1-07');

    const raw = window.localStorage.getItem('platform.prefs.v1');
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw ?? '{}') as Record<string, unknown>;
    expect(Object.keys(parsed).sort()).toEqual([
      'favorites',
      'locale',
      'recents',
      'schemaVersion',
      'themeMode',
    ]);
    expect(parsed.favorites).toEqual(['F1-01']);
  });
});
