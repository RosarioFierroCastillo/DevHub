const BLOCK = 4096;
const MAX_PARTITION_ORDER = 6;

class BitWriter {
  private bytes = new Uint8Array(1 << 15);
  private length = 0;
  private acc = 0;
  private used = 0;

  /** Writes the lowest `count` bits of value, 0 to 32 */
  write(value: number, count: number): void {
    for (let left = count; left > 0; ) {
      const take = Math.min(8 - this.used, left);
      const chunk = (value >>> (left - take)) & ((1 << take) - 1);
      this.acc = (this.acc << take) | chunk;
      this.used += take;
      left -= take;
      if (this.used === 8) this.push();
    }
  }

  unary(zeros: number): void {
    for (let left = zeros; left > 0; left -= 32) this.write(0, Math.min(left, 32));
    this.write(1, 1);
  }

  private push(): void {
    if (this.length === this.bytes.length) {
      const bigger = new Uint8Array(this.bytes.length * 2);
      bigger.set(this.bytes);
      this.bytes = bigger;
    }
    this.bytes[this.length++] = this.acc;
    this.acc = 0;
    this.used = 0;
  }

  align(): void {
    if (this.used > 0) this.write(0, 8 - this.used);
  }

  view(): Uint8Array {
    return this.bytes.subarray(0, this.length);
  }
}

function crcTable(bits: 8 | 16, poly: number): Uint16Array {
  const top = 1 << (bits - 1);
  return Uint16Array.from({ length: 256 }, (_, i) => {
    let c = i << (bits - 8);
    for (let k = 0; k < 8; k++) c = c & top ? (c << 1) ^ poly : c << 1;
    return c & ((1 << bits) - 1);
  });
}
const CRC8 = crcTable(8, 0x07);
const CRC16 = crcTable(16, 0x8005);
const crc8 = (b: Uint8Array) => b.reduce((c, x) => CRC8[c ^ x]!, 0);
const crc16 = (b: Uint8Array) => b.reduce((c, x) => ((c << 8) & 0xffff) ^ CRC16[(c >> 8) ^ x]!, 0);

interface Subframe {
  cost: number;
  write: (w: BitWriter) => void;
}

/** Best Rice parameter for a run of values, from their sum */
function rice(sum: number, count: number, max: number): { k: number; bits: number } {
  let best = { k: 0, bits: Infinity };
  for (let k = 0; k <= max; k++) {
    const bits = count * (k + 1) + Math.floor(sum / 2 ** k);
    if (bits < best.bits) best = { k, bits };
    else break;
  }
  return best;
}

function planSubframe(samples: Int32Array, bps: number): Subframe {
  const n = samples.length;
  if (samples.every((v) => v === samples[0])) {
    return { cost: 8 + bps, write: (w) => { w.write(0, 8); w.write(samples[0]!, bps); } };
  }
  let best: Subframe = {
    cost: 8 + bps * n,
    write: (w) => {
      w.write(1 << 1, 8);
      for (const v of samples) w.write(v, bps);
    },
  };

  const paramBits = bps > 17 ? 5 : 4;
  const maxK = paramBits === 5 ? 30 : 14;
  let residual = samples;
  for (let order = 0; order <= Math.min(4, n - 1); order++) {
    if (order > 0) {
      const next = new Int32Array(residual.length - 1);
      for (let i = 0; i < next.length; i++) next[i] = residual[i + 1]! - residual[i]!;
      residual = next;
    }
    const folded = Uint32Array.from(residual, (v) => (v << 1) ^ (v >> 31));

    let top = 0;
    while (top < MAX_PARTITION_ORDER && n % (2 << top) === 0 && n >> (top + 1) > order) top++;
    const size = n >> top;
    let sums = Array.from({ length: 1 << top }, (_, p) => {
      let s = 0;
      for (let i = Math.max(0, p * size - order); i < (p + 1) * size - order; i++) s += folded[i]!;
      return s;
    });
    for (let po = top; po >= 0; po--) {
      const len = n >> po;
      const params = sums.map((s, p) => rice(s, p === 0 ? len - order : len, maxK));
      const cost = 8 + order * bps + 6 + params.reduce((a, r) => a + r.bits + paramBits, 0);
      if (cost < best.cost) {
        best = {
          cost,
          write: (w) => {
            w.write((8 | order) << 1, 8);
            for (let i = 0; i < order; i++) w.write(samples[i]!, bps);
            w.write(paramBits - 4, 2);
            w.write(po, 4);
            let i = 0;
            params.forEach(({ k }, p) => {
              w.write(k, paramBits);
              for (const end = (p + 1) * len - order; i < end; i++) {
                w.unary(folded[i]! >>> k);
                w.write(folded[i]!, k);
              }
            });
          },
        };
      }
      sums = Array.from({ length: sums.length >> 1 }, (_, i) => sums[2 * i]! + sums[2 * i + 1]!);
    }
  }
  return best;
}

