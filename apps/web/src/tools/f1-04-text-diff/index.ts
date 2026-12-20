import type { RegisteredTool } from '@/core/contracts';
import { f104Manifest } from './manifest';
import { f104Messages } from './i18n';

export const f104Tool: RegisteredTool = {
  manifest: f104Manifest,
  loadComponent: () => import('./F104View.vue'),
  messages: f104Messages,
};
