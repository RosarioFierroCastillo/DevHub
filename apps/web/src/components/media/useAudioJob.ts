import { onBeforeUnmount, ref, shallowRef } from 'vue';
import type { Tr } from '@/core/schema/schemaTool';
import { joinAudio, type AudioResult, type JoinOptions, type Segment } from '@/core/media/audioEngine';

/** Runs one conversion at a time, with progress and cancel */
export function useAudioJob(tr: Tr) {
  const running = ref(false);
  const progress = ref(0);
  const error = ref<string | null>(null);
  const warnings = ref<string[]>([]);
  const result = shallowRef<(AudioResult & { name: string }) | null>(null);
  let controller: AbortController | null = null;

  function reset(): void {
    controller?.abort();
    controller = null;
    running.value = false;
    result.value = null;
    error.value = null;
    warnings.value = [];
  }

  async function run(segments: Segment[], name: string, options: Pick<JoinOptions, 'format' | 'kbps' | 'copy'>): Promise<void> {
    reset();
    const own = new AbortController();
    controller = own;
    running.value = true;
    progress.value = 0;
    const res = await joinAudio(segments, { ...options, tr, signal: own.signal, onProgress: (f) => (progress.value = f) });
    if (own.signal.aborted) return;
    running.value = false;
    if (res.ok) {
      result.value = { ...res.data, name: `${name.slice(0, 100)}.${res.data.format}` };
      warnings.value = res.warnings;
    } else error.value = res.message;
  }

  onBeforeUnmount(reset);
  return { running, progress, error, warnings, result, run, reset };
}
