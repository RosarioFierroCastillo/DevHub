<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import type { ToolManifest } from '@/core/contracts';
import { useI18n } from '@/i18n/useI18n';
import { useAppStore } from '@/stores/appStore';
import { toolHighlights } from '@/tools/highlights';
import { toolIcon } from '@/components/catalog/icons';
import { Check, ChevronUp, Server, Star } from '@lucide/vue';

const props = defineProps<{ manifest: ToolManifest }>();
const { t, locale } = useI18n();
const store = useAppStore();

/** Touch screens have no hover, so a button opens the card there */
const open = ref(false);
const title = computed(() => t(props.manifest.titleKey));
const features = computed(() => toolHighlights(props.manifest.id, locale.value));
const favorite = computed(() => store.isFavorite(props.manifest.id));
const listId = computed(() => `features-${props.manifest.id}`);
</script>

<template>
  <article
    class="tool-card"
    :class="{ 'is-open': open }"
    :style="{ '--cat': `var(--cat-${manifest.category})` }"
    :data-testid="`tool-card-${manifest.id}`"
  >
    <ul :id="listId" class="tool-card__list">
      <li v-for="(feature, i) in features" :key="feature" :style="{ '--i': i }">
        <Check class="tool-card__check" aria-hidden="true" />
        <span>{{ feature }}</span>
      </li>
    </ul>

    <div class="tool-card__face">
      <component :is="toolIcon(manifest.iconName)" class="tool-card__icon" aria-hidden="true" />
      <h3 class="tool-card__title">
        <span>{{ title }}</span>
      </h3>
    </div>

    <RouterLink
      :to="`/herramientas/${manifest.slug}`"
      class="tool-card__link"
      :aria-label="title"
      :aria-describedby="listId"
      :data-testid="`open-tool-${manifest.id}`"
    />

    <span
      v-if="manifest.execution !== 'local'"
      class="tool-card__server"
      :title="t('exec.serverHint')"
    >
      <Server class="w-3.5 h-3.5" aria-hidden="true" />
      {{ t('exec.server') }}
    </span>

    <button
      type="button"
      class="tool-card__button tool-card__star"
      :aria-pressed="favorite"
      :aria-label="`${favorite ? t('home.favoriteRemove') : t('home.favoriteAdd')}: ${title}`"
      :data-testid="`fav-btn-${manifest.id}`"
      @click="store.toggleFavorite(manifest.id)"
    >
      <Star class="w-4 h-4" :class="{ 'fill-current': favorite }" aria-hidden="true" />
    </button>

    <button
      type="button"
      class="tool-card__button tool-card__toggle"
      :aria-expanded="open"
      :aria-controls="listId"
      :aria-label="t('home.showFeatures', { tool: title })"
      :data-testid="`features-btn-${manifest.id}`"
      @click="open = !open"
    >
      <ChevronUp class="w-4 h-4" aria-hidden="true" />
    </button>
  </article>
</template>

<style scoped>
/* The coloured face is a lid: it slides up until only its title strip is left, uncovering the list. */
.tool-card {
  --strip: 4.25rem;
  position: relative;
  height: 12rem;
  overflow: hidden;
  isolation: isolate;
  border-radius: calc(var(--radius-base) * 1.5);
  background-color: var(--color-surface);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cat) 45%, transparent);
}

.tool-card__list {
  position: absolute;
  inset: var(--strip) 0 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 0.375rem;
  padding: 0 1rem;
  font-size: 0.8125rem;
  line-height: 1.125rem;
  color: var(--color-text);
}

.tool-card__list li {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  opacity: 0;
  transform: translateY(0.75rem);
  transition: opacity 160ms ease, transform 160ms ease;
}

.tool-card__check {
  flex-shrink: 0;
  width: 1rem;
  height: 1.125rem;
  color: color-mix(in srgb, var(--cat) var(--cat-ink-mix), white);
}

.tool-card__face {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 1rem 1rem 0;
  color: white;
  background-color: var(--cat);
  transition: transform 340ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.tool-card__icon {
  width: 2.75rem;
  height: 2.75rem;
  stroke-width: 1.5;
  transition: transform 340ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.tool-card__title {
  display: flex;
  align-items: center;
  height: var(--strip);
  padding-right: 2.25rem;
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.25rem;
  text-wrap: balance;
}

.tool-card__title span {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.tool-card__link {
  position: absolute;
  inset: 0;
  border-radius: inherit;
}

.tool-card__link:focus-visible {
  outline: 3px solid var(--color-text);
  outline-offset: -3px;
}

.tool-card__button {
  position: absolute;
  display: grid;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  color: white;
  border-radius: 999px;
  transition: background-color 150ms ease, transform 340ms cubic-bezier(0.2, 0.8, 0.2, 1);
}

.tool-card__button:hover {
  background-color: rgb(0 0 0 / 0.2);
}

.tool-card__button:focus-visible {
  outline: 2px solid white;
  outline-offset: -2px;
}

.tool-card__star {
  top: 0.75rem;
  right: 0.625rem;
}

.tool-card__toggle {
  display: none;
  right: 0.625rem;
  bottom: 1rem;
}

.tool-card__server {
  position: absolute;
  top: 1.25rem;
  right: 3.25rem;
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.75rem;
  font-weight: 600;
  color: white;
  transition: opacity 120ms ease;
}

@media (hover: none) {
  .tool-card__toggle {
    display: grid;
  }
}

.tool-card.is-open .tool-card__face,
.tool-card:has(:focus-visible) .tool-card__face {
  transform: translateY(calc(var(--strip) - 100%));
}

.tool-card.is-open .tool-card__list li,
.tool-card:has(:focus-visible) .tool-card__list li {
  opacity: 1;
  transform: none;
  transition: opacity 240ms ease calc(90ms + var(--i) * 70ms), transform 240ms ease calc(90ms + var(--i) * 70ms);
}

.tool-card.is-open .tool-card__server,
.tool-card:has(:focus-visible) .tool-card__server {
  opacity: 0;
}

.tool-card.is-open .tool-card__toggle {
  color: var(--color-text);
  transform: rotate(180deg);
}

@media (hover: hover) {
  .tool-card:hover .tool-card__face {
    transform: translateY(calc(var(--strip) - 100%));
  }

  .tool-card:hover .tool-card__icon {
    transform: rotate(-8deg);
  }

  .tool-card:hover .tool-card__list li {
    opacity: 1;
    transform: none;
    transition: opacity 240ms ease calc(90ms + var(--i) * 70ms), transform 240ms ease calc(90ms + var(--i) * 70ms);
  }

  .tool-card:hover .tool-card__server {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tool-card * {
    transition: none !important;
  }
}
</style>
