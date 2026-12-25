<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { Film, Pause, Play } from '@lucide/vue';
import AudioJobPanel from '@/components/media/AudioJobPanel.vue';
import { useAudioJob } from '@/components/media/useAudioJob';
import { useObjectUrl } from '@/components/media/useObjectUrl';
import ChoiceCards from '@/components/tool/ChoiceCards.vue';
import FileDrop from '@/components/tool/FileDrop.vue';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import { formatBytes } from '@/core/limits';
import { copyFormat, formatTime, openAudio, parseTime, type AudioInfo } from '@/core/media/audioEngine';
import type { AudioFormat } from '@/core/media/writers';
import { sampleVideo } from '@/core/media/samples';
import { useI18n } from '@/i18n/useI18n';
import { f229Tool } from './index';

const ACCEPT = 'video/*,audio/*,.mkv,.mov,.webm,.m4v,.3gp,.ts,.mts,.mp3,.m4a,.wav,.flac,.ogg,.opus,.aac';
const MIN_CLIP = 0.1;

const { locale } = useI18n();
const tr = (es: string, en: string) => (locale.value === 'en' ? en : es);
const { running, progress, error, warnings, result, run, reset } = useAudioJob(tr);
const { url, set: setUrl } = useObjectUrl();

const file = shallowRef<File | null>(null);
const info = shallowRef<AudioInfo | null>(null);
const opening = ref(false);
const playable = ref(true);
const part = ref<'all' | 'part'>('all');
const start = ref(0);
const end = ref(0);
const format = ref<AudioFormat | 'original'>('mp3');
const kbps = ref(320);
const player = ref<HTMLVideoElement | null>(null);
const playingClip = ref(false);
let request = 0;

const original = computed(() => (info.value?.copyKey ? copyFormat(info.value.codec) : null));
const formats = computed(() => [
  ...(original.value ? [{ value: 'original' as const, title: 'Original', text: tr(`${original.value.toUpperCase()} idéntico, al instante`, `Identical ${original.value.toUpperCase()}, instantly`) }] : []),
  ...(info.value?.decodable
    ? [
        { value: 'mp3' as const, title: 'MP3', text: tr('El más compatible', 'Works everywhere') },
        { value: 'm4a' as const, title: 'M4A', text: tr('Ideal para iPhone', 'Great for iPhone') },
        { value: 'wav' as const, title: 'WAV', text: tr('Sin compresión', 'Uncompressed') },
        { value: 'flac' as const, title: 'FLAC', text: tr('Sin pérdida, más ligero', 'Lossless, lighter') },
      ]
    : []),
]);
const clip = computed(() => (part.value === 'all' ? (info.value?.duration ?? 0) : end.value - start.value));

function clear(): void {
  request++;
  opening.value = false;
  reset();
  info.value?.input.dispose();
  info.value = null;
  file.value = null;
  setUrl(null);
  part.value = 'all';
  playingClip.value = false;
}
onBeforeUnmount(clear);

async function choose(f: File): Promise<void> {
  clear();
  const own = request;
  opening.value = true;
  const res = await openAudio(f, tr);
  if (own !== request) {
    if (res.ok) res.data.input.dispose();
    return;
  }
  opening.value = false;
  if (!res.ok) {
    error.value = res.message;
    return;
  }
  file.value = f;
  info.value = res.data;
  start.value = 0;
  end.value = res.data.duration;
  playable.value = true;
  if (!res.data.decodable) format.value = 'original';
  else if (format.value === 'original' && !original.value) format.value = 'mp3';
  setUrl(f);
}

async function loadSample(): Promise<void> {
  const sample = await sampleVideo();
  if (sample) await choose(sample);
  else error.value = tr('Tu navegador no puede crear el video de ejemplo. Elige un video tuyo.', 'Your browser cannot create the sample video. Choose one of yours.');
}

watch([part, start, end, format, kbps], () => reset());

function setTime(which: 'start' | 'end', value: number | null): void {
  if (!info.value || value === null || !Number.isFinite(value)) return;
  if (which === 'start') start.value = Math.max(0, Math.min(value, end.value - MIN_CLIP));
  else end.value = Math.min(info.value.duration, Math.max(value, start.value + MIN_CLIP));
}
function onText(which: 'start' | 'end', event: Event): void {
  const input = event.target as HTMLInputElement;
  setTime(which, parseTime(input.value));
  input.value = formatTime(which === 'start' ? start.value : end.value, 1);
}
function onTime(): void {
  const v = player.value;
  if (v && playingClip.value && v.currentTime >= end.value) v.pause();
}
function toggleClip(): void {
  const v = player.value;
  if (!v) return;
  if (playingClip.value) return v.pause();
  v.currentTime = start.value;
  playingClip.value = true;
  v.play().catch(() => (playingClip.value = false));
}

function extract(): void {
  if (!info.value || !file.value) return;
  player.value?.pause();
  const copy = format.value === 'original';
  const base = file.value.name.replace(/\.[^.]+$/, '') || 'audio';
  void run([{ source: info.value, ...(part.value === 'part' ? { start: start.value, end: end.value } : {}) }], part.value === 'part' ? `${base}-fragmento` : base, {
    format: copy ? original.value! : (format.value as AudioFormat),
    kbps: kbps.value,
    copy,
  });
}
</script>

