import type { RegisteredTool } from '@/core/contracts';
import { f114Manifest } from './manifest';
import { f114Messages } from './i18n';

export const f114Tool: RegisteredTool = {
  manifest: f114Manifest,
  loadComponent: () => import('./F114View.vue'),
  messages: f114Messages,
};

export * from './manifest';
export * from './schema';
export * from './engine';
