export interface JsonSampleItem {
  id: string;
  labelKey: string;
  payload: string;
}

export const F107_SAMPLES: JsonSampleItem[] = [
  {
    id: 'telemetry-64bit',
    labelKey: 'f107.sample.telemetry64bit',
    payload:
      '{"batchId":9223372036854775807,"region":"north-sandbox-01","active":true,"nodes":[{"nodeId":18446744073709551615,"hostname":"worker-synthetic-a","latencyMs":14.25,"tags":["batch","local-test"]},{"nodeId":9007199254740993,"hostname":"worker-synthetic-b","latencyMs":9.8,"tags":["standby"]}],"checksum":null}',
  },
  {
    id: 'duplicate-keys-demo',
    labelKey: 'f107.sample.duplicateKeys',
    payload:
      '{\n  "environment": "staging-lab",\n  "timeoutSeconds": 30,\n  "featureFlag": false,\n  "timeoutSeconds": 60,\n  "notes": "Synthetic payload with duplicate timeoutSeconds key"\n}',
  },
];

export const DEFAULT_F107_SAMPLE = F107_SAMPLES[0]?.payload ?? '{}';
