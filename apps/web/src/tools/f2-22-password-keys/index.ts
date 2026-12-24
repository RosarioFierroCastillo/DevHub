import { defineSchemaTool, mapResult } from '@/core/schema/schemaTool';
import type { KeyEncoding } from './engine';

export const f222aTool = defineSchemaTool({
  id: 'F2-22A', slug: 'evaluador-contrasenas', category: 'encoding-crypto', phase: 2, sensitive: true,
  title: ['Evaluador de contraseñas', 'Password evaluator'],
  description: ['Estima la fortaleza de una contraseña y explica sus debilidades. Nada se guarda ni se envía.', 'Estimates password strength and explains its weaknesses. Nothing is stored or sent.'],
  keywords: ['contraseña', 'password', 'fortaleza', 'seguridad', 'entropia'],
  icon: 'ShieldCheck', required: ['password'],
  fields: [{ key: 'password', kind: 'password', label: ['Contraseña', 'Password'], help: ['Puntuación por longitud, variedad y patrones comunes.', 'Scored by length, variety and common patterns.'] }],
  sample: () => ({ password: 'Verano2026abc' }),
  run: async (v, { tr }) => {
    const { evaluatePassword } = await import('./engine');
    const names = [tr('Muy débil', 'Very weak'), tr('Débil', 'Weak'), tr('Regular', 'Fair'), tr('Buena', 'Good'), tr('Fuerte', 'Strong')];
    return mapResult(evaluatePassword(v.str('password'), tr), (r) => ({
      stats: [[tr('Resultado', 'Result'), `${names[r.score]} (${r.score}/4)`] as const, [tr('Entropía estimada', 'Estimated entropy'), `${r.bits} bits`] as const, [tr('Longitud', 'Length'), String(r.length)] as const],
      tables: [{ headers: [tr('Observaciones', 'Findings')], rows: r.findings.map((f) => [f]) }],
    }));
  },
});

export const f222bTool = defineSchemaTool({
  id: 'F2-22B', slug: 'generador-claves', category: 'encoding-crypto', phase: 2, mode: 'manual', sensitive: true,
  title: ['Generador de claves', 'Key generator'],
  description: ['Genera claves aleatorias seguras para API, cifrado o firmas HMAC.', 'Generates secure random keys for APIs, encryption or HMAC signatures.'],
  keywords: ['clave', 'key', 'secret', 'aes', 'hmac', 'api key', 'aleatorio'],
  icon: 'Key', fileName: 'claves.txt',
  fields: [
    { key: 'bits', kind: 'select', label: ['Tamaño', 'Size'], default: '256', options: ['128', '192', '256', '384', '512'].map((b) => [b, [`${b} bits`, `${b} bits`]] as const) },
    { key: 'encoding', kind: 'select', label: ['Formato', 'Format'], options: [['hex', ['Hexadecimal', 'Hexadecimal']], ['base64', ['Base64', 'Base64']], ['base64url', ['Base64URL', 'Base64URL']]] },
    { key: 'count', kind: 'number', label: ['Cantidad', 'Count'], default: '1' },
  ],
  sample: () => ({ count: '3' }),
  run: async (v, { tr }) => {
    const { generateKeys } = await import('./engine');
    return mapResult(generateKeys(v.num('bits'), v.num('count'), v.str('encoding') as KeyEncoding, tr), (keys) => ({ text: keys.join('\n') }));
  },
});
