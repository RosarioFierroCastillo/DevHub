import { onBeforeUnmount, ref, watch, type Ref } from 'vue';
import { useAppStore } from '@/stores/appStore';

/**
 * Lets a panel fill the whole window. The panel must be teleported to `body` while expanded,
 * because the rest of the page stops responding until it closes.
 */
export function useExpanded(): { expanded: Ref<boolean>; toggle: () => void } {
  const expanded = ref(false);
  const store = useAppStore();
  const apply = (on: boolean) => {
    const app = document.getElementById('app');
    if (app) app.inert = on;
    document.documentElement.style.overflow = on ? 'hidden' : '';
  };
  // After the move, so the button that was pressed keeps the focus
  watch(expanded, apply, { flush: 'post' });
  // The search opens inside the page, so it needs the page back
  watch(() => store.commandPaletteOpen, (open) => open && (expanded.value = false));
  onBeforeUnmount(() => {
    if (expanded.value) apply(false);
  });
  return { expanded, toggle: () => (expanded.value = !expanded.value) };
}
