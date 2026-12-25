<script setup lang="ts" generic="T extends string">
defineProps<{ legend: string; name: string; options: Array<{ value: T; title: string; text: string }>; columns?: boolean }>();
const model = defineModel<T>({ required: true });
</script>

<template>
  <fieldset>
    <legend class="text-sm font-semibold text-text mb-2">{{ legend }}</legend>
    <div class="grid gap-2" :class="columns ? 'grid-cols-2' : ''">
      <label
        v-for="o in options"
        :key="o.value"
        class="choice rounded-brand border p-3 cursor-pointer transition-colors"
        :class="model === o.value ? 'border-primary bg-primary/10' : 'border-border hover:border-primary'"
      >
        <input v-model="model" type="radio" class="sr-only" :name="name" :value="o.value" :data-testid="`${name}-${o.value}`" />
        <span class="block text-sm font-semibold text-text">{{ o.title }}</span>
        <span class="block text-xs text-muted">{{ o.text }}</span>
      </label>
    </div>
  </fieldset>
</template>

<style scoped>
.choice:focus-within {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
</style>
