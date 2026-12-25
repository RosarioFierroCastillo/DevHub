import type { RegisteredTool } from '@/core/contracts';

export const f234Tool: RegisteredTool = {
  manifest: {
    id: 'F2-34',
    slug: 'organizar-pdf',
    category: 'pdf',
    phase: 2,
    execution: 'local',
    version: '1.0.0',
    titleKey: 'f234.title',
    descriptionKey: 'f234.description',
    keywords: ['pdf', 'organizar', 'paginas', 'ordenar', 'girar', 'rotar', 'borrar', 'eliminar', 'duplicar', 'mover', 'hoja en blanco', 'miniaturas', 'organize', 'pages', 'reorder', 'rotate', 'delete'],
    iconName: 'Files',
  },
  loadComponent: () => import('./F234View.vue'),
  messages: {
    'es-MX': {
      'f234.title': 'Organizar páginas de PDF',
      'f234.description': 'Ve todas las páginas en pequeño y arrástralas para cambiar su orden. También puedes girarlas, borrarlas, duplicarlas o juntar varios PDF.',
    },
    en: {
      'f234.title': 'Organize PDF pages',
      'f234.description': 'See every page as a thumbnail and drag them to change their order. You can also turn, delete or duplicate them, or bring several PDFs together.',
    },
  },
};
