import { fail } from '@/core/contracts';
import { defineSchemaTool, mapResult } from '@/core/schema/schemaTool';
import type { DurationUnit } from '@/tools/f1-12-throughput-calculator/engine';

export const f226Tool = defineSchemaTool({
  id: 'F2-26', slug: 'concurrencia-avanzada', category: 'time-calc', phase: 2,
  title: ['Concurrencia avanzada', 'Advanced concurrency'],
  description: ['Compara escenarios de trabajadores con horario, pausas, rendimiento y reprocesos.', 'Compares worker scenarios with schedule, breaks, performance and rework.'],
  keywords: ['concurrencia', 'capacidad', 'trabajadores', 'turnos', 'escenarios', 'planeacion'],
  icon: 'Users', required: ['start', 'workers'], fileName: 'escenarios.tsv',
  fields: [
    { key: 'items', kind: 'number', label: ['Elementos', 'Items'], default: '1000' },
    { key: 'duration', kind: 'number', label: ['Duración por elemento', 'Duration per item'], default: '5' },
    { key: 'unit', kind: 'select', label: ['Unidad', 'Unit'], default: 'min', options: [['s', ['Segundos', 'Seconds']], ['min', ['Minutos', 'Minutes']], ['h', ['Horas', 'Hours']]] },
    { key: 'workers', kind: 'text', label: ['Escenarios de trabajadores', 'Worker scenarios'], default: '2, 4, 8' },
    { key: 'start', kind: 'datetime', label: ['Inicio', 'Start'] },
    { key: 'opens', kind: 'text', label: ['Abre (HH:MM)', 'Opens (HH:MM)'], default: '09:00' },
    { key: 'closes', kind: 'text', label: ['Cierra (HH:MM)', 'Closes (HH:MM)'], default: '18:00' },
    { key: 'break', kind: 'number', label: ['Pausa diaria (minutos)', 'Daily break (minutes)'], default: '60' },
    { key: 'days', kind: 'select', label: ['Días de operación', 'Working days'], options: [['1,2,3,4,5', ['Lunes a viernes', 'Monday to Friday']], ['1,2,3,4,5,6', ['Lunes a sábado', 'Monday to Saturday']], ['0,1,2,3,4,5,6', ['Todos los días', 'Every day']]] },
    { key: 'performance', kind: 'number', label: ['Rendimiento (%)', 'Performance (%)'], default: '85' },
    { key: 'rework', kind: 'number', label: ['Reproceso (%)', 'Rework (%)'], default: '5' },
  ],
  sample: () => ({ start: '2026-02-02T09:00' }),
  run: async (v, { tr }) => {
    const { planCapacity } = await import('./engine');
    const { formatDuration } = await import('@/tools/f2-23-transfer-calculator/engine');
    const parts = v.str('workers').split(',').map((s) => s.trim()).filter(Boolean);
    if (!parts.every((p) => /^\d+$/.test(p))) return fail('SCENARIOS', tr('Escribe los trabajadores separados por comas, por ejemplo 2, 4, 8.', 'Enter workers separated by commas, for example 2, 4, 8.'));
    return mapResult(planCapacity({ items: v.num('items'), duration: v.num('duration'), unit: v.str('unit') as DurationUnit, scenarios: parts.map(Number), start: v.str('start'), opens: v.str('opens'), closes: v.str('closes'), breakMinutes: v.num('break'), workdays: new Set(v.str('days').split(',').map(Number)), performance: v.num('performance'), rework: v.num('rework') }, tr), (rows) => ({
      tables: [{ headers: [tr('Trabajadores', 'Workers'), tr('Tiempo ideal', 'Ideal time'), tr('Tiempo ajustado', 'Adjusted time'), tr('Termina', 'Finishes'), tr('Días de trabajo', 'Working days')], rows: rows.map((r) => [String(r.workers), formatDuration(r.idealMinutes * 60, tr), formatDuration(r.adjustedMinutes * 60, tr), r.finish, String(r.workingDays)]) }],
    }));
  },
});
