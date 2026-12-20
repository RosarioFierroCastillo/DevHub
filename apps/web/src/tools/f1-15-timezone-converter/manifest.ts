import type { ToolManifest } from '@/core/contracts';

export const f115Manifest: ToolManifest = {
  id: 'F1-15',
  slug: 'conversor-utc-zonas',
  category: 'time-calc',
  phase: 1,
  execution: 'local',
  version: '1.0.0',
  titleKey: 'f115.title',
  descriptionKey: 'f115.description',
  keywords: [
    'utc',
    'timezone',
    'zona horaria',
    'iana',
    'dst',
    'horario de verano',
    'iso8601',
    'epoch',
    'unix',
    'timestamptz',
    'datetimeoffset',
    'offset',
  ],
  iconName: 'Clock',
};
