import { fail, ok, type ToolResult } from '@/core/contracts';

export type DurationUnit = 'ms' | 's' | 'min' | 'h';

export interface ThroughputInput {
  itemCount: number;
  durationPerItem: number;
  unit: DurationUnit;
  workers: number;
}

export interface ThroughputOutput {
  itemCount: number;
  durationPerItem: number;
  unit: DurationUnit;
  workers: number;
  /** Number of discrete parallel waves: ceil(N / W) */
  waves: number;
  /** Ideal total time in chosen unit: ceil(N / W) * durationPerItem */
  totalDurationInUnit: number;
  totalMilliseconds: number;
  totalSeconds: number;
  totalMinutes: number;
  totalHours: number;
  humanBreakdown: {
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
    milliseconds: number;
  };
  itemsPerSecond: number;
  itemsPerMinute: number;
  itemsPerHour: number;
  workerUtilizationPercent: number;
}

const UNIT_TO_MS: Record<DurationUnit, number> = {
  ms: 1,
  s: 1_000,
  min: 60_000,
  h: 3_600_000,
};

export function calculateThroughput(input: ThroughputInput): ToolResult<ThroughputOutput> {
  const { itemCount, durationPerItem, unit, workers } = input;

  if (!Number.isFinite(workers) || !Number.isInteger(workers) || workers < 1) {
    return fail(
      'INVALID_WORKERS',
      'La cantidad de trabajadores (W) debe ser un número entero positivo mayor o igual a 1.'
    );
  }

  if (workers > 1_000_000) {
    return fail('WORKERS_LIMIT', 'La cantidad de trabajadores (W) excede el límite razonable (1,000,000).');
  }

  if (!Number.isFinite(itemCount) || !Number.isInteger(itemCount) || itemCount < 1) {
    return fail(
      'INVALID_ITEM_COUNT',
      'La cantidad de elementos (N) debe ser un número entero positivo mayor o igual a 1.'
    );
  }

  if (itemCount > 1_000_000_000_000) {
    return fail('ITEM_COUNT_LIMIT', 'La cantidad de elementos (N) excede el límite soportado (10^12).');
  }

  if (!Number.isFinite(durationPerItem) || durationPerItem <= 0) {
    return fail(
      'INVALID_DURATION',
      'La duración por elemento debe ser un número positivo mayor que 0.'
    );
  }

  if (!(unit in UNIT_TO_MS)) {
    return fail('INVALID_UNIT', 'Unidad de tiempo no válida.');
  }

  const warnings: string[] = [];
  if (workers > itemCount) {
    warnings.push(
      `Hay ${workers - itemCount} trabajador(es) ociosos porque W (${workers}) supera la cantidad de elementos N (${itemCount}).`
    );
  }

  // Exact discrete indivisible item formula per ESPECIFICACION_PROYECTO.md section 6.1:
  // ideal_time = ceil(N / W) * duration
  const waves = Math.ceil(itemCount / workers);
  const totalDurationInUnit = waves * durationPerItem;
  const totalMilliseconds = totalDurationInUnit * UNIT_TO_MS[unit];
  const totalSeconds = totalMilliseconds / 1_000;
  const totalMinutes = totalMilliseconds / 60_000;
  const totalHours = totalMilliseconds / 3_600_000;

  let remMs = Math.round(totalMilliseconds);
  const days = Math.floor(remMs / 86_400_000);
  remMs %= 86_400_000;
  const hours = Math.floor(remMs / 3_600_000);
  remMs %= 3_600_000;
  const minutes = Math.floor(remMs / 60_000);
  remMs %= 60_000;
  const seconds = Math.floor(remMs / 1_000);
  const milliseconds = remMs % 1_000;

  const itemsPerSecond = totalSeconds > 0 ? itemCount / totalSeconds : 0;
  const itemsPerMinute = itemsPerSecond * 60;
  const itemsPerHour = itemsPerSecond * 3600;
  const totalSlots = waves * workers;
  const workerUtilizationPercent = totalSlots > 0 ? (itemCount / totalSlots) * 100 : 100;

  warnings.push(
    'Estimación ideal basada en elementos indivisibles de duración uniforme, sin sobrecarga de red, bloqueos ni contención de E/S.'
  );

  return ok(
    {
      itemCount,
      durationPerItem,
      unit,
      workers,
      waves,
      totalDurationInUnit,
      totalMilliseconds,
      totalSeconds,
      totalMinutes,
      totalHours,
      humanBreakdown: { days, hours, minutes, seconds, milliseconds },
      itemsPerSecond,
      itemsPerMinute,
      itemsPerHour,
      workerUtilizationPercent,
    },
    warnings
  );
}
