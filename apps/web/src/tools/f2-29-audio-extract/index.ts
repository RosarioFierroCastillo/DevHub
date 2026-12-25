import type { RegisteredTool } from '@/core/contracts';

export const f229Tool: RegisteredTool = {
  manifest: {
    id: 'F2-29',
    slug: 'extraer-audio',
    category: 'audio',
    phase: 2,
    execution: 'local',
    version: '1.0.0',
    titleKey: 'f229.title',
    descriptionKey: 'f229.description',
    keywords: ['audio', 'video', 'extraer', 'sacar', 'musica', 'mp3', 'm4a', 'wav', 'flac', 'mp4', 'recortar', 'fragmento', 'extract', 'convert', 'sound', 'trim'],
    iconName: 'AudioLines',
  },
  loadComponent: () => import('./F229View.vue'),
  messages: {
    'es-MX': {
      'f229.title': 'Extraer audio de un video',
      'f229.description': 'Saca el sonido de un video, completo o solo un fragmento, en MP3, M4A, WAV o FLAC. También convierte y recorta audios. El archivo no sale de tu equipo.',
    },
    en: {
      'f229.title': 'Extract audio from a video',
      'f229.description': 'Take the sound out of a video, all of it or just a clip, as MP3, M4A, WAV or FLAC. It also converts and trims audio files. The file never leaves your device.',
    },
  },
};
