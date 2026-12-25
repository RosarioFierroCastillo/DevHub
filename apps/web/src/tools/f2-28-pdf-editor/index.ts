import type { RegisteredTool } from '@/core/contracts';

export const f228Tool: RegisteredTool = {
  manifest: {
    id: 'F2-28',
    slug: 'editar-pdf',
    category: 'pdf',
    phase: 2,
    execution: 'local',
    version: '1.0.0',
    titleKey: 'f228.title',
    descriptionKey: 'f228.description',
    keywords: ['pdf', 'editar', 'editor', 'llenar', 'formulario', 'escribir', 'texto', 'tapar', 'cubrir', 'campo', 'casilla', 'edit', 'fill', 'form', 'write', 'cover', 'checkbox'],
    iconName: 'FilePenLine',
  },
  loadComponent: () => import('./F228View.vue'),
  messages: {
    'es-MX': {
      'f228.title': 'Editar PDF',
      'f228.description': 'Llena formularios, escribe en cualquier parte, tapa contenido y crea campos nuevos. El archivo no sale de tu equipo.',
    },
    en: {
      'f228.title': 'Edit PDF',
      'f228.description': 'Fill in forms, write anywhere, cover content and create new fields. The file never leaves your device.',
    },
  },
};
