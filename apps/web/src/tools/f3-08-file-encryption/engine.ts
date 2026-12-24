import { fail, ok, type ToolResult } from '@/core/contracts';
import { concatBytes } from '@/core/files/binary';
import { sanitizeFileName } from '@/core/security';
import { ES, type InputFile, type OutputFile, type Tr } from '@/core/schema/schemaTool';

/**
 * Container v1 (docs/decisions/0007):
 *   magic "LFENC" | version 1 | iterations u32 BE | salt 16 | nonce 12 | AES-256-GCM(ciphertext + 16-byte tag)
 * The 38-byte header is authenticated as additional data.
 * Plaintext: name length u16 BE | UTF-8 name | file bytes.
 * Key: PBKDF2-HMAC-SHA-256 over the NFC-normalized UTF-8 password.
 */
const MAGIC = new TextEncoder().encode('LFENC');
const VERSION = 1;
const HEADER = 38;
export const ITERATIONS = 600_000;
const MIN_PASSWORD = 12;

async function deriveKey(password: string, salt: Uint8Array, iterations: number, usage: 'encrypt' | 'decrypt'): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt.slice().buffer, iterations }, base, { name: 'AES-GCM', length: 256 }, false, [usage]);
}

const gcm = (header: Uint8Array) => ({ name: 'AES-GCM', iv: header.slice(26, 38).buffer, additionalData: header.slice().buffer, tagLength: 128 });

export async function encryptFile(file: InputFile | undefined, password: string, confirmation: string, tr: Tr = ES): Promise<ToolResult<OutputFile>> {
  if (!file) return fail('COUNT', tr('Agrega un archivo.', 'Add a file.'));
  if ([...password].length < MIN_PASSWORD) return fail('PASSWORD', tr(`Usa una contraseña de al menos ${MIN_PASSWORD} caracteres.`, `Use a password of at least ${MIN_PASSWORD} characters.`));
  if (password !== confirmation) return fail('CONFIRM', tr('Las contraseñas no coinciden.', 'The passwords do not match.'));
  const name = new TextEncoder().encode(file.name);
  if (name.length > 1000) return fail('NAME', tr('El nombre del archivo es demasiado largo.', 'The file name is too long.'));
  const header = new Uint8Array(HEADER);
  header.set(MAGIC);
  header[5] = VERSION;
  new DataView(header.buffer).setUint32(6, ITERATIONS);
  crypto.getRandomValues(header.subarray(10));
  const key = await deriveKey(password, header.subarray(10, 26), ITERATIONS, 'encrypt');
  const plain = concatBytes([Uint8Array.of(name.length >> 8, name.length & 255), name, file.bytes]);
  const sealed = new Uint8Array(await crypto.subtle.encrypt(gcm(header), key, plain.slice().buffer));
  return ok({ name: `${file.name}.enc`, bytes: concatBytes([header, sealed]), mime: 'application/octet-stream' }, [
    tr('Si olvidas la contraseña, nadie podrá recuperar el archivo. Compártela por un medio distinto al del archivo.', 'If you forget the password, nobody can recover the file. Share it through a different channel than the file.'),
    tr('Prueba a descifrarlo antes de borrar el original.', 'Try decrypting it before deleting the original.'),
  ]);
}

export async function decryptFile(file: InputFile | undefined, password: string, tr: Tr = ES): Promise<ToolResult<OutputFile>> {
  if (!file) return fail('COUNT', tr('Agrega un archivo.', 'Add a file.'));
  if (!password) return fail('PASSWORD', tr('Escribe la contraseña.', 'Enter the password.'));
  const b = file.bytes;
  if (b.length < HEADER + 18 || !MAGIC.every((x, i) => b[i] === x)) return fail('FORMAT', tr('El archivo no fue cifrado con esta herramienta o está incompleto.', 'The file was not encrypted with this tool or is incomplete.'));
  if (b[5] !== VERSION) return fail('VERSION', tr(`Versión de formato ${b[5]} no admitida.`, `Format version ${b[5]} is not supported.`));
  const header = b.subarray(0, HEADER);
  const iterations = new DataView(header.buffer, header.byteOffset).getUint32(6);
  // Bounded so a crafted file can neither weaken the key nor freeze the browser
  if (iterations < 100_000 || iterations > 5_000_000) return fail('FORMAT', tr('Los parámetros del archivo no son válidos.', 'The file parameters are not valid.'));
  try {
    const key = await deriveKey(password, header.subarray(10, 26), iterations, 'decrypt');
    const plain = new Uint8Array(await crypto.subtle.decrypt(gcm(header), key, b.slice(HEADER).buffer));
    const len = (plain[0]! << 8) | plain[1]!;
    const name = new TextDecoder().decode(plain.subarray(2, 2 + len));
    return ok({ name: sanitizeFileName(name, 'archivo'), bytes: plain.slice(2 + len), mime: 'application/octet-stream' });
  } catch {
    return fail('AUTH', tr('Contraseña incorrecta, o el archivo está dañado o fue modificado.', 'Wrong password, or the file is damaged or was modified.'));
  }
}
