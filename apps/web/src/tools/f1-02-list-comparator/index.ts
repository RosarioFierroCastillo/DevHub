import type { RegisteredTool } from '@/core/contracts';
import { f102Manifest } from './manifest';
import { f102Messages } from './i18n';

export const f102Tool: RegisteredTool = {
  manifest: f102Manifest,
  loadComponent: () => import('./F102View.vue'),
  messages: f102Messages,
};

export * from './manifest';
export * from './engine';
