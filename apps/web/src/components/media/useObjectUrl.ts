import { onBeforeUnmount, shallowRef } from 'vue';

/** A blob: address that is released when it changes or the page closes */
export function useObjectUrl() {
  const url = shallowRef('');
  const set = (blob: Blob | null): void => {
    if (url.value) URL.revokeObjectURL(url.value);
    url.value = blob ? URL.createObjectURL(blob) : '';
  };
  onBeforeUnmount(() => set(null));
  return { url, set };
}
