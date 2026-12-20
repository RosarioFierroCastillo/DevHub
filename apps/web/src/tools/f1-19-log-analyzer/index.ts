import type { RegisteredTool } from '@/core/contracts';
import { f119Manifest } from './manifest';
import { f119Messages } from './i18n';

export const f119Tool: RegisteredTool = {
  manifest: f119Manifest,
  loadComponent: () => import('./F119View.vue'),
  messages: f119Messages,
};
