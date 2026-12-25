<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { Check, ImageUp, Keyboard, PenLine, Undo2, X } from '@lucide/vue';
import FileDrop from '@/components/tool/FileDrop.vue';
import { LIMITS } from '@/core/limits';
import { useI18n } from '@/i18n/useI18n';
import { css, drawStrokes, fromName, fromPhoto, fromStrokes, HAND, INKS, PAD, PAD_HEIGHT, readPhoto, type Signature } from './drawing';
import { forceOf, type Pixels, type Point } from './ink';

const emit = defineEmits<{ done: [signature: Signature]; close: [] }>();
const { locale } = useI18n();
const tr = (es: string, en: string) => (locale.value === 'en' ? en : es);

type Way = 'draw' | 'photo' | 'name';
const way = ref<Way>('draw');
const ways = computed(() => [
  { id: 'draw' as const, icon: PenLine, label: tr('Dibujar', 'Draw') },
  { id: 'photo' as const, icon: ImageUp, label: tr('Usar foto', 'Use a photo') },
  { id: 'name' as const, icon: Keyboard, label: tr('Escribir', 'Type') },
]);
const ink = ref<'black' | 'blue' | 'photo'>('black');
const thickness = ref(9);
const strokes = shallowRef<Point[][]>([]);
const name = ref('');
const photo = shallowRef<Pixels | null>(null);
const strength = ref(35);
const preview = shallowRef<Signature | null>(null);
const problem = ref<string | null>(null);
const working = ref(false);

const dialog = ref<HTMLDialogElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const color = computed(() => INKS[ink.value === 'blue' ? 'blue' : 'black']);
const inks = computed(() => [
  { id: 'black' as const, label: tr('Tinta negra', 'Black ink'), look: css(INKS.black) },
  { id: 'blue' as const, label: tr('Tinta azul', 'Blue ink'), look: css(INKS.blue) },
]);
const ready = computed(() => (way.value === 'draw' ? strokes.value.length > 0 : way.value === 'photo' ? preview.value !== null : name.value.trim().length > 0));

function paint(): void {
  const c = canvas.value;
  if (!c) return;
  const wide = Math.round(c.clientWidth * Math.max(1, window.devicePixelRatio || 1));
  if (!wide) return;
  c.width = wide;
  c.height = Math.round((wide * PAD_HEIGHT) / PAD);
  drawStrokes(c.getContext('2d')!, strokes.value, wide / PAD, color.value, thickness.value);
}
const observer = new ResizeObserver(paint);
watch(canvas, (c) => {
  observer.disconnect();
  if (c) observer.observe(c);
});
watch([strokes, color, thickness], paint);
onMounted(() => dialog.value?.showModal());

function press(e: PointerEvent): void {
  if (e.button !== 0 || !e.isPrimary) return;
  e.preventDefault();
  const pad = e.currentTarget as HTMLCanvasElement;
  pad.setPointerCapture(e.pointerId);
  const box = pad.getBoundingClientRect();
  const point = (ev: PointerEvent, force: number): Point => ({ x: ((ev.clientX - box.left) * PAD) / box.width, y: ((ev.clientY - box.top) * PAD) / box.width, force });
  const line: Point[] = [point(e, 0.9)];
  let time = e.timeStamp;
  strokes.value = [...strokes.value, line];
  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== e.pointerId) return;
    // Browsers group several positions in one notice; using them all gives a smoother line
    const all = ev.getCoalescedEvents?.() ?? [];
    for (const step of all.length ? all : [ev]) {
      const last = line.at(-1)!;
      const next = point(step, 1);
      const far = Math.hypot(next.x - last.x, next.y - last.y);
      if (far < 2) continue;
      next.force = forceOf(far, step.timeStamp - time, last.force, step.pointerType === 'pen' ? step.pressure : undefined);
      time = step.timeStamp;
      line.push(next);
    }
    paint();
  };
  const end = (ev: PointerEvent) => {
    if (ev.pointerId !== e.pointerId) return;
    pad.removeEventListener('pointermove', move);
    pad.removeEventListener('pointerup', end);
    pad.removeEventListener('pointercancel', end);
  };
  pad.addEventListener('pointermove', move);
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);
}

