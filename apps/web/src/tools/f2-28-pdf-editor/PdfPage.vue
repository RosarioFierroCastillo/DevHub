<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { AnnotationMode, type PDFDocumentProxy } from '@/core/files/pdfjs';
import { startDrag } from './drag';
import type { PageView, Rect } from './engine';

/** Beyond this, phones and some browsers refuse to draw the canvas */
const MAX_PIXELS = 16_000_000;

const props = defineProps<{ pdf: PDFDocumentProxy; index: number; view: PageView; scale: number; drawing: 'none' | 'point' | 'box'; label: string }>();
const emit = defineEmits<{ create: [rect: Rect, clicked: boolean]; background: [] }>();

const root = ref<HTMLElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const near = ref(false);
const draft = ref<Rect | null>(null);
const box = (r: Rect) => ({ left: `${r.x * props.scale}px`, top: `${r.y * props.scale}px`, width: `${r.w * props.scale}px`, height: `${r.h * props.scale}px` });
const size = computed(() => ({ width: `${props.view.width * props.scale}px`, height: `${props.view.height * props.scale}px` }));
let observer: IntersectionObserver | null = null;
let stop: (() => void) | null = null;

/** Only the pages near the screen are drawn, so long documents stay light */
async function draw(): Promise<void> {
  stop?.();
  stop = null;
  const target = canvas.value;
  if (!target) return;
  if (!near.value) {
    target.width = target.height = 0;
    return;
  }
  let cancelled = false;
  let cancel = () => {};
  stop = () => {
    cancelled = true;
    cancel();
  };
  try {
    const page = await props.pdf.getPage(props.index + 1);
    if (cancelled) return;
    const wanted = props.scale * (window.devicePixelRatio || 1);
    const viewport = page.getViewport({ scale: Math.min(wanted, Math.sqrt(MAX_PIXELS / (props.view.width * props.view.height))) });
    // Drawn apart and copied at once, so zooming does not flash a blank page
    const work = document.createElement('canvas');
    work.width = Math.max(1, Math.floor(viewport.width));
    work.height = Math.max(1, Math.floor(viewport.height));
    const task = page.render({ canvas: work, viewport, annotationMode: AnnotationMode.ENABLE_FORMS });
    cancel = () => task.cancel();
    await task.promise;
    if (cancelled) return;
    target.width = work.width;
    target.height = work.height;
    target.getContext('2d')?.drawImage(work, 0, 0);
    target.dataset.ready = 'true';
  } catch {
    // Cancelled, or a page pdf.js cannot draw: it stays blank and can still be edited
  }
}

onMounted(() => {
  observer = new IntersectionObserver(([e]) => (near.value = e?.isIntersecting ?? false), { rootMargin: '800px' });
  observer.observe(root.value!);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  stop?.();
});
watch([near, () => props.scale], () => void draw());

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
  <div ref="root" class="page relative shadow-lg" :style="size" role="group" :aria-label="label" :data-page="index">
    <canvas ref="canvas" class="absolute inset-0 w-full h-full" aria-hidden="true" />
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
  </div>
</template>

<style scoped>
/* Paper is white in both themes */
.page {
  background: white;
  color: black;
}
.mark {
  border-color: var(--pdf-mark);
  background: color-mix(in srgb, var(--pdf-mark) 12%, transparent);
}
</style>
