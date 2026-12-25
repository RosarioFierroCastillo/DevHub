// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { FlacEncoder } from './flac';
import { mixChannels, Resampler } from './resampler';
import { flacWriter, mp3Writer, toIntegers, wavWriter } from './writers';

const tone = (rate: number, seconds: number, hz: number, gain = 0.5) => Float32Array.from({ length: Math.round(rate * seconds) }, (_, i) => gain * Math.sin((2 * Math.PI * hz * i) / rate));
const rms = (a: Float32Array) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
const join = (parts: Float32Array[]) => Float32Array.from(parts.flatMap((p) => [...p]));

/** Independent minimal decoder: enough of RFC 9639 to check that the encoder loses nothing */
function decodeFlac(data: Uint8Array): { rate: number; total: number; planes: number[][] } {
  let pos = 0;
  const bit = () => (data[pos >> 3]! >> (7 - (pos++ & 7))) & 1;
  const read = (n: number) => { let v = 0; for (let i = 0; i < n; i++) v = v * 2 + bit(); return v; };
  const signed = (n: number) => { const v = read(n); return v >= 2 ** (n - 1) ? v - 2 ** n : v; };
  expect(read(32)).toBe(0x664c6143);
  read(8 + 24 + 32 + 48);
  const rate = read(20);
  const channels = read(3) + 1;
  const bits = read(5) + 1;
  const total = read(36);
  read(128);
  const planes: number[][] = Array.from({ length: channels }, () => []);
  for (let frame = 0; pos < data.length * 8; frame++) {
    const start = pos / 8;
    expect(read(16)).toBe(0xfff8);
    const sizeCode = read(4);
    read(4);
    const assignment = read(4);
    read(4);
    let number = read(8);
    if (number >= 0x80) {
      let extra = 0;
      while (number & (0x40 >> extra)) extra++;
      number &= 0x3f >> extra;
      for (let i = 0; i < extra; i++) number = number * 64 + (read(8) & 0x3f);
    }
    expect(number).toBe(frame);
    const n = sizeCode === 12 ? 4096 : read(16) + 1;
    let crc = 0;
    for (const x of data.subarray(start, pos / 8)) { crc ^= x; for (let k = 0; k < 8; k++) crc = crc & 0x80 ? ((crc << 1) ^ 7) & 0xff : crc << 1; }
    expect(read(8)).toBe(crc);
    const sub = Array.from({ length: channels }, (_, c) => {
      const bps = bits + ((assignment === 8 || assignment === 10) && c === 1 ? 1 : assignment === 9 && c === 0 ? 1 : 0);
      const type = read(8) >> 1;
      if (type === 0) return Array<number>(n).fill(signed(bps));
      if (type === 1) return Array.from({ length: n }, () => signed(bps));
      const order = type - 8;
      const out = Array.from({ length: order }, () => signed(bps));
      const paramBits = 4 + read(2);
      const parts = 2 ** read(4);
      const coef = [[], [1], [2, -1], [3, -3, 1], [4, -6, 4, -1]][order]!;
      for (let p = 0; p < parts; p++) {
        const k = read(paramBits);
        for (let i = p === 0 ? order : 0; i < n / parts; i++) {
          let q = 0;
          while (!bit()) q++;
          const u = q * 2 ** k + read(k);
          out.push(coef.reduce((s, w, j) => s + w * out[out.length - 1 - j]!, 0) + (u % 2 ? -(u + 1) / 2 : u / 2));
        }
      }
      return out;
    });
    pos = Math.ceil(pos / 8) * 8;
    crc = 0;
    for (const x of data.subarray(start, pos / 8)) { crc ^= x << 8; for (let k = 0; k < 8; k++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x8005) & 0xffff : crc << 1; }
    expect(read(16)).toBe(crc);
    const [a, b] = sub as [number[], number[]];
    if (assignment === 8) sub[1] = a.map((v, i) => v - b[i]!);
    if (assignment === 9) sub[0] = a.map((v, i) => v + b[i]!);
    if (assignment === 10) {
      sub[0] = a.map((m, i) => (2 * m + (b[i]! & 1) + b[i]!) / 2);
      sub[1] = a.map((m, i) => (2 * m + (b[i]! & 1) - b[i]!) / 2);
    }
    sub.forEach((s, c) => { for (const v of s) planes[c]!.push(v); });
  }
  return { rate, total, planes };
}
const flat = (parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((p) => [...p]));