function release(s: Signature | null): void {
  if (s) URL.revokeObjectURL(s.url);
}
async function takePhoto(file: File): Promise<void> {
  problem.value = null;
  if (file.size > LIMITS.MAX_FILE_BYTES) return void (problem.value = tr('La foto pesa más de 25 MB.', 'The photo is larger than 25 MB.'));
  try {
    photo.value = await readPhoto(file);
  } catch {
    problem.value = tr('Esa imagen no se pudo abrir. Prueba con una foto JPG o PNG.', 'That picture could not be opened. Try a JPG or PNG photo.');
  }
}
let turn = 0;
watch([photo, strength, ink], async () => {
  const own = ++turn;
  if (!photo.value) return;
  const made = await fromPhoto(photo.value, strength.value / 100, ink.value === 'photo' ? null : color.value);
  if (own !== turn) return release(made);
  release(preview.value);
  preview.value = made;
  problem.value = made ? null : tr('No se encontró la firma en la foto. Usa un papel blanco y buena luz, o mueve el control de limpieza.', 'No signature was found in the photo. Use white paper and good light, or move the cleaning control.');
});
onBeforeUnmount(() => {
  turn++;
  observer.disconnect();
  release(preview.value);
});

async function accept(): Promise<void> {
  if (!ready.value || working.value) return;
  working.value = true;
  let made: Signature | null;
  if (way.value === 'photo') {
    made = preview.value;
    preview.value = null;
  } else made = way.value === 'draw' ? await fromStrokes(strokes.value, color.value, thickness.value) : await fromName(name.value.trim(), color.value);
  working.value = false;
  if (made) emit('done', made);
  else problem.value = tr('La firma salió vacía. Inténtalo de nuevo.', 'The signature came out empty. Try again.');
}
async function change(to: Way): Promise<void> {
  way.value = to;
  problem.value = null;
  if (to !== 'photo' && ink.value === 'photo') ink.value = 'black';
  await nextTick();
  if (to === 'name') dialog.value?.querySelector<HTMLInputElement>('[data-name]')?.focus();
}
</script>

