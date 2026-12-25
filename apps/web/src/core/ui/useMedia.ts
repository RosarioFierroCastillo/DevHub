import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue';

/** Follows a CSS media query, for what must not exist in the page at other sizes */
export function useMedia(query: string): Ref<boolean> {
  const list = typeof window.matchMedia === 'function' ? window.matchMedia(query) : null;
  const matches = ref(list?.matches ?? false);
  const update = (e: MediaQueryListEvent) => (matches.value = e.matches);
  onMounted(() => list?.addEventListener('change', update));
  onBeforeUnmount(() => list?.removeEventListener('change', update));
  return matches;
}
