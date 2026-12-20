import type { RegisteredTool } from '@/core/contracts';
import { f116Manifest } from './manifest';
import { f116Messages } from './i18n';

export const f116Tool: RegisteredTool = {
  manifest: f116Manifest,
  loadComponent: () => import('./F116View.vue'),
  messages: f116Messages,
};
