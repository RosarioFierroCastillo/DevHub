import { FlacEncoder } from './flac';

export type AudioFormat = 'mp3' | 'm4a' | 'wav' | 'flac';
export const AUDIO_MIME: Record<AudioFormat, string> = { mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', flac: 'audio/flac' };

export interface PcmWriter {
  write(planes: Float32Array[]): void | Promise<void>;
  finish(): Blob | Promise<Blob>;
}

export function toIntegers(plane: Float32Array, bits: 16 | 24): Int32Array {
  const scale = 2 ** (bits - 1);
  return Int32Array.from(plane, (v) => Math.max(-scale, Math.min(scale - 1, Math.round(v * scale))));
}

const blob = (parts: Uint8Array[], format: AudioFormat) => new Blob(parts as BlobPart[], { type: AUDIO_MIME[format] });

export function wavWriter(rate: number, channels: number, bits: 16 | 24): PcmWriter {
  const parts: Uint8Array[] = [];
  const size = bits / 8;
  let bytes = 0;
  return {
    write(planes) {
      const ints = planes.map((p) => toIntegers(p, bits));
      const out = new Uint8Array(ints[0]!.length * channels * size);
      let at = 0;
      for (let i = 0; i < ints[0]!.length; i++) {
        for (const plane of ints) {
          const v = plane[i]!;
          for (let b = 0; b < size; b++) out[at++] = v >> (8 * b);
        }
      }
      bytes += out.length;
      parts.push(out);
    },
    finish() {
      const head = new DataView(new ArrayBuffer(44));
      const text = (at: number, s: string) => [...s].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
      text(0, 'RIFF');
      head.setUint32(4, 36 + bytes + (bytes % 2), true);
      text(8, 'WAVEfmt ');
      head.setUint32(16, 16, true);
      head.setUint16(20, 1, true);
      head.setUint16(22, channels, true);
      head.setUint32(24, rate, true);
      head.setUint32(28, rate * channels * size, true);
      head.setUint16(32, channels * size, true);
      head.setUint16(34, bits, true);
      text(36, 'data');
      head.setUint32(40, bytes, true);
      return blob([new Uint8Array(head.buffer), ...parts, new Uint8Array(bytes % 2)], 'wav');
    },
  };
}

export function flacWriter(rate: number, channels: 1 | 2, bits: 16 | 24): PcmWriter {
  const encoder = new FlacEncoder(rate, channels, bits);
  return {
    write: (planes) => encoder.write(planes.map((p) => toIntegers(p, bits))),
    finish: () => blob(encoder.finish(), 'flac'),
  };
}

export async function mp3Writer(rate: number, channels: 1 | 2, kbps: number): Promise<PcmWriter> {
  const { Mp3Encoder } = await import('@breezystack/lamejs');
  const encoder = new Mp3Encoder(channels, rate, kbps);
  const parts: Uint8Array[] = [];
  // The encoder reuses its buffer, so each result is copied
  const keep = (b: Uint8Array) => b.length > 0 && parts.push(new Uint8Array(b));
  return {
    write(planes) {
      const [left, right] = planes.map((p) => Int16Array.from(toIntegers(p, 16)));
      for (let i = 0; i < left!.length; i += 1152) keep(encoder.encodeBuffer(left!.subarray(i, i + 1152), right?.subarray(i, i + 1152)));
    },
    finish() {
      keep(encoder.flush());
      return blob(parts, 'mp3');
    },
  };
}
