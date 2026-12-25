<script setup lang="ts">
import { computed, watchEffect } from 'vue';
import { RouterLink } from 'vue-router';
import { PAGES, type PageId } from '@/content/pages';
import { pick, type L } from '@/core/schema/schemaTool';
import { setHead } from '@/core/seo/head';
import { useI18n } from '@/i18n/useI18n';
import { useAppStore } from '@/stores/appStore';
import { Mail } from '@lucide/vue';

const props = defineProps<{ kind: PageId }>();
const { t, locale } = useI18n();
const store = useAppStore();
const brand = computed(() => store.brandConfig.brand);
const page = computed(() => PAGES[props.kind]);
const say = (text: L) => pick(text, locale.value).replaceAll('{name}', brand.value.name);

const sections = computed(() =>
  page.value.sections.filter((s) => (s.when === 'ads' ? store.brandConfig.ads.mode !== 'off' : s.when === 'network' ? store.brandConfig.features.networkTools : true))
);
const updated = computed(() =>
  page.value.updated ? new Date(`${page.value.updated}T12:00:00`).toLocaleDateString(locale.value, { year: 'numeric', month: 'long', day: 'numeric' }) : ''
);

watchEffect(() =>
  setHead({ title: `${say(page.value.title)} · ${brand.value.name}`, description: say(page.value.lead), path: page.value.path }, brand.value.siteUrl)
);
</script>

<template>
  <article class="max-w-3xl space-y-8 py-2 sm:py-4" :data-testid="`page-${kind}`">
    <header class="space-y-3">
      <h1 class="text-3xl font-extrabold tracking-tight text-text text-balance">{{ say(page.title) }}</h1>
      <p class="text-base text-muted leading-relaxed text-pretty">{{ say(page.lead) }}</p>
      <p v-if="updated" class="text-sm text-muted">{{ t('page.updated', { date: updated }) }}</p>
      <p v-if="kind === 'privacy' && store.brandConfig.ads.mode === 'preview'" class="panel-card p-4 text-sm text-text" data-testid="ads-preview-note">
        {{ t('ads.previewNote') }}
      </p>
    </header>

    <section v-if="kind === 'contact'" class="panel-card p-5 space-y-3">
      <h2 class="text-lg font-bold text-text">{{ t('contact.write') }}</h2>
      <a v-if="brand.contactUrl" :href="brand.contactUrl" class="btn-primary" data-testid="contact-link">
        <Mail class="w-4 h-4" aria-hidden="true" />
        <span class="break-all">{{ brand.contactUrl.startsWith('mailto:') ? brand.contactUrl.slice(7).split('?')[0] : t('contact.open') }}</span>
      </a>
      <p v-else class="text-sm text-muted" data-testid="contact-pending">{{ t('contact.pending') }}</p>
    </section>

    <section v-for="section in sections" :key="section.title[0]" class="space-y-3">
      <h2 class="text-lg font-bold text-text">{{ say(section.title) }}</h2>
      <p v-for="p in section.text" :key="p[0]" class="text-base text-text leading-relaxed">{{ say(p) }}</p>
      <ul v-if="section.items" class="list-disc pl-5 space-y-2 text-base text-text leading-relaxed">
        <li v-for="item in section.items" :key="item[0]">{{ say(item) }}</li>
      </ul>
      <ul v-if="section.links" class="space-y-1 text-base">
        <li v-for="[label, url] in section.links" :key="url">
          <RouterLink v-if="url.startsWith('/')" :to="url" class="page-link">{{ say(label) }}</RouterLink>
          <a v-else :href="url" target="_blank" rel="noopener noreferrer" class="page-link">{{ say(label) }}</a>
        </li>
      </ul>
    </section>
  </article>
</template>

<style scoped>
.page-link {
  display: inline-block;
  padding-block: 0.25rem;
  font-weight: 500;
  color: var(--color-primary);
  text-decoration: underline;
  text-underline-offset: 3px;
}
</style>
