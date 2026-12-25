<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, ref, watch } from 'vue';
import FileDrop from '@/components/tool/FileDrop.vue';
import ToolWorkspace from '@/components/tool/ToolWorkspace.vue';
import CodeEditorPanel from '@/components/tool/CodeEditorPanel.vue';
import { formatBytes, LIMITS } from '@/core/limits';
import { downloadBlob, sanitizeFileName } from '@/core/security';
import { useI18n } from '@/i18n/useI18n';
import { ArrowLeftRight, Download, FileArchive, Play, X } from '@lucide/vue';
import { f111Manifest } from './manifest';
import {
  DEFAULT_BASE64_OPTIONS,
  executeBase64,
  type Base64CodecOutput,
  type Base64DecodeTarget,
  type Base64Direction,
  type Base64ErrorDetails,
  type Base64Variant,
} from './engine';
import { F111_SAMPLE_ENCODED, F111_SAMPLE_UTF8_TEXT } from './samples';

const PdfViewer = defineAsyncComponent(() => import('@/components/pdf/PdfViewer.vue'));
/** Longer texts freeze the page when they are drawn */
const MAX_TEXT_SHOWN = 200_000;

const { t } = useI18n();

const direction = ref<Base64Direction>(DEFAULT_BASE64_OPTIONS.direction);
const variant = ref<Base64Variant>(DEFAULT_BASE64_OPTIONS.variant);
const padding = ref<boolean>(DEFAULT_BASE64_OPTIONS.padding);
const lineWrap76 = ref<boolean>(DEFAULT_BASE64_OPTIONS.lineWrap76);
const decodeTarget = ref<Base64DecodeTarget>('auto');
const dataUri = ref<boolean>(DEFAULT_BASE64_OPTIONS.dataUri);
/** Filled from the content, until the person writes something else */
const outputFileName = ref<string>('');
const outputMimeType = ref<string>('');
const nameEdited = ref(false);
const mimeEdited = ref(false);

const inputText = ref<string>('');
const loadedBinaryFile = ref<{ name: string; mimeType: string; bytes: Uint8Array } | null>(null);

const lastOutput = ref<Base64CodecOutput | null>(null);
const fallbackBinaryBytes = ref<{ bytes: Uint8Array; hexPreview: string } | null>(null);
const warnings = ref<string[]>([]);
const errorMessage = ref<string | null>(null);

const recovered = computed(() => (lastOutput.value?.isFile ? lastOutput.value : null));
const outputText = computed(() => (recovered.value ? '' : (lastOutput.value?.textOutput ?? '')));
const displayedOutputText = computed(() => outputText.value.slice(0, MAX_TEXT_SHOWN));
const recoveredPdf = computed(() =>
  recovered.value?.suggestedMimeType === 'application/pdf'
    ? [{ name: recovered.value.suggestedFileName, bytes: recovered.value.bytes, mime: 'application/pdf' }]
    : []
);

const imageUrl = ref<string | null>(null);
function dropImage(): void {
  if (imageUrl.value) URL.revokeObjectURL(imageUrl.value);
  imageUrl.value = null;
}
watch(recovered, (r) => {
  dropImage();
  if (r && /^image\/(png|jpeg|webp|gif|bmp|avif|x-icon)$/.test(r.suggestedMimeType)) {
    imageUrl.value = URL.createObjectURL(new Blob([new Uint8Array(r.bytes)], { type: r.suggestedMimeType }));
  }
});
onBeforeUnmount(dropImage);

const workspaceDownloadName = computed(
  () => lastOutput.value?.suggestedFileName ?? 'base64-output.txt'
);

const workspaceDownloadMime = computed(
  () => lastOutput.value?.suggestedMimeType ?? 'text/plain;charset=utf-8'
);

function clearLoadedFile(): void {
  loadedBinaryFile.value = null;
}

