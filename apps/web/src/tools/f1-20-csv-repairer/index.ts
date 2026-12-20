import type { RegisteredTool } from '@/core/contracts';
import { f120Manifest } from './manifest';
import { f120Messages } from './i18n';

export const f120Tool: RegisteredTool = {
  manifest: f120Manifest,
  loadComponent: () => import('./F120View.vue'),
  messages: f120Messages,
};
