import type { ToolManifest } from '@/core/contracts';

export const f119Manifest: ToolManifest = {
  id: 'F1-19',
  slug: 'analizador-logs',
  category: 'ops-diagnostics',
  phase: 1,
  execution: 'local',
  version: '1.0.0',
  titleKey: 'f119.title',
  descriptionKey: 'f119.description',
  keywords: [
    'logs',
    'analizador',
    'errores',
    'syslog',
    'jsonl',
    'apache',
    'iis',
    'severidad',
    'filtrar',
  ],
  iconName: 'ScrollText',
};
