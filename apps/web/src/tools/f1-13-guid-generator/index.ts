import type { RegisteredTool } from '@/core/contracts';
import { f113Manifest } from './manifest';
import { f113Messages } from './i18n';

export const f113Tool: RegisteredTool = {
  manifest: f113Manifest,
  loadComponent: () => import('./F113View.vue'),
  messages: f113Messages,
};

export * from './manifest';
export * from './schema';
export * from './engine';
