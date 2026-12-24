import { fail, ok, type ToolResult } from '@/core/contracts';
import { toBase64, toHex } from '@/core/files/binary';
import { ES, type InputFile, type Tr } from '@/core/schema/schemaTool';

const K = Int32Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296));
const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];

/** RFC 1321. Compatibility only: MD5 is broken for security purposes. */
export function md5(data: Uint8Array): Uint8Array {
  const padded = new Uint8Array(((data.length + 72) >>> 6) << 6);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, (data.length << 3) >>> 0, true);
  view.setUint32(padded.length - 4, Math.floor(data.length / 0x20000000), true);
  let [a0, b0, c0, d0] = [0x67452301, 0xefcdab89 | 0, 0x98badcfe | 0, 0x10325476];
  const M = new Int32Array(16);
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) M[i] = view.getInt32(off + i * 4, true);
    let [a, b, c, d] = [a0, b0, c0, d0];
    for (let i = 0; i < 64; i++) {
      const r = i >> 4;
      let f: number;
      let g: number;
      if (r === 0) [f, g] = [(b & c) | (~b & d), i];
      else if (r === 1) [f, g] = [(d & b) | (~d & c), (5 * i + 1) & 15];
      else if (r === 2) [f, g] = [b ^ c ^ d, (3 * i + 5) & 15];
      else [f, g] = [c ^ (b | ~d), (7 * i) & 15];
      f = (f + a + K[i]! + M[g]!) | 0;
      a = d;
      d = c;
      c = b;
      const s = S[r * 4 + (i & 3)]!;
      b = (b + ((f << s) | (f >>> (32 - s)))) | 0;
    }
    a0 = (a0 + a) | 0;
    b0 = (b0 + b) | 0;
    c0 = (c0 + c) | 0;
    d0 = (d0 + d) | 0;
  }
  const out = new DataView(new ArrayBuffer(16));
  [a0, b0, c0, d0].forEach((x, i) => out.setInt32(i * 4, x, true));
  return new Uint8Array(out.buffer);
}

export type HashAlgorithm = 'SHA-256' | 'SHA-512' | 'MD5';

export async function digest(algorithm: HashAlgorithm, data: Uint8Array): Promise<Uint8Array> {
  if (algorithm === 'MD5') return md5(data);
  if (!globalThis.crypto?.subtle) throw new Error('SubtleCrypto requires HTTPS or localhost');
  return new Uint8Array(await crypto.subtle.digest(algorithm, data.slice().buffer));
}

export interface HashRow {
  name: string;
  hash: string;
  match: boolean | null;
}

export async function hashFiles(files: InputFile[], algorithm: HashAlgorithm, encoding: 'hex' | 'base64', expected: string, signal: AbortSignal, tr: Tr = ES): Promise<ToolResult<HashRow[]>> {
  if (files.length === 0) return fail('COUNT', tr('Agrega al menos un archivo.', 'Add at least one file.'));
  const want = expected.trim();
  const size = { 'SHA-256': 32, 'SHA-512': 64, MD5: 16 }[algorithm];
  const isHex = new RegExp(`^[0-9a-f]{${size * 2}}$`, 'i').test(want);
  const isB64 = new RegExp(`^[A-Za-z0-9+/]{${Math.ceil((size * 8) / 6)}}=*$`).test(want);
  if (want && !isHex && !isB64) return fail('EXPECTED', tr(`El hash esperado no tiene el formato de ${algorithm}.`, `The expected hash does not match the ${algorithm} format.`));
  const rows: HashRow[] = [];
  for (const f of files) {
    if (signal.aborted) return fail('CANCELLED', tr('Operación cancelada.', 'Operation cancelled.'));
    const d = await digest(algorithm, f.bytes);
    const match = !want ? null : isHex ? toHex(d) === want.toLowerCase() : toBase64(d).replace(/=+$/, '') === want.replace(/=+$/, '');
    rows.push({ name: f.name, hash: encoding === 'hex' ? toHex(d) : toBase64(d), match });
  }
  return ok(rows, algorithm === 'MD5' ? [tr('MD5 es solo para compatibilidad: no lo uses para seguridad ni para detectar alteraciones intencionales.', 'MD5 is for compatibility only: do not use it for security or to detect deliberate tampering.')] : []);
}
