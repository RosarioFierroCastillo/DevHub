import { defineSchemaTool, mapResult } from '@/core/schema/schemaTool';

const encode = (v: object) => btoa(JSON.stringify(v)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const f212Tool = defineSchemaTool({
  id: 'F2-12', slug: 'jwt-decoder', category: 'encoding-crypto', phase: 2,
  title: ['Decodificador JWT', 'JWT decoder'],
  description: ['Muestra encabezado, contenido y vigencia de un JWT. No verifica la firma ni transmite el token.', 'Shows header, payload and validity dates of a JWT. It does not verify the signature or transmit the token.'],
  keywords: ['jwt', 'token', 'bearer', 'exp', 'claims', 'decodificar'],
  icon: 'KeyRound', required: ['token'], sensitive: true, fileName: 'jwt.txt',
  fields: [
    { key: 'reference', kind: 'datetime', label: ['Fecha de referencia (UTC)', 'Reference time (UTC)'], help: ['Vacío usa la hora actual.', 'Empty uses the current time.'] },
    { key: 'token', kind: 'textarea', label: ['Token', 'Token'], rows: 6 },
  ],
  sample: () => ({ reference: '2026-06-01T00:00', token: `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: 'demo', role: 'lector', iat: 1767225600, exp: 1798761600 })}.${btoa('firma-de-ejemplo').replace(/=+$/, '')}` }),
  run: async (v, { tr }) => {
    const { decodeJwt } = await import('./engine');
    const ref = v.str('reference');
    const now = ref ? Date.parse(`${ref}Z`) : Date.now();
    const status = { expired: tr('Vencido', 'Expired'), 'not-yet': tr('Aún no vigente', 'Not valid yet'), 'in-window': tr('Dentro de su periodo', 'Within its period'), 'no-dates': tr('Sin fechas de vigencia', 'No validity dates') };
    const names = { iat: tr('Emitido (iat)', 'Issued (iat)'), nbf: tr('Válido desde (nbf)', 'Not before (nbf)'), exp: tr('Vence (exp)', 'Expires (exp)') };
    return mapResult(decodeJwt(v.str('token'), now, tr), (j) => ({
      stats: [
        [tr('Firma', 'Signature'), tr('NO verificada', 'NOT verified')] as const,
        [tr('Vigencia por fechas', 'Validity by dates'), status[j.status]] as const,
        [tr('Algoritmo declarado', 'Declared algorithm'), j.algorithm] as const,
        ...j.times.map((x) => [names[x.claim], x.iso] as const),
      ],
      text: `// Header\n${j.header}\n\n// Payload\n${j.payload}`,
    }));
  },
});
