<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import type { AdPlace } from '@/config/brandSchema';
import { adState, requestAd } from '@/core/ads/ads';
import { useI18n } from '@/i18n/useI18n';
import { useAppStore } from '@/stores/appStore';
import AdPreview from './AdPreview.vue';

const props = withDefaults(defineProps<{ place: AdPlace; toolId?: string; variant?: number }>(), { toolId: undefined, variant: 0 });
const { t } = useI18n();
const store = useAppStore();
const ads = computed(() => store.brandConfig.ads);
const state = computed(() => adState(ads.value, props.place, props.toolId));
const failed = ref(false);

onMounted(async () => {
  if (state.value !== 'live') return;
  try {
    await requestAd(ads.value.client!);
  } catch {
    // Blocked or offline: the page continues without the empty space
    failed.value = true;
  }
});
</script>

<template>
  <aside v-if="state !== 'none' && !failed" class="ad" :class="`ad--${place}`" :aria-label="t('ads.label')" :data-testid="`ad-${place}`">
    <p class="ad__label">
      {{ t('ads.label') }}<template v-if="state === 'preview'"> · {{ t('ads.preview') }}</template>
    </p>
    <AdPreview v-if="state === 'preview'" class="ad__box" :variant="variant" />
    <ins v-else class="adsbygoogle ad__box" :data-ad-client="ads.client" :data-ad-slot="ads.slots[place]" />
  </aside>
</template>

<style scoped>
/* The size is fixed before the ad arrives, so nothing moves under the finger */
.ad {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
}
.ad__label {
  font-size: 0.6875rem;
  line-height: 1rem;
  color: var(--color-muted);
}
.ad__box {
  display: block;
  width: 300px;
  max-width: 100%;
  height: 250px;
  overflow: hidden;
}
.ad--home .ad__box {
  height: 100px;
  width: 320px;
}
/* Narrow and to the left: the buttons of the tool stay more than 90px away */
.ad--sidebar {
  align-items: flex-start;
  padding-left: 0.5rem;
}
.ad--sidebar .ad__box {
  width: 160px;
  height: 600px;
}
/* Beside the home page, level with its first line */
.ad--sides .ad__box {
  width: 160px;
  height: 600px;
}
@media (min-width: 800px) {
  .ad--home .ad__box {
    width: 728px;
    height: 90px;
  }
}
@media (min-width: 1100px) {
  .ad--guide .ad__box {
    width: 728px;
    height: 90px;
  }
}
.ad:has(ins[data-ad-status='unfilled']) {
  display: none;
}
</style>
