import { defineComponent, h, type Component } from 'vue';
import type {
  ExecutionMode,
  RegisteredTool,
  SupportedLocale,
  ToolCategory,
  ToolManifest,
  ToolResult,
} from '@/core/contracts';

/** Bilingual literal: [es-MX, en] */
export type L = readonly [es: string, en: string];

export function pick(text: L, locale: SupportedLocale): string {
  return locale === 'en' ? text[1] : text[0];
}

export interface InputFile {
  name: string;
  type: string;
  lastModified: number;
  bytes: Uint8Array;
}

export type FieldValue = string | boolean | InputFile[];

export interface FieldDef {
  key: string;
  label: L;
  kind: 'textarea' | 'text' | 'number' | 'select' | 'checkbox' | 'date' | 'datetime' | 'password' | 'files';
  default?: string | boolean;
  options?: ReadonlyArray<readonly [value: string, label: L]>;
  help?: L;
  placeholder?: string;
  rows?: number;
  accept?: string;
  multiple?: boolean;
  /** Takes files pasted anywhere on the page, such as a screenshot */
  paste?: boolean;
  /** Allows loading a UTF-8 text file into a textarea */
  upload?: string;
  showIf?: (values: ToolValues) => boolean;
}

export interface OutputTable {
  title?: string;
  headers: string[];
  rows: string[][];
}

export interface OutputFile {
  name: string;
  bytes: Uint8Array;
  mime: string;
  /** Opens a protected PDF in the viewer */
  password?: string;
}

export type TreeNode = { label: string; value?: string; type: string; children?: TreeNode[] };

export interface ToolOutput {
  text?: string;
  stats?: Array<readonly [label: string, value: string]>;
  tables?: OutputTable[];
  files?: OutputFile[];
  /** PDFs to show when `files` holds them packed together */
  pdfs?: OutputFile[];
  tree?: TreeNode;
  /** Rendered only inside a script-less sandboxed iframe */
  html?: string;
  /** Slugs of related tools; disabled ones are not shown */
  links?: string[];
}

export interface RunContext {
  locale: SupportedLocale;
  signal: AbortSignal;
  /** Picks the Spanish or English literal for the active locale */
  tr: Tr;
}

export type Tr = (es: string, en: string) => string;
export const ES: Tr = (es) => es;

export class ToolValues {
  constructor(private readonly raw: Readonly<Record<string, FieldValue>>) {}
  str(key: string): string {
    const v = this.raw[key];
    return typeof v === 'string' ? v : '';
  }
  /** Empty or malformed input yields NaN so engines can reject it explicitly */
  num(key: string): number {
    const text = String(this.raw[key] ?? '').trim();
    return text === '' ? Number.NaN : Number(text);
  }
  bool(key: string): boolean {
    return this.raw[key] === true;
  }
  files(key: string): InputFile[] {
    const v = this.raw[key];
    return Array.isArray(v) ? v : [];
  }
}

export interface SchemaToolDefinition {
  id: string;
  slug: string;
  category: ToolCategory;
  phase: 2 | 3;
  execution?: ExecutionMode;
  title: L;
  description: L;
  keywords: string[];
  icon: string;
  fields: FieldDef[];
  /** 'manual' shows a run/cancel button; 'live' recomputes on change */
  mode?: 'live' | 'manual';
  /** Fields that must be non-empty before a live tool runs */
  required?: string[];
  sensitive?: boolean;
  /** Needs canvas or similar; covered by E2E instead of the generic unit test */
  browserOnly?: boolean;
  fileName?: string;
  mimeType?: string;
  sample: () => Record<string, FieldValue> | Promise<Record<string, FieldValue>>;
  run: (values: ToolValues, ctx: RunContext) => ToolResult<ToolOutput> | Promise<ToolResult<ToolOutput>>;
}

export interface SchemaTool extends RegisteredTool {
  definition: SchemaToolDefinition;
}

export function defaultValues(def: SchemaToolDefinition): Record<string, FieldValue> {
  const out: Record<string, FieldValue> = {};
  for (const f of def.fields) {
    if (f.kind === 'files') out[f.key] = [];
    else if (f.kind === 'checkbox') out[f.key] = f.default === true;
    else out[f.key] = typeof f.default === 'string' ? f.default : (f.options?.[0]?.[0] ?? '');
  }
  return out;
}

export function createContext(locale: SupportedLocale, signal?: AbortSignal): RunContext {
  return {
    locale,
    signal: signal ?? new AbortController().signal,
    tr: (es, en) => (locale === 'en' ? en : es),
  };
}

export function defineSchemaTool(def: SchemaToolDefinition): SchemaTool {
  const prefix = def.id.toLowerCase().replace(/-/g, '');
  const manifest: ToolManifest = {
    id: def.id,
    slug: def.slug,
    category: def.category,
    phase: def.phase,
    execution: def.execution ?? 'local',
    version: '1.0.0',
    titleKey: `${prefix}.title`,
    descriptionKey: `${prefix}.description`,
    keywords: def.keywords,
    iconName: def.icon,
  };
  const dict = (locale: SupportedLocale) => ({
    [manifest.titleKey]: pick(def.title, locale),
    [manifest.descriptionKey]: pick(def.description, locale),
  });
  return {
    manifest,
    definition: def,
    messages: { 'es-MX': dict('es-MX'), en: dict('en') },
    loadComponent: async () => {
      const view = (await import('@/components/tool/SchemaToolView.vue')).default as Component;
      return {
        default: defineComponent({
          name: `SchemaTool${prefix}`,
          setup: () => () => h(view, { key: def.id, definition: def, manifest }),
        }),
      };
    },
  };
}

/** Maps a ToolResult payload while preserving failures and warnings */
export function mapResult<A, B>(res: ToolResult<A>, fn: (data: A) => B): ToolResult<B> {
  return res.ok ? { ok: true, data: fn(res.data), warnings: res.warnings } : res;
}

export function fileFrom(name: string, content: string | Uint8Array, type = 'text/plain'): InputFile {
  return {
    name,
    type,
    lastModified: Date.UTC(2026, 0, 15, 12),
    bytes: typeof content === 'string' ? new TextEncoder().encode(content) : content,
  };
}
