<script setup lang="ts">
import { computed } from 'vue';
import type { ToolManifest } from '@/core/contracts';
import { ArrowRight } from '@lucide/vue';
import FileIcon from './FileIcon.vue';
import { FILE_ART } from './fileIcons';
import { toolIcon } from './icons';

const props = defineProps<{ manifest: ToolManifest }>();
const art = computed(() => FILE_ART[props.manifest.id]);
</script>

<template>
  <span v-if="art" class="tool-art" aria-hidden="true">
    <FileIcon :kind="art.files[0]" class="tool-art__file" />
    <template v-if="art.files[1]">
      <ArrowRight class="tool-art__arrow" />
      <FileIcon :kind="art.files[1]" class="tool-art__file" />
    </template>
    <span v-else-if="art.action" class="tool-art__action"><component :is="art.action" /></span>
  </span>
  <component :is="toolIcon(manifest.iconName)" v-else class="tool-art__line" aria-hidden="true" />
</template>

<style scoped>
.tool-art {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  width: max-content;
}
.tool-art__file {
  height: var(--art-size, 4.75rem);
  width: auto;
}
.tool-art__arrow {
  width: 1.25rem;
  height: 1.25rem;
  stroke-width: 2.5;
}
.tool-art__action {
  position: absolute;
  right: -0.75rem;
  bottom: -0.25rem;
  display: grid;
  place-items: center;
  width: 1.875rem;
  height: 1.875rem;
  color: var(--file-pdf);
  background-color: white;
  border-radius: 999px;
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.35);
}
.tool-art__action svg {
  width: 1.125rem;
  height: 1.125rem;
  stroke-width: 2.5;
}
.tool-art__line {
  width: 2.75rem;
  height: 2.75rem;
  stroke-width: 1.5;
}
</style>
