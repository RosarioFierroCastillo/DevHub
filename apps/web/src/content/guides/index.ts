import type { ToolCategory, ToolManifest } from '@/core/contracts';
import type { L } from '@/core/schema/schemaTool';

/** What the tool is for, how to use it step by step, and the questions it raises */
export type Guide = readonly [about: L, steps: readonly L[], faq: ReadonlyArray<readonly [question: L, answer: L]>];
export type GuideSet = Record<string, Guide>;

/** One file per category, so that opening a tool does not load the texts of the others */
export const GUIDE_FILES: Record<ToolCategory, () => Promise<{ GUIDES: GuideSet }>> = {
  pdf: () => import('./pdf'),
  image: () => import('./image'),
  audio: () => import('./audio'),
  'sql-data': () => import('./sql-data'),
  'lists-tables': () => import('./lists-tables'),
  'text-code': () => import('./text-code'),
  'encoding-crypto': () => import('./encoding-crypto'),
  'time-calc': () => import('./time-calc'),
  'ops-diagnostics': () => import('./ops-diagnostics'),
};

export async function loadGuide(manifest: Pick<ToolManifest, 'id' | 'category'>): Promise<Guide | null> {
  return (await GUIDE_FILES[manifest.category]()).GUIDES[manifest.id] ?? null;
}
