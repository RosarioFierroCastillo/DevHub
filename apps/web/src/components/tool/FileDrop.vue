<script setup lang="ts">
import { ref } from 'vue';
import { Upload } from '@lucide/vue';

withDefaults(defineProps<{ title: string; hint?: string; accept: string; multiple?: boolean; busy?: boolean; compact?: boolean; testId: string }>(), { hint: '' });
const emit = defineEmits<{ files: [File[]] }>();
const over = ref(false);

function take(list: FileList | null | undefined): void {
  const files = Array.from(list ?? []);
  if (files.length) emit('files', files);
}
function onPick(event: Event): void {
  const input = event.target as HTMLInputElement;
  take(input.files);
  input.value = '';
}
function onDrop(event: DragEvent): void {
  over.value = false;
  take(event.dataTransfer?.files);
}
</script>

<template>
  <label
    class="drop flex flex-col items-center justify-center gap-1.5 text-center rounded-brand border-2 border-dashed cursor-pointer transition-colors"
    :class="[compact ? 'px-4 py-4' : 'px-6 py-14', over ? 'border-primary bg-primary/10' : 'border-border bg-surface hover:border-primary']"
    @dragover.prevent="over = true"
    @dragleave="over = false"
    @drop.prevent="onDrop"
  >
    <Upload :class="compact ? 'w-4 h-4' : 'w-8 h-8'" class="text-primary" aria-hidden="true" />
    <span class="text-sm font-semibold text-text">{{ title }}</span>
    <span v-if="hint" class="text-xs text-muted">{{ hint }}</span>
    <input type="file" class="sr-only" :accept="accept" :multiple="multiple" :disabled="busy" :data-testid="testId" @change="onPick" />
  </label>
</template>

<style scoped>
.drop:focus-within {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
</style>
