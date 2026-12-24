import { formatBytes } from '@/core/limits';
import { defineSchemaTool, fileFrom, mapResult } from '@/core/schema/schemaTool';

export const f308Tool = defineSchemaTool({
  id: 'F3-08', slug: 'cifrador-archivos', category: 'encoding-crypto', phase: 3, mode: 'manual', sensitive: true,
  title: ['Cifrador de archivos', 'File encryption'],
  description: ['Protege un archivo con contraseña usando AES-256-GCM, o recupera uno protegido aquí.', 'Protects a file with a password using AES-256-GCM, or recovers one protected here.'],
  keywords: ['cifrar', 'descifrar', 'encriptar', 'aes', 'gcm', 'proteger', 'contraseña', 'encrypt'],
  icon: 'Lock',
  fields: [
    { key: 'mode', kind: 'select', label: ['Acción', 'Action'], options: [['encrypt', ['Cifrar', 'Encrypt']], ['decrypt', ['Descifrar', 'Decrypt']]] },
    { key: 'password', kind: 'password', label: ['Contraseña', 'Password'], help: ['No se guarda ni se envía.', 'It is not stored or sent.'] },
    { key: 'confirm', kind: 'password', label: ['Repite la contraseña', 'Repeat the password'], showIf: (v) => v.str('mode') === 'encrypt' },
    { key: 'file', kind: 'files', label: ['Archivo', 'File'] },
  ],
  sample: () => ({ password: 'ejemplo-no-usar-2026', confirm: 'ejemplo-no-usar-2026', file: [fileFrom('nota.txt', 'Contenido de ejemplo')] }),
  run: async (v, { tr }) => {
    const { decryptFile, encryptFile } = await import('./engine');
    const file = v.files('file')[0];
    const res = v.str('mode') === 'encrypt' ? await encryptFile(file, v.str('password'), v.str('confirm'), tr) : await decryptFile(file, v.str('password'), tr);
    return mapResult(res, (f) => ({ stats: [[tr('Tamaño', 'Size'), formatBytes(f.bytes.length)] as const], files: [f] }));
  },
});