describe('FLAC encoder', () => {
  let seed = 7;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  const cases: Array<[string, 16 | 24, (i: number, c: number) => number]> = [
    ['silence', 16, () => 0],
    ['tone', 16, (i, c) => Math.round(9000 * Math.sin(i / (20 + c)))],
    ['related channels', 16, (i, c) => Math.round(9000 * Math.sin(i / 20)) + c * 3],
    ['noise at full scale', 16, () => Math.floor(random() * 65536) - 32768],
    ['alternating extremes', 16, (i, c) => ((i + c) % 2 ? 32767 : -32768)],
    ['24-bit extremes', 24, (i, c) => ((i + c) % 2 ? 8388607 : -8388608)],
    ['24-bit tone', 24, (i, c) => Math.round(4_000_000 * Math.sin(i / 33 + c))],
  ];
  it.each(cases)('keeps every sample: %s', (_, bits, f) => {
    for (const channels of [1, 2] as const) {
      const length = 4096 * 2 + 1234;
      const planes = Array.from({ length: channels }, (_, c) => Int32Array.from({ length }, (_, i) => f(i, c)));
      const e = new FlacEncoder(44100, channels, bits);
      for (let i = 0; i < length; i += 1000) e.write(planes.map((p) => p.subarray(i, i + 1000)));
      const d = decodeFlac(flat(e.finish()));
      expect(d).toMatchObject({ rate: 44100, total: length });
      expect(d.planes).toEqual(planes.map((p) => [...p]));
    }
  });
  it('numbers frames past one and two bytes', () => {
    const e = new FlacEncoder(48000, 1, 16);
    e.write([new Int32Array(4096 * 2050 + 1)]);
    expect(decodeFlac(flat(e.finish())).total).toBe(4096 * 2050 + 1);
  });
  it('compresses real tones well below WAV', async () => {
    const plane = tone(44100, 1, 440);
    const f = flacWriter(44100, 1, 16);
    await f.write([plane]);
    expect((await f.finish()).size).toBeLessThan(plane.length * 2 * 0.6);
  });
});

describe('Resampler', () => {
  it.each([[44100, 48000], [48000, 44100], [22050, 48000], [96000, 44100]])('keeps pitch and level from %i to %i', (from, to) => {
    const r = new Resampler(from, to);
    const out = join([r.push(tone(from, 0.5, 1000)), r.flush()]);
    expect(out.length).toBe(to / 2);
    const expected = tone(to, 0.5, 1000);
    const middle = (a: Float32Array) => a.subarray(2000, a.length - 2000);
    expect(rms(middle(out).map((v, i) => v - middle(expected)[i]!))).toBeLessThan(0.001);
  });
  it('gives the same result whatever the block size', () => {
    const input = tone(44100, 0.2, 700);
    const whole = new Resampler(44100, 48000);
    const pieces = new Resampler(44100, 48000);
    const a = join([whole.push(input), whole.flush()]);
    const parts: Float32Array[] = [];
    for (let i = 0; i < input.length; i += 333) parts.push(pieces.push(input.subarray(i, i + 333)));
    expect(join([...parts, pieces.flush()])).toEqual(a);
  });
  it('removes what the lower rate cannot hold instead of folding it back', () => {
    const r = new Resampler(48000, 16000);
    expect(rms(join([r.push(tone(48000, 0.5, 12000)), r.flush()]).subarray(500, 7500))).toBeLessThan(0.001);
  });
});

describe('Channels and files', () => {
  it('mixes without clipping', () => {
    const one = new Float32Array(4).fill(1);
    expect(mixChannels([one], 2)).toEqual([one, one]);
    for (const n of [2, 4, 6]) for (const target of [1, 2]) for (const p of mixChannels(Array.from({ length: n }, () => one), target)) expect(Math.max(...p)).toBeLessThanOrEqual(1.000001);
  });
  it('clamps and round-trips 16 and 24 bits', () => {
    expect([...toIntegers(Float32Array.of(2, -2, 1 / 32768, 0), 16)]).toEqual([32767, -32768, 1, 0]);
    expect([...toIntegers(Float32Array.of(5 / 8388608), 24)]).toEqual([5]);
  });
  it('writes a valid WAV, padding odd data', async () => {
    const w = wavWriter(8000, 1, 24);
    await w.write([Float32Array.of(0, -1 / 8388608, 0.5)]);
    const v = new DataView(await (await w.finish()).arrayBuffer());
    expect([v.byteLength, v.getUint32(4, true), v.getUint32(40, true), v.getUint16(34, true)]).toEqual([54, 46, 9, 24]);
    expect([v.getUint8(47), v.getUint8(48), v.getUint8(49)]).toEqual([255, 255, 255]);
  });
  it('writes MP3 frames at the requested bitrate', async () => {
    const w = await mp3Writer(44100, 2, 128);
    await w.write([tone(44100, 2, 440), tone(44100, 2, 660)]);
    const b = new Uint8Array(await (await w.finish()).arrayBuffer());
    expect([b[0], b[1]! & 0xe0]).toEqual([0xff, 0xe0]);
    expect((b.length * 8) / 2 / 1000).toBeCloseTo(128, -1);
  });
});
