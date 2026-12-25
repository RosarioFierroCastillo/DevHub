<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { ArrowDown, ArrowUp, Pause, Play, X } from '@lucide/vue';
import AudioJobPanel from '@/components/media/AudioJobPanel.vue';
import { useAudioJob } from '@/components/media/useAudioJob';
import { useObjectUrl } from '@/components/media/useObjectUrl';
import ChoiceCards from '@/components/tool/ChoiceCards.vue';
import FileDrop from '@/components/tool/FileDrop.vue';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import { formatBytes } from '@/core/limits';
import { formatTime, openAudio, sharedFormat, type AudioInfo } from '@/core/media/audioEngine';
import { sampleAudios } from '@/core/media/samples';
import { useI18n } from '@/i18n/useI18n';
import { f230Tool } from './index';

const ACCEPT = 'audio/*,.mp3,.m4a,.wav,.flac,.ogg,.opus,.aac,.mp4,.webm';
interface Item {
  id: number;
  file: File;
  info: AudioInfo;
}

const { locale } = useI18n();
const tr = (es: string, en: string) => (locale.value === 'en' ? en : es);
const { running, progress, error, warnings, result, run, reset } = useAudioJob(tr);
const { url, set: setUrl } = useObjectUrl();

const items = shallowRef<Item[]>([]);
const opening = ref(false);
const mode = ref<'auto' | 'wav' | 'flac' | 'mp3'>('auto');
const player = ref<HTMLAudioElement | null>(null);
const playing = ref<number | null>(null);
let nextId = 1;
let generation = 0;

const total = computed(() => items.value.reduce((n, i) => n + i.info.duration, 0));
const same = computed(() => sharedFormat(items.value.map((i) => i.info)));
const modes = computed(() => [
  {
    value: 'auto' as const,
    title: tr('Automático', 'Automatic'),
    text: same.value
      ? tr(`Se pegan tal cual en ${same.value.toUpperCase()}, idénticos al original.`, `Joined as they are in ${same.value.toUpperCase()}, identical to the originals.`)
      : tr('Sale en WAV, sin pérdida de calidad.', 'Comes out as WAV, with no quality loss.'),
  },
  { value: 'wav' as const, title: 'WAV', text: tr('Sin pérdida. Archivo grande.', 'Lossless. Large file.') },
  { value: 'flac' as const, title: 'FLAC', text: tr('Sin pérdida y más ligero que WAV.', 'Lossless and lighter than WAV.') },
  { value: 'mp3' as const, title: 'MP3', text: tr('320 kbps. Ligero y compatible con todo.', '320 kbps. Light and works everywhere.') },
]);

function stop(): void {
  player.value?.pause();
  playing.value = null;
}
function change(list: Item[]): void {
  reset();
  items.value = list;
}
function clear(): void {
  generation++;
  stop();
  setUrl(null);
  for (const i of items.value) i.info.input.dispose();
  change([]);
  opening.value = false;
}
onBeforeUnmount(clear);
watch(mode, () => reset());

async function add(files: File[]): Promise<void> {
  const own = generation;
  reset();
  opening.value = true;
  const problems: string[] = [];
  for (const file of files) {
    const res = await openAudio(file, tr);
    if (own !== generation) {
      if (res.ok) res.data.input.dispose();
      return;
    }
    if (res.ok) items.value = [...items.value, { id: nextId++, file, info: res.data }];
    else problems.push(res.message);
  }
  opening.value = false;
  if (problems.length) error.value = problems.join(' ');
}
async function loadSample(): Promise<void> {
  clear();
  await add(await sampleAudios());
}
function move(index: number, delta: number): void {
  const list = [...items.value];
  const [item] = list.splice(index, 1);
  list.splice(index + delta, 0, item!);
  change(list);
}
function remove(item: Item): void {
  if (playing.value === item.id) stop();
  change(items.value.filter((i) => i !== item));
  item.info.input.dispose();
}
async function toggle(item: Item): Promise<void> {
  const again = playing.value === item.id;
  stop();
  if (again || !player.value) return;
  setUrl(item.file);
  player.value.src = url.value;
  playing.value = item.id;
  try {
    await player.value.play();
  } catch (e) {
    if (playing.value !== item.id || (e as Error).name === 'AbortError') return;
    playing.value = null;
    error.value = tr(`Tu navegador no puede reproducir '${item.file.name}', pero sí se puede unir.`, `Your browser cannot play '${item.file.name}', but it can still be joined.`);
  }
}
function merge(): void {
  stop();
  const copy = mode.value === 'auto' && same.value !== null;
  void run(items.value.map((i) => ({ source: i.info })), tr('audios-unidos', 'joined-audio'), {
    copy,
    format: copy ? same.value! : mode.value === 'auto' ? 'wav' : mode.value,
    kbps: 320,
  });
}
</script>

