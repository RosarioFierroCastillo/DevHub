<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { GripVertical, SquareCheck } from '@lucide/vue';
import { useI18n } from '@/i18n/useI18n';
import { startDrag } from './drag';
import { LINE_HEIGHT, type Item, type PageView } from './engine';

const props = defineProps<{ item: Item; view: PageView; scale: number; selected: boolean }>();
const emit = defineEmits<{ select: []; remove: []; change: [patch: Partial<Item>] }>();
const { locale } = useI18n();
const tr = (es: string, en: string) => (locale.value === 'en' ? en : es);
const focusTarget = ref<HTMLElement | null>(null);
const pen = document.createElement('canvas').getContext('2d');

function widthOf(lines: string[], size: number, bold: boolean): number {
  if (!pen) return Math.max(...lines.map((l) => l.length)) * size * 0.6;
  pen.font = `${bold ? 700 : 400} ${size}px Helvetica, Arial, sans-serif`;
  return Math.max(...lines.map((l) => pen.measureText(l).width));
}

const place = computed(() => ({ left: `${props.item.x * props.scale}px`, top: `${props.item.y * props.scale}px` }));
const textSize = computed(() => {
  const it = props.item;
  if (it.type !== 'text') return {};
  const lines = (it.text || tr('Escribe aquí', 'Write here')).split('\n');
  return {
    width: `${(widthOf(lines, it.size, it.bold) + it.size * 0.5) * props.scale}px`,
    height: `${lines.length * it.size * LINE_HEIGHT * props.scale}px`,
    fontSize: `${it.size * props.scale}px`,
    lineHeight: LINE_HEIGHT,
    fontWeight: it.bold ? 700 : 400,
    color: it.color,
  };
});
const title = computed(() => {
  const it = props.item;
  return it.type === 'text' ? tr('Texto', 'Text') : it.type === 'cover' ? tr('Área tapada', 'Covered area') : it.type === 'image' ? tr('Firma', 'Signature') : it.name;
});

onMounted(async () => {
  if (!props.selected) return;
  await nextTick();
  focusTarget.value?.focus({ preventScroll: true });
});

function moveTo(x: number, y: number): void {
  const it = props.item;
  const w = it.type === 'text' ? it.size : it.w;
  const h = it.type === 'text' ? it.size : it.h;
  emit('change', { x: Math.max(0, Math.min(props.view.width - w, x)), y: Math.max(0, Math.min(props.view.height - h, y)) });
}
function resizeTo(w: number, h: number): void {
  const it = props.item;
  if (it.type === 'image') {
    // A signature is never stretched
    const shape = it.h / it.w;
    const wide = Math.max(16, Math.min(props.view.width - it.x, (props.view.height - it.y) / shape, Math.max(w, h / shape)));
    return emit('change', { w: wide, h: wide * shape });
  }
  emit('change', { w: Math.max(6, Math.min(props.view.width - it.x, w)), h: Math.max(6, Math.min(props.view.height - it.y, h)) });
}
function drag(e: PointerEvent): void {
  emit('select');
  (e.currentTarget as HTMLElement).focus({ preventScroll: true });
  const { x, y } = props.item;
  startDrag(e, props.scale, (dx, dy) => moveTo(x + dx, y + dy));
}
function resize(e: PointerEvent): void {
  const it = props.item;
  if (it.type === 'text') return;
  const { w, h } = it;
  startDrag(e, props.scale, (dx, dy) => resizeTo(w + dx, h + dy));
}
function onKey(e: KeyboardEvent): void {
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    return emit('remove');
  }
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!step) return;
  e.preventDefault();
  const [dx, dy] = [step[0]! * 2, step[1]! * 2];
  const it = props.item;
  if (e.shiftKey && it.type === 'image') resizeTo(it.w + dx + dy, 0);
  else if (e.shiftKey && it.type !== 'text') resizeTo(it.w + dx, it.h + dy);
  else moveTo(it.x + dx, it.y + dy);
}
function leaveText(): void {
  if (props.item.type === 'text' && !props.item.text.trim()) emit('remove');
}
</script>

<template>
  <div v-if="item.type === 'text'" class="item absolute" :class="{ 'z-10': selected, chosen: selected }" :style="place">
    <button type="button" class="grip touch-none" :aria-label="tr('Mover texto', 'Move text')" @pointerdown="drag" @focus="emit('select')" @keydown="onKey">
      <GripVertical class="w-3.5 h-3.5" aria-hidden="true" />
    </button>
    <textarea
      ref="focusTarget"
      class="writing"
      :style="textSize"
      :value="item.text"
      :placeholder="tr('Escribe aquí', 'Write here')"
      :aria-label="title"
      spellcheck="false"
      data-testid="f2-28-text"
      @focus="emit('select')"
      @blur="leaveText"
      @input="emit('change', { text: ($event.target as HTMLTextAreaElement).value })"
    />
  </div>
  <div
    v-else
    ref="focusTarget"
    class="item box absolute touch-none"
    :class="[item.type, { 'z-10': selected, chosen: selected }]"
    :style="{ ...place, width: `${item.w * scale}px`, height: `${item.h * scale}px`, ...(item.type === 'cover' ? { background: item.color } : {}) }"
    tabindex="0"
    role="group"
    :aria-label="title"
    :data-testid="`f2-28-${item.type}`"
    @pointerdown="drag"
    @focus="emit('select')"
    @keydown="onKey"
  >
    <img v-if="item.type === 'image'" :src="item.url" alt="" class="w-full h-full pointer-events-none" draggable="false" />
    <SquareCheck v-else-if="item.type === 'field-check'" class="w-full h-full" aria-hidden="true" />
    <span v-else-if="item.type === 'field-text' && item.h * scale > 12" class="name">{{ item.name }}</span>
    <span v-if="selected && item.w * scale > 24" class="handle touch-none" aria-hidden="true" @pointerdown="resize" />
  </div>
</template>

<style scoped>
.writing {
  display: block;
  padding: 0;
  margin: 0;
  border: 0;
  background: transparent;
  resize: none;
  overflow: hidden;
  white-space: pre;
  font-family: Helvetica, Arial, sans-serif;
  outline: 1px solid transparent;
}
.item:hover .writing {
  outline-color: color-mix(in srgb, var(--pdf-mark) 50%, transparent);
}
.chosen .writing {
  outline: 2px solid var(--pdf-mark);
}
.grip {
  position: absolute;
  top: 0;
  left: -1.5rem;
  padding: 0.25rem 0.125rem;
  border-radius: 4px;
  color: white;
  background: var(--pdf-mark);
  cursor: move;
  opacity: 0;
}
.chosen .grip,
.item:hover .grip,
.grip:focus-visible {
  opacity: 1;
}
.box {
  cursor: move;
  color: var(--pdf-mark);
  outline: 1px dashed gray;
}
.box.field-text,
.box.field-check {
  outline: 1px solid var(--pdf-mark);
  background: color-mix(in srgb, var(--pdf-mark) 15%, transparent);
}
.box.chosen {
  outline: 2px solid var(--pdf-mark);
}
.name {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  padding: 0 4px;
  font-size: 10px;
  overflow: hidden;
  white-space: nowrap;
  pointer-events: none;
}
.handle {
  position: absolute;
  right: -7px;
  bottom: -7px;
  width: 14px;
  height: 14px;
  border: 2px solid white;
  border-radius: 3px;
  background: var(--pdf-mark);
  cursor: nwse-resize;
}
@media (pointer: coarse) {
  .handle {
    right: -14px;
    bottom: -14px;
    width: 28px;
    height: 28px;
  }
}
</style>