<template>
  <ToolWorkspace :manifest="f229Tool.manifest" :error-message="error" :warnings="warnings" @load-sample="loadSample" @clear="clear">
    <FileDrop
      v-if="!info"
      :title="opening ? tr('Abriendo…', 'Opening…') : tr('Arrastra un video aquí o haz clic para elegirlo', 'Drop a video here or click to choose it')"
      hint="MP4, MOV, MKV, WebM, MP3, M4A, WAV, OGG, FLAC"
      :accept="ACCEPT"
      :busy="opening"
      test-id="f2-29-file"
      @files="choose($event[0]!)"
    />

    <div v-else class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] items-start">
      <div class="space-y-6 min-w-0">
        <section class="panel-card overflow-hidden">
          <video
            v-if="playable"
            ref="player"
            :src="url"
            controls
            playsinline
            preload="metadata"
            class="w-full max-h-96 bg-black"
            :aria-label="file?.name"
            @error="playable = false"
            @timeupdate="onTime"
            @pause="playingClip = false"
          />
          <p v-else class="flex flex-col items-center gap-2 px-6 py-10 text-center text-sm text-muted">
            <Film class="w-8 h-8" aria-hidden="true" />
            {{ tr('Tu navegador no puede mostrar este video, pero sí puedes extraer su audio.', 'Your browser cannot show this video, but you can still extract its audio.') }}
          </p>
          <div class="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-sm">
            <span class="font-medium text-text truncate min-w-0">{{ file?.name }}</span>
            <span class="text-xs text-muted shrink-0" data-testid="f2-29-info">{{ formatTime(info.duration) }} · {{ formatBytes(file?.size ?? 0) }}</span>
          </div>
        </section>

        <section class="panel-card p-5 space-y-5">
          <ChoiceCards
            v-model="part"
            columns
            name="f2-29-part"
            :legend="tr('¿Qué parte quieres?', 'Which part do you want?')"
            :options="[
              { value: 'all', title: tr('Todo', 'All of it'), text: formatTime(info.duration) },
              { value: 'part', title: tr('Un fragmento', 'A clip'), text: tr('Elige inicio y fin', 'Choose start and end') },
            ]"
          />
          <template v-if="part === 'part'">
            <div class="relative h-3 rounded-full bg-border overflow-hidden" aria-hidden="true">
              <div class="absolute inset-y-0 bg-primary" :style="{ left: `${(start / info.duration) * 100}%`, width: `${((end - start) / info.duration) * 100}%` }" />
            </div>
            <div class="grid gap-5 sm:grid-cols-2">
              <div v-for="which in (['start', 'end'] as const)" :key="which" class="space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <label :for="`f2-29-${which}`" class="text-xs font-medium text-muted">{{ which === 'start' ? tr('Inicio', 'Start') : tr('Fin', 'End') }}</label>
                  <button v-if="playable" type="button" class="text-xs font-semibold text-primary hover:underline" :data-testid="`f2-29-mark-${which}`" @click="setTime(which, player?.currentTime ?? null)">
                    {{ tr('Usar donde va el video', 'Use current position') }}
                  </button>
                </div>
                <input
                  :id="`f2-29-${which}`"
                  class="input-control font-mono"
                  autocomplete="off"
                  :value="formatTime(which === 'start' ? start : end, 1)"
                  :data-testid="`f2-29-${which}`"
                  @change="onText(which, $event)"
                />
                <input
                  type="range"
                  class="w-full accent-primary"
                  min="0"
                  :max="info.duration"
                  step="0.1"
                  :value="which === 'start' ? start : end"
                  :aria-label="which === 'start' ? tr('Mover el inicio', 'Move the start') : tr('Mover el fin', 'Move the end')"
                  @input="setTime(which, Number(($event.target as HTMLInputElement).value))"
                />
              </div>
            </div>
            <button v-if="playable" type="button" class="btn-secondary text-xs" @click="toggleClip">
              <component :is="playingClip ? Pause : Play" class="w-4 h-4" aria-hidden="true" />
              <span>{{ playingClip ? tr('Detener', 'Stop') : tr('Escuchar el fragmento', 'Listen to the clip') }}</span>
            </button>
          </template>
        </section>
      </div>

      <section class="panel-card p-5 space-y-5">
        <ChoiceCards v-model="format" columns name="f2-29-format" :legend="tr('Formato del audio', 'Audio format')" :options="formats" />
        <div v-if="format === 'mp3' || format === 'm4a'" class="space-y-1">
          <label for="f2-29-kbps" class="block text-xs font-medium text-muted">{{ tr('Calidad', 'Quality') }}</label>
          <select id="f2-29-kbps" v-model.number="kbps" class="input-control" data-testid="f2-29-kbps">
            <option :value="320">{{ tr('Máxima (320 kbps)', 'Highest (320 kbps)') }}</option>
            <option :value="256">{{ tr('Alta (256 kbps)', 'High (256 kbps)') }}</option>
            <option :value="192">{{ tr('Buena (192 kbps)', 'Good (192 kbps)') }}</option>
            <option :value="128">{{ tr('Ligera (128 kbps)', 'Light (128 kbps)') }}</option>
          </select>
        </div>
        <AudioJobPanel
          test-id="f2-29"
          :action="`${tr('Extraer', 'Extract')} ${formatTime(clip)}`"
          :running="running"
          :progress="progress"
          :result="result"
          @run="extract"
          @cancel="reset"
        />
      </section>
    </div>
  </ToolWorkspace>
</template>
