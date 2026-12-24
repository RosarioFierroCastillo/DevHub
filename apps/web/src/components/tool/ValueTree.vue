<script setup lang="ts">
import type { TreeNode } from '@/core/schema/schemaTool';

defineProps<{ node: TreeNode; depth?: number }>();
</script>

<template>
  <details v-if="node.children" :open="(depth ?? 0) < 2" class="font-mono text-xs">
    <summary class="cursor-pointer py-0.5 text-text">
      <span class="font-semibold">{{ node.label }}</span>
      <span class="text-muted"> {{ node.type }} ({{ node.children.length }})</span>
    </summary>
    <div class="pl-4 border-l border-border ml-1">
      <ValueTree
        v-for="(child, i) in node.children"
        :key="i"
        :node="child"
        :depth="(depth ?? 0) + 1"
      />
    </div>
  </details>
  <p v-else class="font-mono text-xs py-0.5 break-all">
    <span class="font-semibold text-text">{{ node.label }}:</span>
    <span class="text-accent">{{ node.value }}</span>
    <span class="text-muted"> {{ node.type }}</span>
  </p>
</template>
