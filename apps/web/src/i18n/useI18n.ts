import { computed } from 'vue';
import type { SupportedLocale } from '@/core/contracts';
import { CORE_MESSAGES } from '@/i18n/messages';
import { useAppStore } from '@/stores/appStore';

const toolDictionaries: Record<SupportedLocale, Record<string, string>> = {
  'es-MX': {},
  en: {},
};

export function registerToolMessages(
  messages: Record<SupportedLocale, Record<string, string>>
): void {
  Object.assign(toolDictionaries['es-MX'], messages['es-MX']);
  Object.assign(toolDictionaries.en, messages.en);
}

export function translate(
  locale: SupportedLocale,
  key: string,
  params?: Record<string, string | number>
): string {
  const raw =
    toolDictionaries[locale]?.[key] ??
    CORE_MESSAGES[locale]?.[key] ??
    toolDictionaries['es-MX']?.[key] ??
    CORE_MESSAGES['es-MX']?.[key] ??
    key;

  if (!params) return raw;
  return raw.replace(/\{(\w+)\}/g, (_, token: string) => {
    const val = params[token];
    return val !== undefined ? String(val) : `{${token}}`;
  });
}

export function useI18n() {
  const store = useAppStore();
  const locale = computed(() => store.locale);

  function t(key: string, params?: Record<string, string | number>): string {
    return translate(store.locale, key, params);
  }

  return {
    locale,
    t,
  };
}
