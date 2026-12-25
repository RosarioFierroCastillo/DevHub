import type { SupportedLocale, ToolCategory } from '@/core/contracts';

export interface ThemePalette {
  primary: string;
  background: string;
  surface: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  success: string;
  warning: string;
  danger: string;
}

export type ThemeMode = 'light' | 'dark' | 'system';

export const AD_PLACES = ['home', 'sides', 'sidebar', 'guide'] as const;
export type AdPlace = (typeof AD_PLACES)[number];

export interface BrandConfig {
  schemaVersion: 1;
  brand: {
    name: string;
    shortName: string;
    tagline: string;
    logoUrl: string;
    faviconUrl: string;
    contactUrl: string | null;
    privacyUrl: string | null;
    termsUrl: string | null;
    /** Public address, such as https://example.com. Needed for the site map and canonical links. */
    siteUrl: string | null;
  };
  theme: {
    light: ThemePalette;
    dark: ThemePalette;
    /** One background per catalog category. White text goes on top, so 4.5:1 is enforced. */
    categories: Record<ToolCategory, string>;
    fontFamily: string;
    radius: string;
    defaultMode: ThemeMode;
  };
  locale: {
    default: SupportedLocale;
    supported: SupportedLocale[];
  };
  features: {
    maxEnabledPhase: 1 | 2 | 3;
    networkTools: boolean;
    telemetry: boolean;
    overrides: Record<string, boolean>;
  };
  ads: {
    /** 'preview' draws invented ads; only 'live' contacts the ad network */
    mode: 'off' | 'preview' | 'live';
    /** AdSense publisher, such as ca-pub-0000000000000000 */
    client: string | null;
    /** AdSense ad unit number of each place */
    slots: Record<AdPlace, string | null>;
  };
}

export interface BrandValidationResult {
  config: BrandConfig;
  warnings: string[];
  usedFallback: boolean;
}

export const FALLBACK_BRAND_CONFIG: BrandConfig = {
  schemaVersion: 1,
  brand: {
    name: 'Toolix',
    shortName: 'Toolix',
    tagline: 'Herramientas para resolver tareas cotidianas',
    logoUrl: '/branding/logo.svg',
    faviconUrl: '/branding/favicon.svg',
    contactUrl: null,
    privacyUrl: '/privacidad',
    termsUrl: '/terminos',
    siteUrl: null,
  },
  theme: {
    light: {
      primary: '#1d4ed8',
      background: '#f8fafc',
      surface: '#ffffff',
      text: '#0f172a',
      muted: '#475569',
      border: '#cbd5e1',
      accent: '#0e7490',
      success: '#15803d',
      warning: '#a16207',
      danger: '#b91c1c',
    },
    dark: {
      primary: '#93c5fd',
      background: '#0f172a',
      surface: '#1e293b',
      text: '#f8fafc',
      muted: '#cbd5e1',
      border: '#475569',
      accent: '#67e8f9',
      success: '#86efac',
      warning: '#fde047',
      danger: '#fca5a5',
    },
    categories: {
      pdf: '#c0342b',
      image: '#b0337a',
      audio: '#7c3fb8',
      'sql-data': '#2459c4',
      'lists-tables': '#12774f',
      'text-code': '#0b6f86',
      'encoding-crypto': '#8f5a00',
      'time-calc': '#b0470f',
      'ops-diagnostics': '#465468',
    },
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
    radius: '8px',
    defaultMode: 'system',
  },
  locale: {
    default: 'es-MX',
    supported: ['es-MX', 'en'],
  },
  features: {
    maxEnabledPhase: 1,
    networkTools: false,
    telemetry: false,
    overrides: {},
  },
  ads: { mode: 'off', client: null, slots: { home: null, sides: null, sidebar: null, guide: null } },
};

/** Need the isolated network service; hidden unless features.networkTools is true */
export const NETWORK_TOOL_IDS: ReadonlySet<string> = new Set(['F3-01', 'F3-02', 'F3-03', 'F3-04']);

export function isToolEnabled(features: BrandConfig['features'], id: string, phase: 1 | 2 | 3): boolean {
  if (phase > features.maxEnabledPhase) return false;
  if (NETWORK_TOOL_IDS.has(id) && !features.networkTools) return false;
  return features.overrides[id] !== false;
}

const HEX_COLOR_RE = /^#([0-9a-fA-F]{6})$/;
const SAFE_RADIUS_RE = /^\d{1,2}(px|rem)$/;
const SAFE_FONT_RE = /^[a-zA-Z0-9\s,'\-_]+$/;

export function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR_RE.test(value);
}

