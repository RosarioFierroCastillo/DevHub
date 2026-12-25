<script setup lang="ts">
import { useId } from 'vue';
import type { FileKind } from './fileIcons';

/** Own drawings of each kind of file: they do not copy the logos of any product */
defineProps<{ kind: FileKind }>();
const id = useId();
</script>

<template>
  <svg viewBox="0 0 48 56" fill="none" class="file-icon" :style="{ '--kind': `var(--file-${kind})` }" aria-hidden="true">
    <defs>
      <linearGradient :id="`${id}-page`" x1="0" y1="0" x2="0.4" y2="1">
        <stop offset="0" class="paper-light" />
        <stop offset="1" class="paper-dark" />
      </linearGradient>
      <linearGradient :id="`${id}-badge`" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" class="badge-light" />
        <stop offset="1" class="badge-dark" />
      </linearGradient>
    </defs>

    <path class="shade" d="M14 4h19l12 12v35a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4Z" />
    <path :fill="`url(#${id}-page)`" class="edge" d="M13 2h19l12 12v35a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4Z" />

    <!-- What each kind of file has inside -->
    <g v-if="kind === 'excel'" class="soft-line">
      <path d="M15 19h23v28H15zM15 26h23M15 33h23M15 40h23M22.7 19v28M30.4 19v28" />
    </g>
    <template v-else-if="kind === 'powerpoint'">
      <circle class="soft" cx="30" cy="25" r="8.5" />
      <path class="solid" d="M31.5 23.5V15a8.5 8.5 0 0 1 8.5 8.5Z" />
      <path class="soft-line" d="M28 40h10M28 45h10" />
    </template>
    <template v-else-if="kind === 'image'">
      <path class="sky" d="M13 20h27v27H13z" />
      <circle class="sun" cx="33" cy="26.5" r="3.2" />
      <path class="soft" d="m21 47 11-13 8 9v4Z" />
      <path class="solid" d="m13 47v-6l8-10 13 16Z" />
    </template>
    <path v-else class="soft-line" :d="kind === 'word' ? 'M15 12h11M15 18h23M28 25h10M28 31h10M28 37h10M28 43h10' : 'M15 12h11M15 18h23M15 24h23M15 48h23'" />

    <path class="fold-shade" d="M32 14h12l1 7-13-7Z" />
    <path class="fold" d="M32 2v8a4 4 0 0 0 4 4h8Z" />

    <!-- The badge that names it. The letters are drawn, so they look the same with any font -->
    <template v-if="kind === 'pdf' || kind === 'text' || kind === 'code'">
      <rect class="badge" :fill="`url(#${id}-badge)`" x="2" y="28" width="38" height="16" rx="3" />
      <path v-if="kind === 'pdf'" class="letter" d="M8.5 40.5v-9h3a2.8 2.8 0 0 1 0 5.6h-3M18.5 31.5v9h1.8a4 4 0 0 0 4-4v-1a4 4 0 0 0-4-4ZM34.5 31.5h-5v9M29.5 36.2h4" />
      <path v-else-if="kind === 'code'" class="letter" d="M8 40.5v-9h3.2a2.2 2.2 0 0 1 0 4.4H8h3.6a2.3 2.3 0 0 1 0 4.6ZM23.6 31.7c-3.2.5-5 3-5 6.1a2.7 2.7 0 1 0 2.7-2.8 2.7 2.7 0 0 0-2.7 2.8M33.6 40.5v-9l-5 6.4h6.9" />
      <path v-else class="letter" d="M7 31.5h7M10.5 31.5v9M18 31.5l6 9M24 31.5l-6 9M28 31.5h7M31.5 31.5v9" />
    </template>
    <template v-else-if="kind !== 'image'">
      <rect class="badge" :fill="`url(#${id}-badge)`" x="2" y="24" width="23" height="23" rx="3.5" />
      <path v-if="kind === 'word'" class="letter big" d="m7 30 3 11 3.5-9.5L17 41l3-11" />
      <path v-else-if="kind === 'excel'" class="letter big" d="m9 30 9 11M18 30 9 41" />
      <path v-else class="letter big" d="M10 41.5V30h4.2a3.6 3.6 0 0 1 0 7.2H10" />
    </template>
  </svg>
</template>

<style scoped>
.file-icon {
  overflow: visible;
}
.shade {
  fill: black;
  opacity: 0.22;
}
.paper-light {
  stop-color: white;
}
.paper-dark {
  stop-color: color-mix(in srgb, var(--kind) 14%, white);
}
.edge {
  stroke: color-mix(in srgb, var(--kind) 35%, white);
  stroke-width: 0.75;
}
.badge-light {
  stop-color: color-mix(in srgb, var(--kind) 86%, white);
}
.badge-dark {
  stop-color: color-mix(in srgb, var(--kind) 88%, black);
}
.badge {
  stroke: white;
  stroke-width: 1.25;
}
.fold {
  fill: color-mix(in srgb, var(--kind) 45%, white);
}
.fold-shade {
  fill: black;
  opacity: 0.1;
}
.soft-line {
  stroke: color-mix(in srgb, var(--kind) 45%, white);
  stroke-width: 1.75;
  stroke-linecap: round;
}
.soft {
  fill: color-mix(in srgb, var(--kind) 50%, white);
}
.solid {
  fill: var(--kind);
}
.sky {
  fill: color-mix(in srgb, var(--kind) 20%, white);
}
.sun {
  fill: var(--file-sun);
}
.letter {
  stroke: white;
  stroke-width: 2.1;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.big {
  stroke-width: 2.8;
}
</style>
