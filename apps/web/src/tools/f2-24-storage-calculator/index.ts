import { defineSchemaTool, mapResult } from '@/core/schema/schemaTool';

export const f224Tool = defineSchemaTool({
  id: 'F2-24', slug: 'calculadora-almacenamiento', category: 'time-calc', phase: 2,
  title: ['Calculadora de almacenamiento y respaldos', 'Storage and backup calculator'],
  description: ['Proyecta el espacio necesario según crecimiento, compresión y copias conservadas.', 'Projects required space from growth, compression and retained copies.'],
  keywords: ['almacenamiento', 'respaldo', 'backup', 'retencion', 'crecimiento', 'disco'],
  icon: 'HardDrive', fileName: 'proyeccion-almacenamiento.tsv',
  fields: [
    { key: 'initial', kind: 'number', label: ['Volumen actual', 'Current volume'], default: '500' },
    { key: 'unit', kind: 'select', label: ['Unidad', 'Unit'], default: 'GB', options: ['GB', 'TB', 'GiB', 'TiB'].map((u) => [u, [u, u]] as const) },
    { key: 'model', kind: 'select', label: ['Crecimiento', 'Growth'], options: [['compound', ['Porcentaje mensual (compuesto)', 'Monthly percent (compound)']], ['linear', ['Cantidad fija al mes (lineal)', 'Fixed amount per month (linear)']]] },
    { key: 'growth', kind: 'number', label: ['Crecimiento por mes', 'Growth per month'], default: '3', help: ['En % o en la unidad elegida, según el modelo.', 'In % or in the chosen unit, depending on the model.'] },
    { key: 'months', kind: 'number', label: ['Meses', 'Months'], default: '12' },
    { key: 'compression', kind: 'number', label: ['Compresión de respaldos (x a 1)', 'Backup compression (x to 1)'], default: '2' },
    { key: 'full', kind: 'number', label: ['Respaldos completos guardados', 'Full backups kept'], default: '4' },
    { key: 'incr', kind: 'number', label: ['Incrementales guardados', 'Incrementals kept'], default: '30' },
    { key: 'change', kind: 'number', label: ['Cambio por incremental (%)', 'Change per incremental (%)'], default: '2' },
  ],
  sample: () => ({ initial: '2', unit: 'TB', growth: '4', months: '24' }),
  run: async (v, { tr, locale }) => {
    const { projectStorage } = await import('./engine');
    const unit = v.str('unit');
    const f = (n: number) => `${n.toLocaleString(locale, { maximumFractionDigits: 2 })} ${unit}`;
    return mapResult(projectStorage({ initial: v.num('initial'), model: v.str('model') as 'linear' | 'compound', growth: v.num('growth'), months: v.num('months'), compression: v.num('compression'), fullBackups: v.num('full'), incrementals: v.num('incr'), changeRate: v.num('change') }, tr), (rows) => {
      const last = rows[rows.length - 1]!;
      return {
        stats: [[tr('Datos al final', 'Data at the end'), f(last.data)] as const, [tr('Respaldos al final', 'Backups at the end'), f(last.backups)] as const, [tr('Total necesario', 'Total required'), f(last.total)] as const],
        tables: [{ headers: [tr('Mes', 'Month'), tr('Datos', 'Data'), tr('Respaldos', 'Backups'), 'Total'], rows: rows.map((r) => [String(r.month), f(r.data), f(r.backups), f(r.total)]) }],
      };
    });
  },
});
