import type { RegisteredTool } from '@/core/contracts';
import { f101Manifest } from './manifest';
import { f101Messages } from './i18n';

export const f101Tool: RegisteredTool = {
  manifest: f101Manifest,
  loadComponent: () => import('./F101View.vue'),
  messages: f101Messages,
};

export * from './manifest';
export * from './engine';
