<script setup lang="ts">
import { ref } from 'vue';
import PdfSheet from '@/components/pdf/PdfSheet.vue';
import type { PDFDocumentProxy } from '@/core/files/pdfjs';
import { startDrag } from './drag';
import type { PageView, Rect } from './engine';

const props = defineProps<{ pdf: PDFDocumentProxy; index: number; view: PageView; scale: number; drawing: 'none' | 'point' | 'box'; label: string }>();
const emit = defineEmits<{ create: [rect: Rect, clicked: boolean]; background: [] }>();

const draft = ref<Rect | null>(null);
const box = (r: Rect) => ({ left: `${r.x * props.scale}px`, top: `${r.y * props.scale}px`, width: `${r.w * props.scale}px`, height: `${r.h * props.scale}px` });

function onPointerDown(e: PointerEvent): void {
  if (e.button !== 0) return;
  if (props.drawing === 'none') return emit('background');
  const area = (e.currentTarget as HTMLElement).getBoundingClientRect();
  const x = (e.clientX - area.left) / props.scale;
  const y = (e.clientY - area.top) / props.scale;
  if (props.drawing === 'point') {
    // Otherwise the click would take the focus away from the new text
    e.preventDefault();
    return emit('create', { x, y, w: 0, h: 0 }, true);
  }
  const { width, height } = props.view;
  let last: Rect = { x, y, w: 0, h: 0 };
  startDrag(e, props.scale, (dx, dy) => {
    const tx = Math.max(0, Math.min(width, x + dx));
    const ty = Math.max(0, Math.min(height, y + dy));
    last = { x: Math.min(x, tx), y: Math.min(y, ty), w: Math.abs(tx - x), h: Math.abs(ty - y) };
    draft.value = last;
  }, () => {
    draft.value = null;
    const clicked = last.w < 6 && last.h < 6;
    emit('create', clicked ? { x, y, w: 0, h: 0 } : last, clicked);
  });
}
</script>

<template>
  <PdfSheet :pdf="pdf" :index="index" :view="view" :scale="scale" :label="label">
    <div
      class="absolute inset-0"
      :class="drawing === 'none' ? '' : 'touch-none'"
      :style="{ cursor: drawing === 'none' ? 'default' : 'crosshair' }"
      :data-testid="`f2-28-page-${index + 1}`"
      @pointerdown.self="onPointerDown"
    >
      <slot />
      <div v-if="draft" class="absolute pointer-events-none border-2 border-dashed mark" :style="box(draft)" />
    </div>
  </PdfSheet>
</template>

<style scoped>
.mark {
  border-color: var(--pdf-mark);
  background: color-mix(in srgb, var(--pdf-mark) 12%, transparent);
}
</style>