/** Lossless FLAC encoder (RFC 9639) for mono or stereo, 16 or 24 bits. Deterministic, without WebAssembly. */
export class FlacEncoder {
  private readonly parts: Uint8Array[] = [];
  private readonly block: Int32Array[];
  private filled = 0;
  private frame = 0;
  private total = 0;
  private minFrame = Infinity;
  private maxFrame = 0;

  constructor(private readonly rate: number, private readonly channels: 1 | 2, private readonly bits: 16 | 24) {
    this.block = Array.from({ length: channels }, () => new Int32Array(BLOCK));
  }

  write(planes: Int32Array[]): void {
    const n = planes[0]!.length;
    for (let at = 0; at < n; ) {
      const take = Math.min(BLOCK - this.filled, n - at);
      this.block.forEach((b, c) => b.set(planes[c]!.subarray(at, at + take), this.filled));
      this.filled += take;
      at += take;
      if (this.filled === BLOCK) this.emit();
    }
  }

  private emit(): void {
    const n = this.filled;
    const planes = this.block.map((b) => b.subarray(0, n));
    let assignment = this.channels - 1;
    let subframes: Subframe[];
    if (this.channels === 2) {
      const [l, r] = planes as [Int32Array, Int32Array];
      const mid = l.map((v, i) => (v + r[i]!) >> 1);
      const side = l.map((v, i) => v - r[i]!);
      const [L, R, M, S] = [planSubframe(l, this.bits), planSubframe(r, this.bits), planSubframe(mid, this.bits), planSubframe(side, this.bits + 1)];
      const options: Array<[number, Subframe[]]> = [[1, [L, R]], [8, [L, S]], [9, [S, R]], [10, [M, S]]];
      const cost = (s: Subframe[]) => s[0]!.cost + s[1]!.cost;
      [assignment, subframes] = options.reduce((a, b) => (cost(b[1]) < cost(a[1]) ? b : a));
    } else {
      subframes = [planSubframe(planes[0]!, this.bits)];
    }

    const w = new BitWriter();
    w.write(0xfff8, 16);
    w.write(n === BLOCK ? 12 : 7, 4);
    w.write(0, 4); // sample rate: see STREAMINFO
    w.write(assignment, 4);
    w.write(this.bits === 16 ? 4 : 6, 3);
    w.write(0, 1);
    this.writeFrameNumber(w);
    if (n !== BLOCK) w.write(n - 1, 16);
    w.write(crc8(w.view()), 8);
    for (const s of subframes) s.write(w);
    w.align();
    w.write(crc16(w.view()), 16);

    const bytes = w.view().slice();
    this.parts.push(bytes);
    this.minFrame = Math.min(this.minFrame, bytes.length);
    this.maxFrame = Math.max(this.maxFrame, bytes.length);
    this.total += n;
    this.frame++;
    this.filled = 0;
  }

  /** Same scheme as UTF-8 */
  private writeFrameNumber(w: BitWriter): void {
    const n = this.frame;
    if (n < 0x80) return w.write(n, 8);
    let extra = 1;
    while (n >= 2 ** (5 * extra + 6)) extra++;
    w.write(((0xff00 >> (extra + 1)) & 0xff) | (n >>> (6 * extra)), 8);
    for (let i = extra - 1; i >= 0; i--) w.write(0x80 | ((n >>> (6 * i)) & 0x3f), 8);
  }

  finish(): Uint8Array[] {
    if (this.filled > 0) this.emit();
    const w = new BitWriter();
    w.write(0x664c6143, 32); // fLaC
    w.write(0x80, 8);
    w.write(34, 24);
    w.write(BLOCK, 16);
    w.write(BLOCK, 16);
    w.write(this.frame ? this.minFrame : 0, 24);
    w.write(this.maxFrame, 24);
    w.write(this.rate, 20);
    w.write(this.channels - 1, 3);
    w.write(this.bits - 1, 5);
    w.write(Math.floor(this.total / 2 ** 32), 4);
    w.write(this.total >>> 0, 32);
    for (let i = 0; i < 4; i++) w.write(0, 32); // MD5 0 means "not provided"
    return [w.view().slice(), ...this.parts];
  }
}