function runCodec(canSwitch = true): void {
  fallbackBinaryBytes.value = null;

  const payload =
    direction.value === 'encode' && loadedBinaryFile.value !== null
      ? {
          kind: 'bytes' as const,
          bytes: loadedBinaryFile.value.bytes,
          fileName: loadedBinaryFile.value.name,
          mimeType: loadedBinaryFile.value.mimeType,
        }
      : {
          kind: 'text' as const,
          text: inputText.value,
        };

  const res = executeBase64(payload, {
    direction: direction.value,
    variant: variant.value,
    padding: padding.value,
    lineWrap76: lineWrap76.value,
    decodeTarget: decodeTarget.value,
    dataUri: dataUri.value,
    outputFileName: nameEdited.value ? outputFileName.value : '',
    outputMimeType: mimeEdited.value ? outputMimeType.value : '',
  });

  if (res.ok) {
    lastOutput.value = res.data;
    if (!nameEdited.value) outputFileName.value = res.data.suggestedFileName;
    if (!mimeEdited.value) outputMimeType.value = res.data.suggestedMimeType;
    warnings.value = res.warnings;
    errorMessage.value = null;
    return;
  }

  lastOutput.value = null;
  warnings.value = [];
  const details = (res.details ?? {}) as Base64ErrorDetails;

  if (res.code === 'EMPTY_INPUT') {
    errorMessage.value = t('f111.err.empty');
  } else if (res.code === 'INPUT_TOO_LARGE') {
    errorMessage.value = t('f111.err.textTooLarge', {
      bytes: formatBytes(details.byteLength ?? 0),
      maxBytes: formatBytes(details.maxBytes ?? LIMITS.MAX_TEXT_BYTES),
    });
  } else if (res.code === 'FILE_TOO_LARGE') {
    errorMessage.value = t('f111.err.fileTooLarge', {
      bytes: formatBytes(details.byteLength ?? 0),
      maxBytes: formatBytes(details.maxBytes ?? LIMITS.MAX_FILE_BYTES),
    });
  } else if (res.code === 'INVALID_BASE64_CHAR') {
    if (details.hintVariant && canSwitch) {
      // The code itself tells which variant it is
      variant.value = details.hintVariant;
      return runCodec(false);
    }
    if (details.hintVariant) {
      errorMessage.value = t('f111.err.invalidCharHint', {
        char: details.character ?? '?',
        offset: details.offset ?? 0,
        hint: details.hintVariant,
      });
    } else {
      errorMessage.value = t('f111.err.invalidChar', {
        char: details.character ?? '?',
        offset: details.offset ?? 0,
      });
    }
  } else if (res.code === 'INVALID_BASE64_PADDING') {
    errorMessage.value = t('f111.err.invalidPadding');
  } else if (res.code === 'INVALID_BASE64_LENGTH') {
    errorMessage.value = t('f111.err.invalidLength');
  } else if (res.code === 'INVALID_UTF8_BYTES') {
    if (details.bytes) {
      fallbackBinaryBytes.value = {
        bytes: details.bytes,
        hexPreview: details.hexPreview ?? '',
      };
    }
    errorMessage.value = t('f111.err.invalidUtf8', {
      size: formatBytes(details.byteLength ?? 0),
    });
  } else {
    errorMessage.value = res.message;
  }
}

function handleLoadSample(): void {
  loadedBinaryFile.value = null;
  if (direction.value === 'encode') {
    inputText.value = F111_SAMPLE_UTF8_TEXT;
  } else {
    variant.value = 'standard';
    inputText.value = F111_SAMPLE_ENCODED;
  }
  runCodec();
}

function handleClear(): void {
  inputText.value = '';
  loadedBinaryFile.value = null;
  lastOutput.value = null;
  fallbackBinaryBytes.value = null;
  warnings.value = [];
  errorMessage.value = null;
  outputFileName.value = outputMimeType.value = '';
  nameEdited.value = mimeEdited.value = false;
}

function handleSwapDirection(): void {
  const prevOut = lastOutput.value?.textOutput;
  loadedBinaryFile.value = null;
  direction.value = direction.value === 'encode' ? 'decode' : 'encode';
  if (prevOut) {
    inputText.value = prevOut;
    runCodec();
  }
}

