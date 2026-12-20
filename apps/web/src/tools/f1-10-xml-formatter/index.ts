import type { RegisteredTool } from '@/core/contracts';
import { f110Manifest } from './manifest';
import { f110Messages } from './i18n';

export const f110Tool: RegisteredTool = {
  manifest: f110Manifest,
  loadComponent: () => import('./F110View.vue'),
  messages: f110Messages,
};
