import { strToU8, zlibSync } from 'fflate';

export type SniffedType = 'png' | 'jpeg' | 'webp' | 'gif' | 'pdf' | 'zip' | 'unknown';

export function sniffType(b: Uint8Array): SniffedType {
  const at = (i: number, s: string) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
  if (b[0] === 0x89 && at(1, 'PNG\r\n\x1a\n')) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (at(0, 'RIFF') && at(8, 'WEBP')) return 'webp';
  if (at(0, 'GIF8')) return 'gif';
  if (at(0, '%PDF-')) return 'pdf';
  if (at(0, 'PK\x03\x04')) return 'zip';
  return 'unknown';
}

/** Reads dimensions from the header, so oversized images are rejected before decoding */
export function imageSize(b: Uint8Array): { width: number; height: number } | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const type = sniffType(b);
  try {
    if (type === 'png') return { width: v.getUint32(16), height: v.getUint32(20) };
    if (type === 'gif') return { width: v.getUint16(6, true), height: v.getUint16(8, true) };
    if (type === 'webp') {
      const kind = String.fromCharCode(...b.slice(12, 16));
      const u24 = (i: number) => v.getUint16(i, true) | (v.getUint8(i + 2) << 16);
      if (kind === 'VP8X') return { width: u24(24) + 1, height: u24(27) + 1 };
      if (kind === 'VP8 ') return { width: v.getUint16(26, true) & 0x3fff, height: v.getUint16(28, true) & 0x3fff };
      if (kind === 'VP8L') {
        const n = v.getUint32(21, true);
        return { width: (n & 0x3fff) + 1, height: ((n >>> 14) & 0x3fff) + 1 };
      }
      return null;
    }
    if (type === 'jpeg') {
      let i = 2;
      while (i < b.length) {
        if (b[i] !== 0xff) return null;
        const m = b[i + 1]!;
        if (m === 0xff) {
          i++;
          continue;
        }
        if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { width: v.getUint16(i + 7), height: v.getUint16(i + 5) };
        i += 2 + v.getUint16(i + 2);
      }
    }
  } catch {
    return null; // truncated header
  }
  return null;
}

function crc32(b: Uint8Array): number {
  let c = ~0;
  for (const x of b) {
    c ^= x;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}

/** Minimal RGBA encoder used for synthetic samples and tests */
export function encodePng(width: number, height: number, pixel: (x: number, y: number) => [number, number, number, number], text?: [string, string]): Uint8Array {
  const raw = new Uint8Array(height * (1 + width * 4));
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) raw.set(pixel(x, y), y * (1 + width * 4) + 1 + x * 4);
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length);
    const v = new DataView(out.buffer);
    v.setUint32(0, data.length);
    out.set(strToU8(type), 4);
    out.set(data, 8);
    v.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
    return out;
  };
  const head = new Uint8Array(13);
  const hv = new DataView(head.buffer);
  hv.setUint32(0, width);
  hv.setUint32(4, height);
  head.set([8, 6, 0, 0, 0], 8);
  return concatBytes([
    Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    chunk('IHDR', head),
    ...(text ? [chunk('tEXt', strToU8(`${text[0]}\0${text[1]}`, true))] : []),
    chunk('IDAT', zlibSync(raw)),
    chunk('IEND', new Uint8Array(0)),
  ]);
}

export function concatBytes(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export function samplePng(width = 64, height = 48): Uint8Array {
  return encodePng(width, height, (x, y) => [Math.round((x * 255) / width), Math.round((y * 255) / height), 160, 255]);
}

export const toHex = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export function toBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
