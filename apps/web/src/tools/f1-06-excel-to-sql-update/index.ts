import type { RegisteredTool } from '@/core/contracts';
import { f106Manifest } from './manifest';
import { f106Messages } from './i18n';

export const f106Tool: RegisteredTool = {
  manifest: f106Manifest,
  loadComponent: () => import('./F106View.vue'),
  messages: f106Messages,
};