async function encodeFile(file: File): Promise<void> {
  if (file.size > LIMITS.MAX_FILE_BYTES) {
    lastOutput.value = null;
    warnings.value = [];
    errorMessage.value = t('f111.err.fileTooLarge', {
      bytes: formatBytes(file.size),
      maxBytes: formatBytes(LIMITS.MAX_FILE_BYTES),
    });
    return;
  }

  const buffer = await file.arrayBuffer();
  direction.value = 'encode';
  loadedBinaryFile.value = {
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
    bytes: new Uint8Array(buffer),
  };
  runCodec();
}

async function decodeFile(file: File): Promise<void> {
  const maxAllowed =
    decodeTarget.value !== 'utf8'
      ? Math.ceil(LIMITS.MAX_FILE_BYTES / 3) * 4 + 1024 * 1024
      : LIMITS.MAX_TEXT_BYTES;

  if (file.size > maxAllowed) {
    lastOutput.value = null;
    warnings.value = [];
    errorMessage.value = t('f111.err.fileTooLarge', {
      bytes: formatBytes(file.size),
      maxBytes: formatBytes(maxAllowed),
    });
    return;
  }

  const text = await file.text();
  loadedBinaryFile.value = null;
  direction.value = 'decode';
  inputText.value = text;
  runCodec();
}

function handleDownloadBinary(bytes: Uint8Array): void {
  const safeName = sanitizeFileName(outputFileName.value, 'decoded.bin');
  const mime =
    outputMimeType.value.trim().length > 0
      ? outputMimeType.value.trim()
      : 'application/octet-stream';
  // Copy into a dedicated ArrayBuffer-backed Uint8Array for strict TS BlobPart compatibility
  downloadBlob(new Uint8Array(bytes), safeName, mime);
}
</script>

