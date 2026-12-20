import type { RegisteredTool } from '@/core/contracts';
import { f117Manifest } from './manifest';
import { f117Messages } from './i18n';

export const f117Tool: RegisteredTool = {
  manifest: f117Manifest,
  loadComponent: () => import('./F117View.vue'),
  messages: f117Messages,
};
