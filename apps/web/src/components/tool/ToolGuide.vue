<script setup lang="ts">
import { computed, shallowRef } from 'vue';
import { RouterLink } from 'vue-router';
import type { ToolManifest } from '@/core/contracts';
import { pick } from '@/core/schema/schemaTool';
import { loadGuide, type Guide } from '@/content/guides';
import { relatedTools } from '@/tools/registry';
import { useI18n } from '@/i18n/useI18n';
import { useAppStore } from '@/stores/appStore';
import AdSlot from '@/components/ads/AdSlot.vue';

const props = defineProps<{ manifest: ToolManifest }>();
const { t, locale } = useI18n();
const store = useAppStore();
const guide = shallowRef<Guide | null>(null);
void loadGuide(props.manifest).then((g) => (guide.value = g), () => undefined);

const tool = computed(() => t(props.manifest.titleKey));
const related = computed(() => relatedTools(props.manifest, (m) => store.isToolEnabled(m.id, m.phase)));
</script>

<template>
  <div v-if="guide" class="mt-14 border-t border-border pt-10 space-y-12" data-testid="tool-guide">
    <section class="grid gap-x-12 gap-y-6 lg:grid-cols-2" aria-labelledby="guide-how">
      <div class="space-y-3 max-w-prose">
        <h2 id="guide-how" class="text-xl font-bold text-text text-balance">{{ t('guide.how', { tool }) }}</h2>
        <p class="text-base text-text leading-relaxed text-pretty">{{ pick(guide[0], locale) }}</p>
      </div>
      <div class="space-y-3 max-w-prose">
        <h3 class="text-base font-semibold text-text">{{ t('guide.steps') }}</h3>
        <ol class="list-decimal pl-5 space-y-2 text-base text-text leading-relaxed marker:font-semibold marker:text-muted">
          <li v-for="step in guide[1]" :key="step[0]">{{ pick(step, locale) }}</li>
        </ol>
      </div>
    </section>

    <AdSlot place="guide" :tool-id="manifest.id" :variant="manifest.id.charCodeAt(4)" />

    <section class="space-y-5" aria-labelledby="guide-faq">
      <h2 id="guide-faq" class="text-xl font-bold text-text text-balance">{{ t('guide.faq', { tool }) }}</h2>
      <div class="grid gap-x-12 gap-y-6 lg:grid-cols-2">
        <div v-for="[question, answer] in guide[2]" :key="question[0]" class="space-y-1.5 max-w-prose">
          <h3 class="text-base font-semibold text-text">{{ pick(question, locale) }}</h3>
          <p class="text-base text-muted leading-relaxed text-pretty">{{ pick(answer, locale) }}</p>
        </div>
      </div>
    </section>

    <nav v-if="related.length > 0" class="space-y-4" aria-labelledby="guide-related">
      <h2 id="guide-related" class="text-xl font-bold text-text">{{ t('guide.related') }}</h2>
      <div class="flex flex-wrap gap-2">
        <RouterLink
          v-for="m in related"
          :key="m.id"
          :to="`/herramientas/${m.slug}`"
          class="tool-chip"
          :style="{ '--cat': `var(--cat-${m.category})` }"
        >
          {{ t(m.titleKey) }}
        </RouterLink>
      </div>
    </nav>
  </div>
</template>
