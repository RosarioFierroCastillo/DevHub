<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { useI18n } from '@/i18n/useI18n';
import { useAppStore } from '@/stores/appStore';
import { Code2 } from '@lucide/vue';

const props = withDefaults(
  defineProps<{
    modelValue: string;
    language?: 'sql' | 'json' | 'xml' | 'csharp' | 'plaintext' | 'powershell';
    readonly?: boolean;
    placeholder?: string;
    rows?: number;
    ariaLabel?: string;
    testId?: string;
    enableMonacoToggle?: boolean;
  }>(),
  {
    language: 'plaintext',
    readonly: false,
    placeholder: '',
    rows: 10,
    ariaLabel: 'Code editor',
    testId: 'code-editor-textarea',
    enableMonacoToggle: true,
  }
);

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

const { t } = useI18n();
const store = useAppStore();

const useMonaco = ref(false);
const loadingMonaco = ref(false);
const monacoHost = ref<HTMLDivElement | null>(null);

interface MonacoEditorLike {
  getValue(): string;
  setValue(v: string): void;
  dispose(): void;
  updateOptions(opts: Record<string, unknown>): void;
}
interface MonacoNamespaceLike {
  editor: {
    setTheme(theme: string): void;
  };
}

const editorInstance = shallowRef<MonacoEditorLike | null>(null);
const monacoNs = shallowRef<MonacoNamespaceLike | null>(null);

async function activateMonaco(): Promise<void> {
  if (editorInstance.value || !monacoHost.value) return;
  loadingMonaco.value = true;
  try {
    const monaco = await import('monaco-editor');
    monacoNs.value = monaco;
    const instance = monaco.editor.create(monacoHost.value, {
      value: props.modelValue,
      language: props.language,
      readOnly: props.readonly,
      theme: store.effectiveTheme === 'dark' ? 'vs-dark' : 'vs',
      minimap: { enabled: false },
      automaticLayout: true,
      fontSize: 13,
      scrollBeyondLastLine: false,
      wordWrap: 'on',
      tabSize: 2,
    });
    instance.onDidChangeModelContent(() => {
      const val = instance.getValue();
      if (val !== props.modelValue) {
        emit('update:modelValue', val);
      }
    });
    editorInstance.value = instance;
  } catch {
    useMonaco.value = false;
  } finally {
    loadingMonaco.value = false;
  }
}

function destroyMonaco(): void {
  if (editorInstance.value) {
    editorInstance.value.dispose();
    editorInstance.value = null;
  }
}

watch(useMonaco, async (enabled) => {
  if (enabled) {
    await new Promise((r) => setTimeout(r, 0));
    await activateMonaco();
  } else {
    destroyMonaco();
  }
});

watch(
  () => props.modelValue,
  (next) => {
    if (editorInstance.value && editorInstance.value.getValue() !== next) {
      editorInstance.value.setValue(next);
    }
  }
);

watch(
  () => store.effectiveTheme,
  (theme) => {
    if (monacoNs.value) {
      monacoNs.value.editor.setTheme(theme === 'dark' ? 'vs-dark' : 'vs');
    }
  }
);

onBeforeUnmount(() => {
  destroyMonaco();
});
</script>

<template>
  <div class="space-y-1.5">
    <div v-if="enableMonacoToggle" class="flex justify-end">
      <button
        type="button"
        class="inline-flex items-center gap-1.5 text-xs text-muted hover:text-primary transition-colors px-2 py-0.5 rounded-brand border border-border bg-surface"
        @click="useMonaco = !useMonaco"
      >
        <Code2 class="w-3.5 h-3.5" aria-hidden="true" />
        <span>{{ useMonaco ? t('tool.plainEditorToggle') : t('tool.codeEditorToggle') }}</span>
      </button>
    </div>

    <div
      v-if="useMonaco"
      ref="monacoHost"
      class="w-full h-72 border border-border rounded-brand overflow-hidden bg-surface"
      :aria-label="ariaLabel"
    />

    <textarea
      v-else
      :value="modelValue"
      :readonly="readonly"
      :rows="rows"
      :placeholder="placeholder"
      :aria-label="ariaLabel"
      :data-testid="testId"
      spellcheck="false"
      class="input-control font-mono text-xs leading-relaxed resize-y"
      @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
    />
  </div>
</template>
