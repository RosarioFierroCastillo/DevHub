import type { RegisteredTool } from '@/core/contracts';
import { f107Manifest } from './manifest';
import { f107Messages } from './i18n';

export const f107Tool: RegisteredTool = {
  manifest: f107Manifest,
  loadComponent: () => import('./F107View.vue'),
  messages: f107Messages,
};

export * from './manifest';
export * from './engine';
export * from './samples';
export * from './i18n';
