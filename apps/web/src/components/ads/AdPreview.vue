<script setup lang="ts">
import { computed } from 'vue';
import { Coffee, Dumbbell, Flower2, NotebookPen } from '@lucide/vue';
import type { ToolCategory } from '@/core/contracts';
import { useI18n } from '@/i18n/useI18n';

/** Invented businesses, only to see how the page looks with ads. Nothing here can be clicked. */
const props = defineProps<{ variant: number }>();
const { t } = useI18n();

const SAMPLES: ReadonlyArray<{ key: string; icon: typeof Coffee; color: ToolCategory }> = [
  { key: 'coffee', icon: Coffee, color: 'encoding-crypto' },
  { key: 'paper', icon: NotebookPen, color: 'sql-data' },
  { key: 'gym', icon: Dumbbell, color: 'image' },
  { key: 'flowers', icon: Flower2, color: 'lists-tables' },
];
const sample = computed(() => SAMPLES[props.variant % SAMPLES.length]!);
</script>

<template>
  <div class="mock" :style="{ '--cat': `var(--cat-${sample.color})` }">
    <span class="mock__art"><component :is="sample.icon" class="mock__icon" aria-hidden="true" /></span>
    <span class="mock__text">
      <strong class="mock__title">{{ t(`ads.sample.${sample.key}.title`) }}</strong>
      <span class="mock__line">{{ t(`ads.sample.${sample.key}.text`) }}</span>
    </span>
    <span class="mock__more">{{ t('ads.sample.more') }}</span>
  </div>
</template>

<style scoped>
.mock {
  container-type: size;
  position: relative;
  color: var(--color-text);
  background-color: color-mix(in srgb, var(--cat) 12%, var(--color-surface));
  border: 1px dashed color-mix(in srgb, var(--cat) 55%, var(--color-border));
}
.mock > * {
  position: absolute;
}
.mock__art {
  display: grid;
  place-items: center;
  color: white;
  background-color: var(--cat);
}
.mock__icon {
  width: 45%;
  height: 45%;
}
.mock__text {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}
.mock__title {
  font-size: 0.9375rem;
  line-height: 1.25rem;
}
.mock__line {
  font-size: 0.8125rem;
  line-height: 1.125rem;
}
.mock__more {
  padding: 0.25rem 0.625rem;
  font-size: 0.75rem;
  font-weight: 600;
  color: white;
  background-color: var(--cat);
}
/* Wide: 728 x 90 and 320 x 100 */
.mock__art {
  inset: 0 auto 0 0;
  width: 5.5rem;
}
.mock__text {
  left: 6.5rem;
  right: 0.75rem;
  top: 50%;
  transform: translateY(-50%);
}
.mock__more {
  display: none;
}
@container (min-width: 600px) {
  .mock__text {
    right: 7rem;
  }
  .mock__more {
    display: block;
    right: 1rem;
    top: 50%;
    transform: translateY(-50%);
  }
}
/* Tall: 300 x 250 and 160 x 600 */
@container (min-height: 200px) {
  .mock__art {
    inset: 0 0 auto;
    width: auto;
    height: 45%;
  }
  .mock__text {
    inset: calc(45% + 0.75rem) 1rem auto;
    transform: none;
  }
  .mock__more {
    display: block;
    left: 1rem;
    bottom: 1rem;
  }
}
</style>
