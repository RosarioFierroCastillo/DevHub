import { fail, ok, type ToolResult } from '@/core/contracts';
import { ES, type Tr } from '@/core/schema/schemaTool';

/** Bits per unit. Lowercase b = bit, uppercase B = byte; SI uses 1000 and IEC uses 1024. */
export const UNITS: Record<string, number> = {
  bit: 1, kb: 1e3, Mb: 1e6, Gb: 1e9, Tb: 1e12,
  B: 8, kB: 8e3, MB: 8e6, GB: 8e9, TB: 8e12, PB: 8e15,
  KiB: 8 * 1024, MiB: 8 * 1024 ** 2, GiB: 8 * 1024 ** 3, TiB: 8 * 1024 ** 4, PiB: 8 * 1024 ** 5,
};
export type TransferGoal = 'time' | 'rate' | 'size';

export interface TransferInput {
  goal: TransferGoal;
  size: number;
  sizeUnit: string;
  rate: number;
  rateUnit: string;
  seconds: number;
  /** Useful share of the nominal rate, 1–100 */
  efficiency: number;
}

export function formatDuration(totalSeconds: number, tr: Tr = ES): string {
  if (totalSeconds < 1) return `${Number((totalSeconds * 1000).toPrecision(3))} ms`;
  let s = Math.round(totalSeconds);
  const d = Math.floor(s / 86400);
  s %= 86400;
  const parts = [[d, 'd'], [Math.floor(s / 3600), 'h'], [Math.floor((s % 3600) / 60), 'min'], [s % 60, 's']] as const;
  return d > 3_650_000 ? tr('más de 10,000 años', 'more than 10,000 years') : parts.filter(([n]) => n > 0).map(([n, u]) => `${n} ${u}`).join(' ');
}

export interface TransferOutput {
  sizeBits: number;
  nominalRate: number;
  effectiveRate: number;
  seconds: number;
}

export function calculateTransfer(i: TransferInput, tr: Tr = ES): ToolResult<TransferOutput> {
  const positive = (n: number) => Number.isFinite(n) && n > 0;
  const missing = (es: string, en: string) => fail<TransferOutput>('INPUT', tr(`${es} debe ser mayor que 0.`, `${en} must be greater than 0.`));
  if (!(i.efficiency > 0 && i.efficiency <= 100)) return fail('EFFICIENCY', tr('La eficiencia va de más de 0 a 100%.', 'Efficiency ranges from above 0 to 100%.'));
  if (!UNITS[i.sizeUnit] || !UNITS[i.rateUnit]) return fail('UNIT', tr('Unidad no válida.', 'Invalid unit.'));
  const e = i.efficiency / 100;
  if (i.goal !== 'size' && !positive(i.size)) return missing('El tamaño', 'Size');
  if (i.goal !== 'rate' && !positive(i.rate)) return missing('La velocidad', 'Rate');
  if (i.goal !== 'time' && !positive(i.seconds)) return missing('El tiempo', 'Time');
  let sizeBits = i.size * UNITS[i.sizeUnit]!;
  let nominalRate = i.rate * UNITS[i.rateUnit]!;
  let seconds = i.seconds;
  if (i.goal === 'time') seconds = sizeBits / (nominalRate * e);
  if (i.goal === 'rate') nominalRate = sizeBits / seconds / e;
  if (i.goal === 'size') sizeBits = nominalRate * e * seconds;
  return ok({ sizeBits, nominalRate, effectiveRate: nominalRate * e, seconds }, [
    tr('1 byte = 8 bits. MB usa 1000 y MiB usa 1024. Supone velocidad constante; la latencia y otros usos de la red pueden alargar el tiempo.', '1 byte = 8 bits. MB uses 1000 and MiB uses 1024. Assumes constant speed; latency and other traffic may increase the time.'),
  ]);
}
