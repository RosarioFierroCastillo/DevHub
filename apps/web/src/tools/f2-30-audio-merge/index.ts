import type { RegisteredTool } from '@/core/contracts';

export const f230Tool: RegisteredTool = {
  manifest: {
    id: 'F2-30',
    slug: 'unir-audios',
    category: 'audio',
    phase: 2,
    execution: 'local',
    version: '1.0.0',
    titleKey: 'f230.title',
    descriptionKey: 'f230.description',
    keywords: ['audio', 'unir', 'juntar', 'pegar', 'combinar', 'canciones', 'musica', 'mp3', 'wav', 'flac', 'm4a', 'merge', 'join', 'songs'],
    iconName: 'ListMusic',
  },
  loadComponent: () => import('./F230View.vue'),
  messages: {
    'es-MX': {
      'f230.title': 'Unir audios',
      'f230.description': 'Junta varios audios en uno solo, en el orden que elijas y aunque tengan formatos distintos. Los archivos no salen de tu equipo.',
    },
    en: {
      'f230.title': 'Join audio files',
      'f230.description': 'Put several audio files together into one, in the order you choose and even if their formats differ. The files never leave your device.',
    },
  },
};
