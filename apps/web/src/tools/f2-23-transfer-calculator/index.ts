import { defineSchemaTool, mapResult } from '@/core/schema/schemaTool';
import type { TransferGoal } from './engine';

const opt = (list: string[], suffix = '') => list.map((u) => [u, [u + suffix, u + suffix]] as const);

export const f223Tool = defineSchemaTool({
  id: 'F2-23', slug: 'calculadora-transferencia', category: 'time-calc', phase: 2,
  title: ['Calculadora de transferencia', 'Transfer calculator'],
  description: ['Calcula tiempo, velocidad o tamaño de una transferencia, distinguiendo bits de bytes.', 'Calculates transfer time, rate or size, telling bits from bytes.'],
  keywords: ['ancho de banda', 'bandwidth', 'velocidad', 'descarga', 'mbps', 'transferencia'],
  icon: 'ArrowDownUp', fileName: 'transferencia.txt',
  fields: [
    { key: 'goal', kind: 'select', label: ['Quiero calcular', 'Calculate'], options: [['time', ['Tiempo', 'Time']], ['rate', ['Velocidad necesaria', 'Required rate']], ['size', ['Tamaño transferido', 'Transferred size']]] },
    { key: 'size', kind: 'number', label: ['Tamaño', 'Size'], default: '10', showIf: (v) => v.str('goal') !== 'size' },
    { key: 'sizeUnit', kind: 'select', label: ['Unidad de tamaño', 'Size unit'], default: 'GB', options: opt(['kB', 'MB', 'GB', 'TB', 'PB', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB', 'Mb', 'Gb']) },
    { key: 'rate', kind: 'number', label: ['Velocidad', 'Rate'], default: '100', showIf: (v) => v.str('goal') !== 'rate' },
    { key: 'rateUnit', kind: 'select', label: ['Unidad de velocidad', 'Rate unit'], default: 'Mb', options: opt(['kb', 'Mb', 'Gb', 'kB', 'MB', 'GB', 'MiB', 'GiB'], '/s'), help: ['Mb/s son megabits; MB/s, megabytes.', 'Mb/s is megabits; MB/s is megabytes.'] },
    { key: 'hours', kind: 'number', label: ['Tiempo (horas)', 'Time (hours)'], default: '1', showIf: (v) => v.str('goal') !== 'time' },
    { key: 'efficiency', kind: 'number', label: ['Eficiencia (%)', 'Efficiency (%)'], default: '90' },
  ],
  sample: () => ({ goal: 'time', size: '250', sizeUnit: 'GB', rate: '300', rateUnit: 'Mb', efficiency: '85' }),
  run: async (v, { tr, locale }) => {
    const { calculateTransfer, formatDuration, UNITS } = await import('./engine');
    const f = (bits: number, unit: string) => `${(bits / UNITS[unit]!).toLocaleString(locale, { maximumFractionDigits: 3 })} ${unit}`;
    const su = v.str('sizeUnit');
    const ru = v.str('rateUnit');
    return mapResult(calculateTransfer({ goal: v.str('goal') as TransferGoal, size: v.num('size'), sizeUnit: su, rate: v.num('rate'), rateUnit: ru, seconds: v.num('hours') * 3600, efficiency: v.num('efficiency') }, tr), (r) => ({
      stats: [
        [tr('Tiempo', 'Time'), formatDuration(r.seconds, tr)] as const,
        [tr('Tamaño', 'Size'), `${f(r.sizeBits, su)} (${f(r.sizeBits, 'GiB')})`] as const,
        [tr('Velocidad contratada', 'Nominal rate'), `${f(r.nominalRate, ru)}/s`] as const,
        [tr('Velocidad efectiva', 'Effective rate'), `${f(r.effectiveRate, ru)}/s (${f(r.effectiveRate, 'MB')}/s)`] as const,
      ],
    }));
  },
});
