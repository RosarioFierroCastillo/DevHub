<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useI18n } from '@/i18n/useI18n';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import CodeEditorPanel from '@/components/tool/CodeEditorPanel.vue';
import { f110Manifest } from './manifest';
import {
  DEFAULT_XML_FORMATTER_OPTIONS,
  formatXmlDocument,
  type XmlFormatterOptions,
} from './engine';
import { F110_SAMPLE_XML } from './samples';

const { t } = useI18n();

const xmlInput = ref('');
const options = reactive<XmlFormatterOptions>({ ...DEFAULT_XML_FORMATTER_OPTIONS });

const result = computed(() => (xmlInput.value.trim() ? formatXmlDocument(xmlInput.value, options) : null));
const outputXml = computed(() => (result.value && result.value.ok ? result.value.data.formattedXml : ''));
const errorMessage = computed(() => (result.value && !result.value.ok ? result.value.message : null));

function onIndentChange(ev: Event): void {
  const val = (ev.target as HTMLSelectElement).value;
  options.indent = val === 'tab' ? 'tab' : val === '4' ? 4 : 2;
}

function loadSample(): void {
  xmlInput.value = F110_SAMPLE_XML;
}

function clearAll(): void {
  xmlInput.value = '';
}
</script>

<template>
  <ToolWorkspace
    :manifest="f110Manifest"
    :output-text="outputXml"
    download-file-name="documento.xml"
    download-mime-type="application/xml;charset=utf-8"
    :error-message="errorMessage"
    :current-input-length="xmlInput.length"
    @load-sample="loadSample"
    @clear="clearAll"
  >
    <template #options>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="space-y-1">
          <label for="f110-mode" class="block text-xs font-medium text-muted">
            {{ t('f110.mode') }}
          </label>
          <select id="f110-mode" v-model="options.mode" data-testid="f110-mode" class="input-control text-xs">
            <option value="pretty">{{ t('f110.modePretty') }}</option>
            <option value="minify">{{ t('f110.modeMinify') }}</option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f110-indent" class="block text-xs font-medium text-muted">
            {{ t('f110.indent') }}
          </label>
          <select
            id="f110-indent"
            :value="String(options.indent)"
            :disabled="options.mode === 'minify'"
            class="input-control text-xs"
            @change="onIndentChange"
          >
            <option value="2">2</option>
            <option value="4">4</option>
            <option value="tab">Tab</option>
          </select>
        </div>

        <label class="inline-flex items-center gap-2 cursor-pointer pt-4">
          <input v-model="options.selfCloseEmpty" type="checkbox" class="rounded-brand" />
          <span class="text-xs text-text">{{ t('f110.selfClose') }}</span>
        </label>
      </div>
    </template>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div class="panel-card p-4 space-y-2">
        <span class="block text-xs font-semibold text-text">{{ t('f110.inputLabel') }}</span>
        <CodeEditorPanel
          v-model="xmlInput"
          language="xml"
          :rows="12"
          :aria-label="t('f110.inputLabel')"
          test-id="f110-input"
        />
      </div>

      <div class="panel-card p-4 space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs font-semibold text-text">{{ t('f110.outputLabel') }}</span>
          <span v-if="result && result.ok" class="text-xs font-mono text-muted">
            {{
              t('f110.stats', {
                root: result.data.rootTag,
                elements: result.data.elementCount,
                attrs: result.data.attributeCount,
                depth: result.data.maxDepth,
              })
            }}
          </span>
        </div>
        <CodeEditorPanel
          :model-value="outputXml"
          language="xml"
          :readonly="true"
          :rows="12"
          :aria-label="t('f110.outputLabel')"
          test-id="f110-output"
        />
      </div>
    </div>
  </ToolWorkspace>
</template>
