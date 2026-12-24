import { fail, ok, type ToolResult } from '@/core/contracts';
import { ES, type Tr } from '@/core/schema/schemaTool';

export interface StorageInput {
  initial: number;
  model: 'linear' | 'compound';
  /** Linear: units added per month. Compound: percent per month. */
  growth: number;
  months: number;
  /** 2 means data shrinks to half */
  compression: number;
  fullBackups: number;
  incrementals: number;
  /** Percent of data changed in each incremental */
  changeRate: number;
}
export interface StorageRow {
  month: number;
  data: number;
  backups: number;
  total: number;
}

export function projectStorage(i: StorageInput, tr: Tr = ES): ToolResult<StorageRow[]> {
  const bad = (es: string, en: string) => fail<StorageRow[]>('INPUT', tr(es, en));
  if (!(i.initial > 0 && i.initial <= 1e12)) return bad('El volumen inicial debe ser mayor que 0.', 'Initial volume must be greater than 0.');
  if (!(i.growth >= 0 && i.growth <= (i.model === 'compound' ? 1000 : 1e12))) return bad('El crecimiento no es válido.', 'Growth is not valid.');
  if (!Number.isInteger(i.months) || i.months < 1 || i.months > 240) return bad('Proyecta entre 1 y 240 meses.', 'Project between 1 and 240 months.');
  if (!(i.compression >= 1 && i.compression <= 100)) return bad('La compresión va de 1 (sin compresión) a 100.', 'Compression ranges from 1 (none) to 100.');
  if (![i.fullBackups, i.incrementals].every((n) => Number.isInteger(n) && n >= 0 && n <= 10_000)) return bad('Los respaldos deben ser enteros de 0 a 10,000.', 'Backups must be integers from 0 to 10,000.');
  if (!(i.changeRate >= 0 && i.changeRate <= 100)) return bad('El cambio por incremental va de 0 a 100%.', 'Change per incremental ranges from 0 to 100%.');
  const rows = Array.from({ length: i.months + 1 }, (_, month): StorageRow => {
    const data = i.model === 'linear' ? i.initial + i.growth * month : i.initial * (1 + i.growth / 100) ** month;
    const backups = ((i.fullBackups + (i.incrementals * i.changeRate) / 100) * data) / i.compression;
    return { month, data, backups, total: data + backups };
  });
  if (!Number.isFinite(rows[rows.length - 1]!.total)) return bad('El resultado es demasiado grande.', 'The result is too large.');
  return ok(rows, [
    tr('Supone que todos los respaldos guardados tienen el tamaño de los datos de ese mes: es una estimación conservadora. Agrega un margen libre.', 'Assumes every stored backup has the size of that month’s data: a conservative estimate. Add free headroom.'),
  ]);
}