<template>
  <dialog ref="dialog" class="pad bg-surface text-text" :aria-label="tr('Crear firma', 'Create a signature')" data-testid="f2-35-pad" @close="emit('close')" @cancel.prevent="emit('close')" @keydown.esc.stop>
    <div class="flex items-center justify-between gap-2 border-b border-border px-4 py-2">
      <h2 class="text-base font-bold">{{ tr('Tu firma', 'Your signature') }}</h2>
      <button type="button" class="square" :aria-label="tr('Cerrar', 'Close')" @click="emit('close')"><X class="w-5 h-5" aria-hidden="true" /></button>
    </div>
    <div class="p-2.5 sm:p-4 space-y-4">
      <div class="grid grid-cols-3 gap-1 rounded-brand border border-border p-1" role="group" :aria-label="tr('Forma de firmar', 'Way to sign')">
        <button v-for="w in ways" :key="w.id" type="button" class="way" :class="way === w.id ? 'bg-primary text-background' : 'hover:bg-primary/10'" :aria-pressed="way === w.id" :data-testid="`f2-35-way-${w.id}`" @click="change(w.id)">
          <component :is="w.icon" class="w-4 h-4" aria-hidden="true" />
          <span>{{ w.label }}</span>
        </button>
      </div>

      <div v-if="way === 'draw'" class="space-y-2">
        <div class="sheet relative">
          <!-- Without touchstart.prevent, a quick stroke counts as a swipe and the browser ignores the next tap -->
          <canvas ref="canvas" class="block w-full touch-none cursor-crosshair" :style="{ aspectRatio: `${PAD} / ${PAD_HEIGHT}` }" role="img" :aria-label="tr('Espacio para firmar con el dedo o el mouse', 'Space to sign with a finger or the mouse')" data-testid="f2-35-canvas" @pointerdown="press" @touchstart.prevent />
          <span class="line" aria-hidden="true" />
          <p v-if="!strokes.length" class="invite">{{ tr('Firma aquí con el dedo o el mouse', 'Sign here with your finger or the mouse') }}</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" class="btn-secondary text-xs" :disabled="!strokes.length" data-testid="f2-35-back" @click="strokes = strokes.slice(0, -1)"><Undo2 class="w-4 h-4" aria-hidden="true" /><span>{{ tr('Quitar último trazo', 'Remove last stroke') }}</span></button>
          <button type="button" class="btn-secondary text-xs" :disabled="!strokes.length" @click="strokes = []">{{ tr('Empezar de nuevo', 'Start over') }}</button>
          <label class="ml-auto flex items-center gap-2 text-xs text-muted">{{ tr('Grosor', 'Thickness') }}<input v-model.number="thickness" type="range" min="4" max="18" class="w-24 accent-primary" /></label>
        </div>
      </div>

      <div v-else-if="way === 'photo'" class="space-y-3">
        <FileDrop compact :title="photo ? tr('Elegir otra foto', 'Choose another photo') : tr('Elige una foto de tu firma', 'Choose a photo of your signature')" :hint="tr('Firma en papel blanco y toma la foto con buena luz. El fondo se quita solo.', 'Sign on white paper and take the photo in good light. The background is removed.')" accept="image/png,image/jpeg,image/webp" test-id="f2-35-photo" @files="takePhoto($event[0]!)" />
        <template v-if="photo">
          <div class="sheet grid place-items-center p-3 h-40"><img v-if="preview" :src="preview.url" :alt="tr('Así quedará tu firma', 'This is how your signature will look')" class="max-w-full max-h-full" data-testid="f2-35-preview" /></div>
          <label class="flex items-center gap-3 text-xs text-muted">{{ tr('Limpiar fondo', 'Clean background') }}<input v-model.number="strength" type="range" min="0" max="100" class="flex-1 accent-primary" data-testid="f2-35-clean" /></label>
        </template>
      </div>

      <div v-else class="space-y-3">
        <label class="block text-xs text-muted">{{ tr('Tu nombre', 'Your name') }}<input v-model="name" data-name maxlength="60" autocomplete="off" class="input-control mt-1" data-testid="f2-35-name" @keydown.enter="accept" /></label>
        <div class="sheet grid place-items-center h-32 overflow-hidden px-4"><span class="whitespace-nowrap" :style="{ fontFamily: HAND, color: css(color), fontSize: `${Math.max(16, Math.min(48, 700 / Math.max(1, name.length)))}px` }">{{ name || tr('Tu nombre', 'Your name') }}</span></div>
      </div>

      <div class="flex flex-wrap items-center gap-2" role="group" :aria-label="tr('Color de la tinta', 'Ink colour')">
        <button v-for="i in inks" :key="i.id" type="button" class="ink" :class="{ on: ink === i.id }" :aria-pressed="ink === i.id" :data-testid="`f2-35-ink-${i.id}`" @click="ink = i.id"><span class="dot" :style="{ background: i.look }" aria-hidden="true" />{{ i.label }}</button>
        <button v-if="way === 'photo'" type="button" class="ink" :class="{ on: ink === 'photo' }" :aria-pressed="ink === 'photo'" @click="ink = 'photo'">{{ tr('Color de la foto', 'Colour of the photo') }}</button>
      </div>
      <p v-if="problem" role="alert" class="text-sm text-danger" data-testid="f2-35-problem">{{ problem }}</p>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn-secondary" @click="emit('close')">{{ tr('Cancelar', 'Cancel') }}</button>
        <button type="button" class="btn-primary" :disabled="!ready || working" data-testid="f2-35-accept" @click="accept"><Check class="w-4 h-4" aria-hidden="true" /><span>{{ tr('Usar esta firma', 'Use this signature') }}</span></button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.pad {
  width: min(44rem, calc(100vw - 1rem));
  max-width: none;
  max-height: calc(100vh - 1rem);
  max-height: calc(100dvh - 1rem);
  margin: auto;
  padding: 0;
  overflow-y: auto;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-base);
}
.pad::backdrop {
  background: rgb(0 0 0 / 0.55);
}
/* Paper is white in both themes, as in the PDF */
.sheet {
  background: white;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-base);
}
.line {
  position: absolute;
  left: 6%;
  right: 6%;
  bottom: 24%;
  border-bottom: 1px dashed gray;
  opacity: 0.5;
  pointer-events: none;
}
.invite {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 0.875rem;
  color: dimgray;
  pointer-events: none;
}
.way,
.ink {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-height: 2.5rem;
  padding: 0.375rem 0.75rem;
  border-radius: var(--radius-base);
  font-size: 0.8125rem;
  font-weight: 600;
}
.ink {
  border: 1px solid var(--color-border);
}
.ink.on {
  border-color: var(--color-primary);
  outline: 1px solid var(--color-primary);
}
.dot {
  width: 1rem;
  height: 1rem;
  border: 1px solid white;
  border-radius: 999px;
}
.square {
  display: grid;
  place-items: center;
  width: 2.5rem;
  height: 2.5rem;
}
</style>
