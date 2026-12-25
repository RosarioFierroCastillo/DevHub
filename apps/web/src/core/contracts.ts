import type { Component } from 'vue';

export type ToolCategory =
  | 'pdf'
  | 'image'
  | 'audio'
  | 'sql-data'
  | 'lists-tables'
  | 'text-code'
  | 'encoding-crypto'
  | 'time-calc'
  | 'ops-diagnostics';

export type ExecutionMode = 'local' | 'server' | 'hybrid';

export type SqlDialect = 'postgresql' | 'sqlserver';

export type SupportedLocale = 'es-MX' | 'en';

export interface ToolManifest {
  /** Stable technical identifier independent of brand (e.g. 'F1-01') */
  id: string;
  /** URL-safe route slug under /herramientas/:slug */
  slug: string;
  category: ToolCategory;
  phase: 1 | 2 | 3;
  execution: ExecutionMode;
  version: string;
  titleKey: string;
  descriptionKey: string;
  /** Bilingual search keywords and synonyms */
  keywords: string[];
  iconName: string;
}

export type ToolResult<T> =
  | {
      ok: true;
      data: T;
      warnings: string[];
    }
  | {
      ok: false;
      code: string;
      message: string;
      details?: unknown;
    };

export interface RegisteredTool {
  manifest: ToolManifest;
  loadComponent: () => Promise<{ default: Component }>;
  messages: Record<SupportedLocale, Record<string, string>>;
}

export function ok<T>(data: T, warnings: string[] = []): ToolResult<T> {
  return { ok: true, data, warnings };
}

export function fail<T = never>(
  code: string,
  message: string,
  details?: unknown
): ToolResult<T> {
  return { ok: false, code, message, details };
}
