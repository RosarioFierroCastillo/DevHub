const ZERO_CROSSINGS = 24;
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/**
 * Streaming sample-rate converter for one channel (windowed sinc). Blocks of any size give the same
 * result as the whole signal at once, so joined audio has no clicks between blocks.
 */
export class Resampler {
  private readonly up: number;
  private readonly down: number;
  private readonly half: number;
  private readonly cutoff: number;
  private readonly kernels = new Map<number, Float32Array>();
  private pending: Float32Array;
  /** Input position of pending[0] */
  private base: number;
  private received = 0;
  private produced = 0;

  constructor(from: number, to: number) {
    const d = gcd(from, to);
    this.up = to / d;
    this.down = from / d;
    // Below the lower Nyquist limit, so nothing folds back as noise
    this.cutoff = Math.min(1, to / from) * 0.95;
    this.half = Math.ceil(ZERO_CROSSINGS / this.cutoff);
    this.pending = new Float32Array(this.half);
    this.base = -this.half;
  }

  private kernel(phase: number): Float32Array {
    const cached = this.kernels.get(phase);
    if (cached) return cached;
    const n = this.half * 2;
    const k = new Float32Array(n);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const x = i - this.half + 1 - phase / this.up;
      const w = Math.min(1, Math.abs(x) / this.half);
      const window = 0.42 + 0.5 * Math.cos(Math.PI * w) + 0.08 * Math.cos(2 * Math.PI * w);
      const a = Math.PI * this.cutoff * x;
      k[i] = (a === 0 ? 1 : Math.sin(a) / a) * window;
      sum += k[i]!;
    }
    for (let i = 0; i < n; i++) k[i]! /= sum;
    this.kernels.set(phase, k);
    return k;
  }

  private drain(limit: number): Float32Array {
    const end = this.base + this.pending.length;
    const out: number[] = [];
    let first = 0;
    while (this.produced < limit) {
      const scaled = this.produced * this.down;
      const at = Math.floor(scaled / this.up);
      if (at + this.half >= end) break;
      const k = this.kernel(scaled % this.up);
      first = at - this.half + 1 - this.base;
      let v = 0;
      for (let i = 0; i < k.length; i++) v += k[i]! * this.pending[first + i]!;
      out.push(v);
      this.produced++;
    }
    const next = Math.floor((this.produced * this.down) / this.up) - this.half + 1 - this.base;
    const drop = Math.max(0, Math.min(next, this.pending.length));
    this.pending = this.pending.slice(drop);
    this.base += drop;
    return Float32Array.from(out);
  }

  push(input: Float32Array): Float32Array {
    const joined = new Float32Array(this.pending.length + input.length);
    joined.set(this.pending);
    joined.set(input, this.pending.length);
    this.pending = joined;
    this.received += input.length;
    return this.drain(Number.POSITIVE_INFINITY);
  }

  flush(): Float32Array {
    const joined = new Float32Array(this.pending.length + this.half + 1);
    joined.set(this.pending);
    this.pending = joined;
    return this.drain(Math.round((this.received * this.up) / this.down));
  }
}

/** Mixes any layout down to mono or stereo. Surround uses the usual 5.1 weights, scaled so it cannot clip. */
export function mixChannels(planes: Float32Array[], target: number): Float32Array[] {
  if (planes.length === target) return planes;
  const n = planes[0]!.length;
  if (planes.length === 1) return Array.from({ length: target }, () => planes[0]!);
  const weights = (right: boolean): number[] => {
    const side = right ? 1 : 0;
    if (planes.length === 6) return planes.map((_, c) => (c === side ? 1 : c === 2 || c === side + 4 ? Math.SQRT1_2 : 0));
    return planes.map((_, c) => (c % 2 === side ? 1 : 0));
  };
  const mix = (w: number[]): Float32Array => {
    const total = w.reduce((a, b) => a + b, 0) || 1;
    const out = new Float32Array(n);
    planes.forEach((p, c) => {
      const g = w[c]! / total;
      if (g !== 0) for (let i = 0; i < n; i++) out[i]! += p[i]! * g;
    });
    return out;
  };
  const left = weights(false);
  const right = weights(true);
  return target === 1 ? [mix(left.map((v, i) => v + right[i]!))] : [mix(left), mix(right)];
}
