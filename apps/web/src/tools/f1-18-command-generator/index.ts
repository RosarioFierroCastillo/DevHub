import type { RegisteredTool } from '@/core/contracts';
import { f118Manifest } from './manifest';
import { f118Messages } from './i18n';

export const f118Tool: RegisteredTool = {
  manifest: f118Manifest,
  loadComponent: () => import('./F118View.vue'),
  messages: f118Messages,
};
