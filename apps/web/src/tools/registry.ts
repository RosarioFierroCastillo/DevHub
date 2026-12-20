import { ref } from 'vue';
import type { RegisteredTool, SupportedLocale, ToolCategory } from '@/core/contracts';
import { registerToolMessages, translate } from '@/i18n/useI18n';

const registeredTools = ref<RegisteredTool[]>([]);

export function registerTool(tool: RegisteredTool): void {
  if (registeredTools.value.some((existing) => existing.manifest.id === tool.manifest.id)) {
    return;
  }
  registerToolMessages(tool.messages);
  registeredTools.value.push(tool);
  registeredTools.value.sort((a, b) => a.manifest.id.localeCompare(b.manifest.id));
}

export function getAllRegisteredTools(): RegisteredTool[] {
  return registeredTools.value;
}

export function findToolBySlug(slug: string): RegisteredTool | undefined {
  return registeredTools.value.find((t) => t.manifest.slug === slug);
}

export function findToolById(id: string): RegisteredTool | undefined {
  return registeredTools.value.find((t) => t.manifest.id === id);
}

function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function filterCatalogTools(options: {
  tools: RegisteredTool[];
  query: string;
  category: ToolCategory | 'all';
  locale: SupportedLocale;
  isEnabled: (id: string, phase: 1 | 2 | 3) => boolean;
}): RegisteredTool[] {
  const { tools, query, category, locale, isEnabled } = options;
  const normalizedQuery = normalizeSearchText(query);
  const terms = normalizedQuery.length > 0 ? normalizedQuery.split(/\s+/) : [];

  return tools.filter((entry) => {
    const { manifest } = entry;
    if (!isEnabled(manifest.id, manifest.phase)) return false;
    if (category !== 'all' && manifest.category !== category) return false;
    if (terms.length === 0) return true;

    const localizedTitle = translate(locale, manifest.titleKey);
    const localizedDesc = translate(locale, manifest.descriptionKey);
    const haystack = normalizeSearchText(
      [
        manifest.id,
        manifest.slug,
        localizedTitle,
        localizedDesc,
        ...manifest.keywords,
      ].join(' ')
    );

    return terms.every((term) => haystack.includes(term));
  });
}