<template>
  <ToolWorkspace :manifest="f230Tool.manifest" :error-message="error" :warnings="warnings" @load-sample="loadSample" @clear="clear">
    <audio ref="player" class="hidden" @ended="playing = null" />
    <FileDrop
      v-if="items.length === 0"
      multiple
      :title="opening ? tr('Abriendo…', 'Opening…') : tr('Arrastra tus audios aquí o haz clic para elegirlos', 'Drop your audio files here or click to choose them')"
      :hint="tr('MP3, M4A, WAV, OGG, FLAC. Puedes mezclar formatos.', 'MP3, M4A, WAV, OGG, FLAC. You can mix formats.')"
      :accept="ACCEPT"
      :busy="opening"
      test-id="f2-30-files"
      @files="add"
    />

    <div v-else class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] items-start">
      <section class="panel-card p-5 space-y-4 min-w-0">
        <div>
          <h2 class="text-sm font-semibold text-text" data-testid="f2-30-summary">
            {{ items.length }} {{ items.length === 1 ? 'audio' : 'audios' }} · {{ formatTime(total) }}
          </h2>
          <p class="text-xs text-muted">{{ tr('Se unen de arriba hacia abajo.', 'They are joined from top to bottom.') }}</p>
        </div>
        <ol class="space-y-2" data-testid="f2-30-list">
          <li v-for="(item, i) in items" :key="item.id" class="flex items-center gap-3 border border-border rounded-brand p-2">
            <button
              type="button"
              class="btn-secondary p-2 shrink-0"
              :aria-label="playing === item.id ? tr(`Detener ${item.file.name}`, `Stop ${item.file.name}`) : tr(`Escuchar ${item.file.name}`, `Listen to ${item.file.name}`)"
              @click="toggle(item)"
            >
              <component :is="playing === item.id ? Pause : Play" class="w-4 h-4" aria-hidden="true" />
            </button>
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-medium text-text">{{ item.file.name }}</p>
              <p class="text-xs text-muted">{{ formatTime(item.info.duration) }} · {{ formatBytes(item.file.size) }}</p>
            </div>
            <div class="flex items-center shrink-0">
              <button type="button" class="p-2 text-muted hover:text-primary disabled:opacity-30" :disabled="i === 0" :aria-label="tr(`Subir ${item.file.name}`, `Move ${item.file.name} up`)" @click="move(i, -1)">
                <ArrowUp class="w-4 h-4" aria-hidden="true" />
              </button>
              <button type="button" class="p-2 text-muted hover:text-primary disabled:opacity-30" :disabled="i === items.length - 1" :aria-label="tr(`Bajar ${item.file.name}`, `Move ${item.file.name} down`)" @click="move(i, 1)">
                <ArrowDown class="w-4 h-4" aria-hidden="true" />
              </button>
              <button type="button" class="p-2 text-muted hover:text-danger" :aria-label="tr(`Quitar ${item.file.name}`, `Remove ${item.file.name}`)" @click="remove(item)">
                <X class="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </li>
        </ol>
        <FileDrop compact multiple :title="opening ? tr('Abriendo…', 'Opening…') : tr('Agregar más audios', 'Add more audio files')" :accept="ACCEPT" :busy="opening" test-id="f2-30-files" @files="add" />
      </section>

      <section class="panel-card p-5 space-y-5">
        <ChoiceCards v-model="mode" name="f2-30-mode" :legend="tr('Resultado', 'Result')" :options="modes" />
        <AudioJobPanel
          test-id="f2-30"
          :action="tr(`Unir ${items.length} audios`, `Join ${items.length} files`)"
          :disabled="items.length < 2 || opening"
          :running="running"
          :progress="progress"
          :result="result"
          @run="merge"
          @cancel="reset"
        />
        <p v-if="items.length < 2" class="text-xs text-muted text-center">{{ tr('Agrega al menos 2 audios.', 'Add at least 2 files.') }}</p>
      </section>
    </div>
  </ToolWorkspace>
</template>
