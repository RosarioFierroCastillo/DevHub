import type { ListComparatorInput, ListComparatorOptions } from './schema';

export interface ListComparatorSample {
  id: string;
  input: ListComparatorInput;
  options: Partial<ListComparatorOptions>;
}

export const F102_SAMPLE: ListComparatorSample = {
  id: 'inventory-reconciliation',
  input: {
    listA: [
      'SRV-NODE-01',
      'SRV-NODE-02',
      'SRV-NODE-02',
      'SRV-NODE-04',
      'SRV-NODE-07',
      'SRV-NODE-04',
    ].join('\n'),
    listB: [
      'SRV-NODE-02',
      'SRV-NODE-03',
      'SRV-NODE-05',
      'SRV-NODE-07',
      'SRV-NODE-05',
    ].join('\n'),
  },
  options: {
    trimWhitespace: true,
    caseSensitive: true,
    sortOrder: 'preserve',
    ignoreEmptyLines: true,
    delimiter: 'newline',
  },
};
