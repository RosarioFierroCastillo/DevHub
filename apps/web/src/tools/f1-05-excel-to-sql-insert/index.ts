import type { RegisteredTool } from '@/core/contracts';
import { f105Manifest } from './manifest';
import { f105Messages } from './i18n';

export const f105Tool: RegisteredTool = {
  manifest: f105Manifest,
  loadComponent: () => import('./F105View.vue'),
  messages: f105Messages,
};

export * from './manifest';
export * from './schema';
export * from './engine';