function hasControlOrUnsafeUrlChar(str: string): boolean {
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code <= 0x1f || str[i] === '<' || str[i] === '>' || str[i] === '"') {
      return true;
    }
  }
  return false;
}

export function isSafeAssetOrLinkUrl(
  value: unknown,
  allowMailto: boolean = false
): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 300) return false;
  if (hasControlOrUnsafeUrlChar(trimmed)) return false;

  // Relative same-origin path (reject protocol-relative //)
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') return true;
    if (allowMailto && parsed.protocol === 'mailto:') return true;
    return false;
  } catch {
    return false;
  }
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = Number.parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

export function calculateContrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

function sanitizePlainText(value: unknown, fallback: string, maxLen: number = 120): string {
  if (typeof value !== 'string') return fallback;
  // Strip any HTML bracket characters to guarantee plain text only
  const cleaned = value.replace(/[<>]/g, '').trim();
  if (cleaned.length === 0) return fallback;
  return cleaned.slice(0, maxLen);
}

function validatePalette(
  raw: unknown,
  fallback: ThemePalette,
  modeLabel: string,
  warnings: string[]
): ThemePalette {
  if (typeof raw !== 'object' || raw === null) {
    warnings.push(`Paleta '${modeLabel}' inválida; usando paleta de respaldo.`);
    return { ...fallback };
  }
  const obj = raw as Record<string, unknown>;
  const keys: Array<keyof ThemePalette> = [
    'primary',
    'background',
    'surface',
    'text',
    'muted',
    'border',
    'accent',
    'success',
    'warning',
    'danger',
  ];

  const result = { ...fallback };
  for (const key of keys) {
    const candidate = obj[key];
    if (isValidHexColor(candidate)) {
      result[key] = candidate.toLowerCase();
    } else {
      warnings.push(`Color '${modeLabel}.${key}' inválido; usando valor seguro.`);
    }
  }

  const textBgContrast = calculateContrastRatio(result.text, result.background);
  const textSurfaceContrast = calculateContrastRatio(result.text, result.surface);
  const mutedSurfaceContrast = calculateContrastRatio(result.muted, result.surface);
  if (textBgContrast < 4.5) {
    warnings.push(
      `Contraste WCAG AA insuficiente en '${modeLabel}' (text/background = ${textBgContrast.toFixed(2)}:1 < 4.5:1).`
    );
  }
  if (textSurfaceContrast < 4.5) {
    warnings.push(
      `Contraste WCAG AA insuficiente en '${modeLabel}' (text/surface = ${textSurfaceContrast.toFixed(2)}:1 < 4.5:1).`
    );
  }
  if (mutedSurfaceContrast < 4.5) {
    warnings.push(
      `Contraste WCAG AA insuficiente en '${modeLabel}' (muted/surface = ${mutedSurfaceContrast.toFixed(2)}:1 < 4.5:1).`
    );
  }

  return result;
}

function validateCategories(raw: unknown, warnings: string[]): Record<ToolCategory, string> {
  const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const result = { ...FALLBACK_BRAND_CONFIG.theme.categories };
  for (const key of Object.keys(result) as ToolCategory[]) {
    const candidate = obj[key];
    if (candidate === undefined) continue;
    if (isValidHexColor(candidate) && calculateContrastRatio(candidate, '#ffffff') >= 4.5) {
      result[key] = candidate.toLowerCase();
    } else {
      warnings.push(`Color 'categories.${key}' inválido o con contraste menor a 4.5:1 frente a blanco; usando valor seguro.`);
    }
  }
  return result;
}

function validateSiteUrl(raw: unknown, warnings: string[]): string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'string' && /^https:\/\/[a-z0-9.-]+\/?$/i.test(raw.trim())) return new URL(raw.trim()).origin;
  warnings.push('brand.siteUrl debe ser una dirección como https://ejemplo.com; se omite.');
  return null;
}

function validateAds(raw: unknown, warnings: string[]): BrandConfig['ads'] {
  const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const rawSlots = typeof obj.slots === 'object' && obj.slots !== null ? (obj.slots as Record<string, unknown>) : {};
  const client = typeof obj.client === 'string' && /^ca-pub-\d{16}$/.test(obj.client) ? obj.client : null;
  const slots: Record<AdPlace, string | null> = { home: null, sides: null, sidebar: null, guide: null };
  for (const place of AD_PLACES) {
    const value = rawSlots[place];
    if (typeof value === 'string' && /^\d{6,12}$/.test(value)) slots[place] = value;
  }
  let mode: BrandConfig['ads']['mode'] = obj.mode === 'preview' || obj.mode === 'live' ? obj.mode : 'off';
  if (mode === 'live' && (client === null || AD_PLACES.every((place) => slots[place] === null))) {
    warnings.push('ads.mode="live" necesita ads.client y al menos un número en ads.slots; anuncios apagados.');
    mode = 'off';
  }
  return { mode, client, slots };
}

