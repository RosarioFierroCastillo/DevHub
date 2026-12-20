import type { RegisteredTool } from '@/core/contracts';
import { f109Manifest } from './manifest';
import { f109Messages } from './i18n';

export const f109Tool: RegisteredTool = {
  manifest: f109Manifest,
  loadComponent: () => import('./F109View.vue'),
  messages: f109Messages,
};
