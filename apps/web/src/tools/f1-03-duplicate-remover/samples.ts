import type { DuplicateRemoverOptions } from './schema';

export interface DuplicateRemoverSample {
  id: string;
  input: string;
  options: Partial<DuplicateRemoverOptions>;
}

export const F103_SAMPLES: DuplicateRemoverSample[] = [
  {
    id: 'lines-with-spaces',
    input: [
      '  app-worker-01.internal',
      'app-worker-02.internal',
      'app-worker-01.internal  ',
      '  db-replica-east.internal',
      'app-worker-03.internal',
      'DB-REPLICA-EAST.INTERNAL',
    ].join('\n'),
    options: {
      mode: 'lines',
      keep: 'first',
      caseSensitive: false,
      trimForComparison: true,
      modifyOutputWhitespace: false,
      ignoreEmptyLines: false,
      sortOrder: 'none',
    },
  },
  {
    id: 'tabular-columns',
    input: [
      'ticket_code\tregion\tstatus',
      'TCK-901\tLATAM-NORTH\topen',
      'TCK-902\tEUROPE-WEST\topen',
      'TCK-901\tLATAM-NORTH\tresolved',
      'TCK-903\tAPAC-SOUTH\tqueued',
      'TCK-902\tEUROPE-WEST\tclosed',
    ].join('\n'),
    options: {
      mode: 'tabular',
      columnDelimiter: 'tab',
      hasHeader: true,
      keyColumns: [1],
      keep: 'last',
      caseSensitive: true,
      trimForComparison: true,
      modifyOutputWhitespace: false,
      ignoreEmptyLines: true,
      sortOrder: 'none',
    },
  },
];
