import type { RegisteredTool } from '@/core/contracts';
import { f112Manifest } from './manifest';
import { f112Messages } from './i18n';

export const f112Tool: RegisteredTool = {
  manifest: f112Manifest,
  loadComponent: () => import('./F112View.vue'),
  messages: f112Messages,
};
