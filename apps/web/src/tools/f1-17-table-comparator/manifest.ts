import type { ToolManifest } from '@/core/contracts';

export const f117Manifest: ToolManifest = {
  id: 'F1-17',
  slug: 'comparador-tablas',
  category: 'lists-tables',
  phase: 1,
  execution: 'local',
  version: '1.0.0',
  titleKey: 'f117.title',
  descriptionKey: 'f117.description',
  keywords: [
    'comparar',
    'tablas',
    'csv',
    'tsv',
    'xlsx',
    'json',
    'diff',
    'claves',
    'registros',
    'conciliacion',
  ],
  iconName: 'TableProperties',
};
