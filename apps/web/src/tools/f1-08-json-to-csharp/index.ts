import type { RegisteredTool } from '@/core/contracts';
import { f108Manifest } from './manifest';
import { f108Messages } from './i18n';

export const f108Tool: RegisteredTool = {
  manifest: f108Manifest,
  loadComponent: () => import('./F108View.vue'),
  messages: f108Messages,
};

export * from './manifest';
export * from './schema';
export * from './engine';
