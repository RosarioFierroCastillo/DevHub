import type { SupportedLocale } from '@/core/contracts';

export const f114Messages: Record<SupportedLocale, Record<string, string>> = {
  'es-MX': {
    'f114.title': 'Generador de Contraseñas Seguras',
    'f114.description':
      'Genera contraseñas y secretos locales con CSPRNG sin sesgo de módulo (rejection sampling), exclusión de caracteres ambiguos y políticas verificables.',
    'f114.badge.privacy':
      '100% Local · CSPRNG sin sesgo de módulo · Nunca se registran, transmiten ni almacenan secretos',
    'f114.btn.generate': 'Generar contraseñas',
    'f114.btn.toggleMask.hide': 'Ocultar en pantalla',
    'f114.btn.toggleMask.show': 'Mostrar en pantalla',
    'f114.opt.length': 'Longitud ({min} – {max})',
    'f114.opt.count': 'Cantidad ({min} – {max})',
    'f114.opt.charsets': 'Alfabetos habilitados',
    'f114.opt.uppercase': 'Mayúsculas (A–Z)',
    'f114.opt.lowercase': 'Minúsculas (a–z)',
    'f114.opt.digits': 'Dígitos (0–9)',
    'f114.opt.symbols': 'Símbolos especiales',
    'f114.opt.symbolMode': 'Conjunto de símbolos',
    'f114.opt.symbolMode.safe': 'Seguros para configuración (!@#$%^&*()-_=+[]{}?)',
    'f114.opt.symbolMode.full': 'Extendidos ASCII (!@#$…;:,./|~)',
    'f114.opt.symbolMode.custom': 'Personalizados',
    'f114.opt.customSymbols': 'Símbolos personalizados',
    'f114.opt.policies': 'Reglas y políticas',
    'f114.opt.excludeAmbiguous': 'Excluir ambiguos (0, O, o, 1, l, I, |)',
    'f114.opt.requireEachSet': 'Exigir al menos 1 carácter de cada alfabeto activo',
    'f114.opt.noSequential': 'Evitar secuencias (abc, 123) y repeticiones triples (aaa)',
    'f114.stats.pool': 'Alfabeto efectivo: {pool} caracteres',
    'f114.stats.entropy': 'Entropía estimada: ~{bits} bits',
    'f114.tier.weak': 'Débil',
    'f114.tier.moderate': 'Moderada',
    'f114.tier.strong': 'Fuerte',
    'f114.tier.very-strong': 'Muy fuerte',
    'f114.list.title': 'Secretos generados en memoria ({count})',
    'f114.list.copyOne': 'Copiar contraseña',
    'f114.output.label': 'Lote de contraseñas generadas',
    'f114.sample.serviceSecret': 'Ejemplo: Secreto de servicio alta entropía (32 chars)',
    'f114.sample.alphanumericSafe': 'Ejemplo: Alfanumérico sin símbolos (24 chars)',
    'f114.sample.customSymbols': 'Ejemplo: Política corporativa con símbolos acotados',
    'f114.warn.shortLength':
      'Longitud menor a {recommended} caracteres. Para cuentas y servicios modernos se recomienda al menos 14–20 caracteres.',
    'f114.warn.lowEntropy':
      'La entropía estimada (~{bits} bits) es baja para resistir ataques de fuerza bruta fuera de línea.',
    'f114.err.invalidLength': 'La longitud debe ser un entero entre {min} y {max}.',
    'f114.err.invalidCount': 'La cantidad debe ser un entero entre {min} y {max}.',
    'f114.err.noCharset': 'Debes activar al menos un alfabeto de caracteres.',
    'f114.err.emptyEffectiveCharset':
      'Uno de los alfabetos seleccionados quedó vacío tras aplicar exclusiones o símbolos personalizados vacíos.',
    'f114.err.lengthTooShortForSets':
      'Reglas incompatibles: la longitud ({length}) es menor que la cantidad de alfabetos obligatorios ({requiredSets}).',
    'f114.err.incompatiblePolicy':
      'Reglas incompatibles: el alfabeto efectivo es demasiado reducido para cumplir la política sin secuencias ni repeticiones.',
    'f114.err.csprngUnavailable':
      'El generador criptográfico del navegador (Web Crypto API) no está disponible.',
    'f114.err.seedForbidden': 'No se permiten semillas deterministas en la generación de secretos.',
  },
  en: {
    'f114.title': 'Secure Password Generator',
    'f114.description':
      'Generate local passwords and secrets using unbiased CSPRNG rejection sampling, ambiguous character exclusion, and verifiable policy checks.',
    'f114.badge.privacy':
      '100% Local · Unbiased CSPRNG · Secrets are never logged, transmitted, or persisted',
    'f114.btn.generate': 'Generate passwords',
    'f114.btn.toggleMask.hide': 'Mask on screen',
    'f114.btn.toggleMask.show': 'Reveal on screen',
    'f114.opt.length': 'Length ({min} – {max})',
    'f114.opt.count': 'Batch count ({min} – {max})',
    'f114.opt.charsets': 'Enabled character sets',
    'f114.opt.uppercase': 'Uppercase (A–Z)',
    'f114.opt.lowercase': 'Lowercase (a–z)',
    'f114.opt.digits': 'Digits (0–9)',
    'f114.opt.symbols': 'Special symbols',
    'f114.opt.symbolMode': 'Symbol set',
    'f114.opt.symbolMode.safe': 'Config-safe (!@#$%^&*()-_=+[]{}?)',
    'f114.opt.symbolMode.full': 'Extended ASCII (!@#$…;:,./|~)',
    'f114.opt.symbolMode.custom': 'Custom symbols',
    'f114.opt.customSymbols': 'Custom symbols',
    'f114.opt.policies': 'Rules & policies',
    'f114.opt.excludeAmbiguous': 'Exclude ambiguous (0, O, o, 1, l, I, |)',
    'f114.opt.requireEachSet': 'Require at least 1 character from each enabled set',
    'f114.opt.noSequential': 'Prevent sequences (abc, 123) and triple repeats (aaa)',
    'f114.stats.pool': 'Effective pool: {pool} chars',
    'f114.stats.entropy': 'Estimated entropy: ~{bits} bits',
    'f114.tier.weak': 'Weak',
    'f114.tier.moderate': 'Moderate',
    'f114.tier.strong': 'Strong',
    'f114.tier.very-strong': 'Very strong',
    'f114.list.title': 'In-memory generated secrets ({count})',
    'f114.list.copyOne': 'Copy password',
    'f114.output.label': 'Generated passwords batch',
    'f114.sample.serviceSecret': 'Sample: High-entropy service secret (32 chars)',
    'f114.sample.alphanumericSafe': 'Sample: Alphanumeric without symbols (24 chars)',
    'f114.sample.customSymbols': 'Sample: Strict policy with restricted custom symbols',
    'f114.warn.shortLength':
      'Length is below {recommended} characters. At least 14–20 characters are recommended for modern accounts and services.',
    'f114.warn.lowEntropy':
      'Estimated entropy (~{bits} bits) is low against offline brute-force attacks.',
    'f114.err.invalidLength': 'Password length must be an integer between {min} and {max}.',
    'f114.err.invalidCount': 'Batch count must be an integer between {min} and {max}.',
    'f114.err.noCharset': 'At least one character set must be enabled.',
    'f114.err.emptyEffectiveCharset':
      'An enabled character set became empty after exclusions or empty custom symbols.',
    'f114.err.lengthTooShortForSets':
      'Incompatible rules: length ({length}) is shorter than the number of required character sets ({requiredSets}).',
    'f114.err.incompatiblePolicy':
      'Incompatible rules: the effective character pool is too narrow to satisfy anti-sequential / anti-repeat rules.',
    'f114.err.csprngUnavailable':
      'Browser Cryptographically Secure Pseudo-Random Number Generator (Web Crypto API) is unavailable.',
    'f114.err.seedForbidden': 'Deterministic seeds are forbidden for secret generation.',
  },
};
