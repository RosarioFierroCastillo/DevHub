import type { SqlInOptions } from './schema';

export interface SqlInSample {
  id: string;
  labelKey: string;
  input: string;
  options: Partial<SqlInOptions>;
}

export const F101_SAMPLES: SqlInSample[] = [
  {
    id: 'customer-codes',
    labelKey: 'f101.sample.codes',
    input: [
      'ORD-2026-0041',
      'ORD-2026-0042',
      "O'Reilly-Lab-09",
      'ORD-2026-0041',
      'ORD-2026-0088',
      'NULL',
    ].join('\n'),
    options: {
      delimiter: 'auto',
      valueMode: 'text',
      operator: 'IN',
      deduplicate: true,
      sortOrder: 'preserve',
      nullHandling: 'emit_is_null',
      columnName: 'order_reference',
      dialect: 'postgresql',
      itemsPerLine: 4,
    },
  },
  {
    id: 'numeric-ids',
    labelKey: 'f101.sample.numeric',
    input: '10450, 10412, 10450, 10899, 10200, 10577',
    options: {
      delimiter: 'comma',
      valueMode: 'numeric',
      operator: 'IN',
      deduplicate: true,
      sortOrder: 'asc',
      nullHandling: 'detect_warn',
      columnName: 'dbo.Shipments.ShipmentId',
      dialect: 'sqlserver',
      itemsPerLine: 0,
    },
  },
];
