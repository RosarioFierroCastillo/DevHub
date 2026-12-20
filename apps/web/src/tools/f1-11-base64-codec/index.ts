import type { RegisteredTool } from '@/core/contracts';
import { f111Manifest } from './manifest';
import { f111Messages } from './i18n';

export const f111Tool: RegisteredTool = {
  manifest: f111Manifest,
  loadComponent: () => import('./F111View.vue'),
  messages: f111Messages,
};

export * from './manifest';
export * from './engine';
export * from './samples';
export * from './i18n';
