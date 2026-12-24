import { defineSchemaTool, fileFrom, mapResult } from '@/core/schema/schemaTool';
import type { HashAlgorithm } from './engine';

export const f221Tool = defineSchemaTool({
  id: 'F2-21', slug: 'hash-archivos', category: 'encoding-crypto', phase: 2, mode: 'manual',
  title: ['Hash e integridad de archivos', 'File hash and integrity'],
  description: ['Calcula SHA-256, SHA-512 o MD5 y compara el resultado con un valor esperado.', 'Calculates SHA-256, SHA-512 or MD5 and compares it with an expected value.'],
  keywords: ['hash', 'sha256', 'sha512', 'md5', 'checksum', 'integridad'],
  icon: 'Fingerprint', fileName: 'hashes.tsv',
  fields: [
    { key: 'algorithm', kind: 'select', label: ['Algoritmo', 'Algorithm'], options: [['SHA-256', ['SHA-256', 'SHA-256']], ['SHA-512', ['SHA-512', 'SHA-512']], ['MD5', ['MD5 (solo compatibilidad)', 'MD5 (compatibility only)']]] },
    { key: 'encoding', kind: 'select', label: ['Salida', 'Output'], options: [['hex', ['Hexadecimal', 'Hexadecimal']], ['base64', ['Base64', 'Base64']]] },
    { key: 'expected', kind: 'text', label: ['Hash esperado (opcional)', 'Expected hash (optional)'] },
    { key: 'files', kind: 'files', multiple: true, label: ['Archivos', 'Files'] },
  ],
  sample: () => ({ expected: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', files: [fileFrom('abc.txt', 'abc')] }),
  run: async (v, { tr, signal }) => {
    const { hashFiles } = await import('./engine');
    return mapResult(await hashFiles(v.files('files'), v.str('algorithm') as HashAlgorithm, v.str('encoding') as 'hex' | 'base64', v.str('expected'), signal, tr), (rows) => ({
      tables: [{ headers: [tr('Archivo', 'File'), 'Hash', tr('Comparación', 'Comparison')], rows: rows.map((r) => [r.name, r.hash, r.match === null ? '—' : r.match ? tr('Coincide', 'Match') : tr('NO coincide', 'NO match')]) }],
    }));
  },
});
