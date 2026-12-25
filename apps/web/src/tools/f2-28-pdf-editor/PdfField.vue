<script setup lang="ts">
import type { FieldValue, FormField } from './engine';

/** Without `option`, a radio group is shown as a list */
const props = defineProps<{ field: FormField; option?: string; onPage?: boolean }>();
const model = defineModel<FieldValue>();
const change = (e: Event) => (model.value = (e.target as HTMLInputElement).value);
</script>

<template>
  <input
    v-if="field.kind === 'check'"
    type="checkbox"
    :class="onPage ? 'on-page' : 'w-4 h-4 accent-primary'"
    :checked="model === true"
    :disabled="field.readOnly"
    :aria-label="field.name"
    @change="model = ($event.target as HTMLInputElement).checked"
  />
  <input
    v-else-if="field.kind === 'radio' && option !== undefined"
    type="radio"
    :name="`f2-28-${field.name}`"
    class="on-page"
    :checked="model === option"
    :disabled="field.readOnly"
    :aria-label="`${field.name}: ${option}`"
    @change="model = props.option ?? ''"
  />
  <select v-else-if="field.kind !== 'text'" :class="onPage ? 'on-page box' : 'input-control'" :value="model" :disabled="field.readOnly" :aria-label="field.name" @change="change">
    <option value="" />
    <option v-for="o in field.options" :key="o" :value="o">{{ o }}</option>
  </select>
  <component
    :is="field.multiline ? 'textarea' : 'input'"
    v-else
    :class="onPage ? 'on-page box' : 'input-control'"
    :value="model"
    :maxlength="field.maxLength"
    :disabled="field.readOnly"
    :aria-label="field.name"
    autocomplete="off"
    spellcheck="false"
    @input="change"
  />
</template>

<style scoped>
.on-page {
  position: absolute;
  margin: 0;
  accent-color: var(--pdf-mark);
}
.box {
  padding: 0 2px;
  resize: none;
  line-height: 1.15;
  font-family: Helvetica, Arial, sans-serif;
  color: black;
  background: color-mix(in srgb, var(--pdf-mark) 9%, white);
  border: 1px solid color-mix(in srgb, var(--pdf-mark) 55%, white);
  border-radius: 2px;
}
.on-page:focus-visible {
  outline: 2px solid var(--pdf-mark);
  outline-offset: 0;
}
</style>
