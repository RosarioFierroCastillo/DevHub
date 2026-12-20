import type { RegisteredTool } from '@/core/contracts';
import { f115Manifest } from './manifest';
import { f115Messages } from './i18n';

export const f115Tool: RegisteredTool = {
  manifest: f115Manifest,
  loadComponent: () => import('./F115View.vue'),
  messages: f115Messages,
};

export * from './manifest';
export * from './schema';
export * from './engine';
