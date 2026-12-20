import type { GuidOptions } from './schema';

export interface GuidPresetSample {
  id: string;
  labelKey: string;
  options: GuidOptions;
}

export const GUID_PRESET_SAMPLES: readonly GuidPresetSample[] = [
  {
    id: 'sql-in-batch',
    labelKey: 'f113.sample.sqlBatch',
    options: {
      count: 8,
      casing: 'upper',
      format: 'sql-single-quotes',
      separator: 'comma',
    },
  },
  {
    id: 'dotnet-braces',
    labelKey: 'f113.sample.dotnetBraces',
    options: {
      count: 5,
      casing: 'upper',
      format: 'braces',
      separator: 'newline',
    },
  },
  {
    id: 'urn-rfc4122',
    labelKey: 'f113.sample.urnList',
    options: {
      count: 5,
      casing: 'lower',
      format: 'urn',
      separator: 'newline',
    },
  },
];
