import type { RegisteredTool } from '@/core/contracts';

export const f235Tool: RegisteredTool = {
  manifest: {
    id: 'F2-35',
    slug: 'firmar-pdf',
    category: 'pdf',
    phase: 2,
    execution: 'local',
    version: '1.0.0',
    titleKey: 'f235.title',
    descriptionKey: 'f235.description',
    keywords: ['pdf', 'firmar', 'firma', 'rubrica', 'antefirma', 'contrato', 'dibujar', 'fecha', 'sign', 'signature', 'initials'],
    iconName: 'FilePen',
  },
  loadComponent: () => import('./F235View.vue'),
  messages: {
    'es-MX': {
      'f235.title': 'Firmar PDF',
      'f235.description': 'Dibuja tu firma, usa una foto de ella o escribe tu nombre, y colócala donde quieras. Ni el PDF ni tu firma salen de tu equipo.',
    },
    en: {
      'f235.title': 'Sign PDF',
      'f235.description': 'Draw your signature, use a photo of it or type your name, and place it wherever you want. Neither the PDF nor your signature leaves your device.',
    },
  },
};
