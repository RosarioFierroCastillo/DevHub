<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { AnnotationMode, type PDFDocumentProxy } from '@/core/files/pdfjs';

/** Beyond this, phones and some browsers refuse to draw the canvas */
const MAX_PIXELS = 16_000_000;

/** One page of a PDF. Whatever goes in the slot is placed on top of it */
const props = defineProps<{ pdf: PDFDocumentProxy; index: number; view: { width: number; height: number }; scale: number; label: string }>();

const root = ref<HTMLElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const near = ref(false);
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
    delete target.dataset.ready;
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
    // Cancelled, or a page pdf.js cannot draw: it stays blank
  }
}

onMounted(() => {
  const el = root.value!;
  // Inside a box with its own scroll, the margin only counts when that box is the reference
  observer = new IntersectionObserver((seen) => (near.value = seen.at(-1)?.isIntersecting ?? false), { root: el.closest('[data-pdf-scroll]'), rootMargin: '800px' });
  observer.observe(el);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  stop?.();
});
watch([near, () => props.scale, () => props.pdf], () => void draw());
</script>

<template>
  <div ref="root" class="page relative shadow-lg" :style="size" role="group" :aria-label="label" :data-page="index">
    <canvas ref="canvas" class="absolute inset-0 w-full h-full" aria-hidden="true" />
    <slot />
  </div>
</template>

<style scoped>
/* Paper is white in both themes */
.page {
  background: white;
  color: black;
}
</style>