/** Maximum phase built and authorized in this release */
export const AUTHORIZED_BUILD_MAX_PHASE = 3 as const;

export function validateBrandConfig(raw: unknown): BrandValidationResult {
  const warnings: string[] = [];
  if (typeof raw !== 'object' || raw === null) {
    return {
      config: structuredClone(FALLBACK_BRAND_CONFIG),
      warnings: ['Archivo brand.json ausente o no es un objeto JSON válido.'],
      usedFallback: true,
    };
  }

  const root = raw as Record<string, unknown>;
  if (root.schemaVersion !== 1) {
    warnings.push('schemaVersion no reconocido; aplicando validación compatible v1.');
  }

  const rawBrand =
    typeof root.brand === 'object' && root.brand !== null
      ? (root.brand as Record<string, unknown>)
      : {};
  const rawTheme =
    typeof root.theme === 'object' && root.theme !== null
      ? (root.theme as Record<string, unknown>)
      : {};
  const rawLocale =
    typeof root.locale === 'object' && root.locale !== null
      ? (root.locale as Record<string, unknown>)
      : {};
  const rawFeatures =
    typeof root.features === 'object' && root.features !== null
      ? (root.features as Record<string, unknown>)
      : {};

  const logoUrl = isSafeAssetOrLinkUrl(rawBrand.logoUrl)
    ? rawBrand.logoUrl.trim()
    : FALLBACK_BRAND_CONFIG.brand.logoUrl;
  if (!isSafeAssetOrLinkUrl(rawBrand.logoUrl)) {
    warnings.push('brand.logoUrl inválida o insegura; usando activo por defecto.');
  }

  const faviconUrl = isSafeAssetOrLinkUrl(rawBrand.faviconUrl)
    ? rawBrand.faviconUrl.trim()
    : FALLBACK_BRAND_CONFIG.brand.faviconUrl;

  const contactUrl =
    rawBrand.contactUrl === null || rawBrand.contactUrl === undefined
      ? null
      : isSafeAssetOrLinkUrl(rawBrand.contactUrl, true)
        ? rawBrand.contactUrl.trim()
        : null;

  const privacyUrl =
    rawBrand.privacyUrl === null || rawBrand.privacyUrl === undefined
      ? null
      : isSafeAssetOrLinkUrl(rawBrand.privacyUrl)
        ? rawBrand.privacyUrl.trim()
        : FALLBACK_BRAND_CONFIG.brand.privacyUrl;

  const termsUrl =
    rawBrand.termsUrl === null || rawBrand.termsUrl === undefined
      ? null
      : isSafeAssetOrLinkUrl(rawBrand.termsUrl)
        ? rawBrand.termsUrl.trim()
        : FALLBACK_BRAND_CONFIG.brand.termsUrl;

  const fontFamily =
    typeof rawTheme.fontFamily === 'string' &&
    rawTheme.fontFamily.length <= 160 &&
    SAFE_FONT_RE.test(rawTheme.fontFamily) &&
    !/url\s*\(|expression|;|@/i.test(rawTheme.fontFamily)
      ? rawTheme.fontFamily.trim()
      : FALLBACK_BRAND_CONFIG.theme.fontFamily;

  const radius =
    typeof rawTheme.radius === 'string' && SAFE_RADIUS_RE.test(rawTheme.radius.trim())
      ? rawTheme.radius.trim()
      : FALLBACK_BRAND_CONFIG.theme.radius;

  const defaultMode: ThemeMode =
    rawTheme.defaultMode === 'light' ||
    rawTheme.defaultMode === 'dark' ||
    rawTheme.defaultMode === 'system'
      ? rawTheme.defaultMode
      : 'system';

  const supportedLocales: SupportedLocale[] = Array.isArray(rawLocale.supported)
    ? (rawLocale.supported.filter((x): x is SupportedLocale => x === 'es-MX' || x === 'en') as SupportedLocale[])
    : ['es-MX', 'en'];
  const effectiveSupported: SupportedLocale[] =
    supportedLocales.length > 0 ? Array.from(new Set(supportedLocales)) : ['es-MX', 'en'];

  const defaultLocale: SupportedLocale =
    (rawLocale.default === 'es-MX' || rawLocale.default === 'en') &&
    effectiveSupported.includes(rawLocale.default)
      ? rawLocale.default
      : effectiveSupported[0] ?? 'es-MX';

  // brand.json may lower the visible phase but never exceed the authorized build
  const requestedPhase =
    rawFeatures.maxEnabledPhase === 1 ||
    rawFeatures.maxEnabledPhase === 2 ||
    rawFeatures.maxEnabledPhase === 3
      ? rawFeatures.maxEnabledPhase
      : 1;
  if (requestedPhase > AUTHORIZED_BUILD_MAX_PHASE) {
    warnings.push(
      `maxEnabledPhase=${requestedPhase} excede la fase autorizada (${AUTHORIZED_BUILD_MAX_PHASE}); limitado a Fase ${AUTHORIZED_BUILD_MAX_PHASE}.`
    );
  }

  const overrides: Record<string, boolean> = {};
  if (typeof rawFeatures.overrides === 'object' && rawFeatures.overrides !== null) {
    for (const [k, v] of Object.entries(rawFeatures.overrides as Record<string, unknown>)) {
      if (typeof v === 'boolean' && /^[A-Z0-9-]{3,16}$/.test(k)) {
        overrides[k] = v;
      }
    }
  }

  const config: BrandConfig = {
    schemaVersion: 1,
    brand: {
      name: sanitizePlainText(rawBrand.name, FALLBACK_BRAND_CONFIG.brand.name, 80),
      shortName: sanitizePlainText(rawBrand.shortName, FALLBACK_BRAND_CONFIG.brand.shortName, 32),
      tagline: sanitizePlainText(rawBrand.tagline, FALLBACK_BRAND_CONFIG.brand.tagline, 160),
      logoUrl,
      faviconUrl,
      contactUrl,
      privacyUrl,
      termsUrl,
      siteUrl: validateSiteUrl(rawBrand.siteUrl, warnings),
    },
    theme: {
      light: validatePalette(rawTheme.light, FALLBACK_BRAND_CONFIG.theme.light, 'light', warnings),
      dark: validatePalette(rawTheme.dark, FALLBACK_BRAND_CONFIG.theme.dark, 'dark', warnings),
      categories: validateCategories(rawTheme.categories, warnings),
      fontFamily,
      radius,
      defaultMode,
    },
    locale: {
      default: defaultLocale,
      supported: effectiveSupported,
    },
    features: {
      maxEnabledPhase: Math.min(requestedPhase, AUTHORIZED_BUILD_MAX_PHASE) as 1 | 2 | 3,
      networkTools: rawFeatures.networkTools === true,
      telemetry: false,
      overrides,
    },
    ads: validateAds(root.ads, warnings),
  };

  return {
    config,
    warnings,
    usedFallback: false,
  };
}

export function applyBrandTokensToDocument(
  config: BrandConfig,
  effectiveTheme: 'light' | 'dark'
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const palette = effectiveTheme === 'dark' ? config.theme.dark : config.theme.light;

  root.dataset.theme = effectiveTheme;
  root.classList.toggle('dark', effectiveTheme === 'dark');

  root.style.setProperty('--color-primary', palette.primary);
  root.style.setProperty('--color-background', palette.background);
  root.style.setProperty('--color-surface', palette.surface);
  root.style.setProperty('--color-text', palette.text);
  root.style.setProperty('--color-muted', palette.muted);
  root.style.setProperty('--color-border', palette.border);
  root.style.setProperty('--color-accent', palette.accent);
  root.style.setProperty('--color-success', palette.success);
  root.style.setProperty('--color-warning', palette.warning);
  root.style.setProperty('--color-danger', palette.danger);
  for (const [id, color] of Object.entries(config.theme.categories)) {
    root.style.setProperty(`--cat-${id}`, color);
  }
  root.style.setProperty('--font-sans', config.theme.fontFamily);
  root.style.setProperty('--radius-base', config.theme.radius);

  const faviconEl = document.getElementById('brand-favicon') as HTMLLinkElement | null;
  if (faviconEl) {
    faviconEl.href = config.brand.faviconUrl;
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', palette.surface);
}

export async function loadRuntimeBrandConfig(url: string = '/config/brand.json'): Promise<BrandValidationResult> {
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-cache',
    });
    if (!response.ok) {
      return {
        config: structuredClone(FALLBACK_BRAND_CONFIG),
        warnings: [`No se pudo cargar ${url} (HTTP ${response.status}); usando configuración de respaldo.`],
        usedFallback: true,
      };
    }
    const json: unknown = await response.json();
    return validateBrandConfig(json);
  } catch {
    return {
      config: structuredClone(FALLBACK_BRAND_CONFIG),
      warnings: [`Error al leer ${url}; usando configuración de respaldo.`],
      usedFallback: true,
    };
  }
}