<template>
  <ToolWorkspace
    :manifest="f111Manifest"
    :output-text="outputText"
    :download-file-name="workspaceDownloadName"
    :download-mime-type="workspaceDownloadMime"
    :warnings="warnings"
    :error-message="errorMessage"
    :current-input-length="inputText.length"
    :has-large-input="loadedBinaryFile !== null"
    show-sensitive-notice
    @load-sample="handleLoadSample"
    @clear="handleClear"
  >
    <template #options>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div class="space-y-1">
          <label for="f111-direction" class="block text-xs font-medium text-text">
            {{ t('f111.directionLabel') }}
          </label>
          <select
            id="f111-direction"
            v-model="direction"
            data-testid="f111-select-direction"
            class="input-control text-xs"
          >
            <option value="encode">{{ t('f111.direction.encode') }}</option>
            <option value="decode">{{ t('f111.direction.decode') }}</option>
          </select>
        </div>

        <div class="space-y-1">
          <label for="f111-variant" class="block text-xs font-medium text-text">
            {{ t('f111.variantLabel') }}
          </label>
          <select
            id="f111-variant"
            v-model="variant"
            data-testid="f111-select-variant"
            class="input-control text-xs"
          >
            <option value="standard">{{ t('f111.variant.standard') }}</option>
            <option value="url-safe">{{ t('f111.variant.urlSafe') }}</option>
          </select>
        </div>

        <div v-if="direction === 'decode'" class="space-y-1">
          <label for="f111-decode-target" class="block text-xs font-medium text-text">
            {{ t('f111.decodeTargetLabel') }}
          </label>
          <select
            id="f111-decode-target"
            v-model="decodeTarget"
            data-testid="f111-select-decode-target"
            class="input-control text-xs"
          >
            <option value="auto">{{ t('f111.decodeTarget.auto') }}</option>
            <option value="utf8">{{ t('f111.decodeTarget.utf8') }}</option>
            <option value="binary">{{ t('f111.decodeTarget.binary') }}</option>
          </select>
        </div>

        <div v-if="direction === 'encode'" class="flex flex-col justify-end gap-2">
          <label class="inline-flex items-center gap-2 text-xs font-medium text-text cursor-pointer">
            <input
              v-model="padding"
              type="checkbox"
              data-testid="f111-checkbox-padding"
              class="rounded-brand border-border text-primary focus:ring-primary"
            />
            <span>{{ t('f111.paddingLabel') }}</span>
          </label>

          <label
            class="inline-flex items-center gap-2 text-xs font-medium text-text cursor-pointer"
            :class="{ 'opacity-50': variant === 'url-safe' || dataUri }"
          >
            <input
              v-model="lineWrap76"
              type="checkbox"
              :disabled="variant === 'url-safe' || dataUri"
              data-testid="f111-checkbox-wrap76"
              class="rounded-brand border-border text-primary focus:ring-primary"
            />
            <span>{{ t('f111.lineWrapLabel') }}</span>
          </label>

          <label
            class="inline-flex items-center gap-2 text-xs font-medium text-text cursor-pointer"
            :class="{ 'opacity-50': variant === 'url-safe' }"
          >
            <input
              v-model="dataUri"
              type="checkbox"
              :disabled="variant === 'url-safe'"
              data-testid="f111-checkbox-data-uri"
              class="rounded-brand border-border text-primary focus:ring-primary"
            />
            <span>{{ t('f111.dataUriLabel') }}</span>
          </label>
        </div>

        <template v-if="direction === 'decode' && (decodeTarget === 'binary' || recovered || fallbackBinaryBytes)">
          <div class="space-y-1">
            <label for="f111-out-filename" class="block text-xs font-medium text-text">
              {{ t('f111.outputFileNameLabel') }}
            </label>
            <input
              id="f111-out-filename"
              v-model="outputFileName"
              type="text"
              data-testid="f111-input-filename"
              class="input-control text-xs font-mono"
              @input="nameEdited = true"
            />
          </div>

          <div class="space-y-1">
            <label for="f111-out-mime" class="block text-xs font-medium text-text">
              {{ t('f111.outputMimeLabel') }}
            </label>
            <input
              id="f111-out-mime"
              v-model="outputMimeType"
              type="text"
              data-testid="f111-input-mime"
              class="input-control text-xs font-mono"
              @input="mimeEdited = true"
            />
          </div>
        </template>
      </div>

      <div class="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-border">
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="btn-secondary text-xs"
            data-testid="f111-btn-swap"
            @click="handleSwapDirection"
          >
            <ArrowLeftRight class="w-4 h-4" aria-hidden="true" />
            <span>{{ t('f111.swapBtn') }}</span>
          </button>
        </div>

        <button
          type="button"
          class="btn-primary text-xs"
          data-testid="f111-btn-execute"
          @click="runCodec()"
        >
          <Play class="w-4 h-4" aria-hidden="true" />
          <span>{{ t('tool.execute') }}</span>
        </button>
      </div>
    </template>

    <!-- Fallback binary download card when UTF-8 decoding detects raw binary bytes -->
    <div
      v-if="fallbackBinaryBytes"
      data-testid="f111-fallback-binary-card"
      class="panel-card p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
    >
      <div class="space-y-1">
        <p class="text-xs font-semibold text-text">{{ t('f111.hexPreviewLabel') }}</p>
        <p class="text-xs font-mono text-muted break-all">{{ fallbackBinaryBytes.hexPreview }}</p>
      </div>
      <button
        type="button"
        class="btn-primary text-xs shrink-0"
        data-testid="f111-btn-download-fallback-bin"
        @click="handleDownloadBinary(fallbackBinaryBytes.bytes)"
      >
        <Download class="w-4 h-4" aria-hidden="true" />
        <span>{{ t('f111.downloadBinaryBtn', { name: outputFileName }) }}</span>
      </button>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <!-- Input Panel -->
      <section class="panel-card p-5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-text">
            {{ direction === 'encode' ? t('f111.inputEncodeLabel') : t('f111.inputDecodeLabel') }}
          </h2>
        </div>

        <FileDrop
          v-if="!loadedBinaryFile || direction === 'decode'"
          :key="direction"
          compact
          :title="direction === 'encode' ? t('f111.dropBinary') : t('f111.dropBase64')"
          :hint="direction === 'encode' ? t('f111.dropBinaryHint') : t('f111.dropBase64Hint')"
          :accept="direction === 'encode' ? '' : '.b64,.base64,.txt,text/plain'"
          test-id="f111-file"
          @files="direction === 'encode' ? encodeFile($event[0]!) : decodeFile($event[0]!)"
        />

        <div
          v-if="direction === 'encode' && loadedBinaryFile"
          data-testid="f111-loaded-file-badge"
          class="p-4 rounded-brand border border-border bg-background flex items-center justify-between gap-3"
        >
          <div class="flex items-center gap-2.5 text-xs text-text">
            <FileArchive class="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
            <span class="font-medium break-all">
              {{
                t('f111.fileLoadedBadge', {
                  name: loadedBinaryFile.name,
                  size: formatBytes(loadedBinaryFile.bytes.byteLength),
                })
              }}
            </span>
          </div>
          <button
            type="button"
            class="btn-secondary text-xs shrink-0"
            data-testid="f111-btn-clear-file"
            @click="clearLoadedFile"
          >
            <X class="w-3.5 h-3.5" aria-hidden="true" />
            <span>{{ t('f111.clearFileBtn') }}</span>
          </button>
        </div>

        <CodeEditorPanel
          v-else
          v-model="inputText"
          language="plaintext"
          :enable-monaco-toggle="false"
          :rows="14"
          :placeholder="
            direction === 'encode'
              ? t('f111.inputEncodePlaceholder')
              : t('f111.inputDecodePlaceholder')
          "
          :aria-label="
            direction === 'encode' ? t('f111.inputEncodeLabel') : t('f111.inputDecodeLabel')
          "
          test-id="f111-input-textarea"
        />
      </section>

      <!-- Output Panel (strictly plain text / textarea — never renders decoded HTML) -->
      <section class="panel-card p-5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-text">
            {{ direction === 'encode' ? t('f111.outputEncodeLabel') : t('f111.outputDecodeLabel') }}
          </h2>
        </div>

        <div
          v-if="recovered"
          data-testid="f111-binary-output-card"
          class="p-4 rounded-brand border border-border bg-background space-y-3"
        >
          <div class="space-y-1">
            <h3 class="text-sm font-semibold text-text">{{ t('f111.binarySummaryTitle') }}</h3>
            <p class="text-xs text-muted">
              {{
                t('f111.binarySummaryStats', {
                  size: formatBytes(recovered.outputByteLength),
                  bytes: recovered.outputByteLength,
                  utf8: recovered.isUtf8Valid ? t('f111.yes') : t('f111.no'),
                })
              }}
            </p>
          </div>

          <img
            v-if="imageUrl"
            :src="imageUrl"
            :alt="t('f111.previewAlt', { name: outputFileName })"
            class="max-w-full max-h-[70vh] mx-auto rounded-brand border border-border object-contain"
            data-testid="f111-image"
          />

          <div v-else-if="recoveredPdf.length === 0" class="space-y-1">
            <p class="text-xs font-medium text-text">{{ t('f111.hexPreviewLabel') }}</p>
            <p class="text-xs font-mono text-muted p-2.5 rounded-brand bg-surface border border-border break-all">
              {{ recovered.hexPreview }}
            </p>
          </div>

          <button
            type="button"
            class="btn-primary text-xs"
            data-testid="f111-btn-download-binary"
            @click="handleDownloadBinary(recovered.bytes)"
          >
            <Download class="w-4 h-4" aria-hidden="true" />
            <span>{{ t('f111.downloadBinaryBtn', { name: outputFileName }) }}</span>
          </button>
        </div>

        <CodeEditorPanel
          v-else
          :model-value="displayedOutputText"
          language="plaintext"
          :enable-monaco-toggle="false"
          readonly
          :rows="14"
          :placeholder="t('f111.outputPlaceholder')"
          :aria-label="
            direction === 'encode' ? t('f111.outputEncodeLabel') : t('f111.outputDecodeLabel')
          "
          test-id="f111-output-textarea"
        />

        <p v-if="outputText.length > MAX_TEXT_SHOWN" class="text-xs text-muted">{{ t('f111.clipped') }}</p>
        <p v-if="lastOutput" data-testid="f111-stats" class="text-xs text-muted font-mono">
          {{
            t('f111.statsLine', {
              inBytes: formatBytes(lastOutput.inputByteLength),
              outBytes: formatBytes(lastOutput.outputByteLength),
              variant: lastOutput.variant,
            })
          }}
        </p>
      </section>
    </div>

    <PdfViewer v-if="recoveredPdf.length > 0" :files="recoveredPdf" :download="false" />
  </ToolWorkspace>
</template>
