import type { RegisteredTool } from '@/core/contracts';
import { f103Manifest } from './manifest';
import { f103Messages } from './i18n';

export const f103Tool: RegisteredTool = {
  manifest: f103Manifest,
  loadComponent: () => import('./F103View.vue'),
  messages: f103Messages,
};

export * from './manifest';
export * from './engine';
