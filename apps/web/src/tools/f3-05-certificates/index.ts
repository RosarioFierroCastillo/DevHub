import { defineSchemaTool, mapResult } from '@/core/schema/schemaTool';

export const f305Tool = defineSchemaTool({
  id: 'F3-05', slug: 'analizador-certificados', category: 'encoding-crypto', phase: 3,
  title: ['Analizador de certificados', 'Certificate analyzer'],
  description: ['Lee certificados X.509 en PEM o DER: vigencia, emisor, nombres y huellas. Nunca pide llaves privadas.', 'Reads X.509 certificates in PEM or DER: validity, issuer, names and fingerprints. It never asks for private keys.'],
  keywords: ['certificado', 'ssl', 'tls', 'x509', 'pem', 'der', 'crt', 'cer', 'vencimiento', 'huella'],
  icon: 'BadgeCheck', fileName: 'certificado.txt',
  fields: [
    { key: 'pem', kind: 'textarea', label: ['Certificado PEM', 'PEM certificate'], placeholder: '-----BEGIN CERTIFICATE-----' },
    { key: 'file', kind: 'files', accept: '.pem,.crt,.cer,.der', label: ['O elige un archivo', 'Or choose a file'] },
  ],
  sample: async () => ({ pem: (await import('./samples')).SAMPLE_EC }),
  run: async (v, { tr }) => {
    const file = v.files('file')[0];
    if (!file && !v.str('pem').trim()) return { ok: true, data: {}, warnings: [] };
    const { readCertificates, validity } = await import('./engine');
    return mapResult(await readCertificates(v.str('pem'), file?.bytes ?? null, tr), (list) => ({
      tables: list.map((c, i) => ({
        title: list.length > 1 ? tr(`Certificado ${i + 1}`, `Certificate ${i + 1}`) : undefined,
        headers: [tr('Dato', 'Field'), tr('Valor', 'Value')],
        rows: [
          [tr('Estado', 'Status'), validity(c, Date.now(), tr)],
          [tr('Emitido para', 'Subject'), c.subject || '—'],
          [tr('Emitido por', 'Issuer'), c.issuer + (c.selfIssued ? tr(' (autoemitido)', ' (self-issued)') : '')],
          [tr('Válido desde', 'Valid from'), c.notBefore.toISOString()],
          [tr('Válido hasta', 'Valid until'), c.notAfter.toISOString()],
          [tr('Nombres alternativos', 'Alternative names'), c.altNames.join(', ') || '—'],
          [tr('Clave pública', 'Public key'), c.publicKey],
          [tr('Algoritmo de firma', 'Signature algorithm'), c.signatureAlgorithm],
          [tr('Uso de la clave', 'Key usage'), [...c.keyUsage, ...c.extendedUsage].join(', ') || '—'],
          [tr('Autoridad certificadora', 'Certificate authority'), c.isCa ? tr('Sí', 'Yes') : 'No'],
          [tr('Número de serie', 'Serial number'), c.serial],
          ['SHA-256', c.sha256],
          ['SHA-1', c.sha1],
          [tr('Versión', 'Version'), `X.509 v${c.version}`],
        ],
      })),
    }));
  },
});
