import type { Component } from 'vue';
import { Hash, LayoutGrid, Lock, Merge, Minimize2, Pencil, ReceiptText, Scissors, Signature, Stamp } from '@lucide/vue';

export type FileKind = 'pdf' | 'word' | 'excel' | 'powerpoint' | 'image' | 'text' | 'code';
export interface FileArt {
  /** One file, or the original followed by what it becomes */
  files: [FileKind] | [FileKind, FileKind];
  /** What the tool does to a single file */
  action?: Component;
}

/** Tools about well-known kinds of file show the file itself instead of a line icon */
export const FILE_ART: Record<string, FileArt> = {
  'F1-11': { files: ['code'] },
  'F2-09A': { files: ['excel'] },
  'F2-09B': { files: ['excel'] },
  'F2-18A': { files: ['pdf'], action: Merge },
  'F2-18B': { files: ['pdf'], action: Scissors },
  'F2-18C': { files: ['image', 'pdf'] },
  'F2-28': { files: ['pdf'], action: Pencil },
  'F2-31A': { files: ['pdf', 'word'] },
  'F2-31B': { files: ['pdf', 'excel'] },
  'F2-31C': { files: ['pdf', 'powerpoint'] },
  'F2-31D': { files: ['pdf', 'image'] },
  'F2-31E': { files: ['pdf', 'text'] },
  'F2-32A': { files: ['word', 'pdf'] },
  'F2-32B': { files: ['excel', 'pdf'] },
  'F2-32C': { files: ['powerpoint', 'pdf'] },
  'F2-32D': { files: ['text', 'pdf'] },
  'F2-33A': { files: ['pdf', 'code'] },
  'F2-33B': { files: ['code', 'pdf'] },
  'F2-34': { files: ['pdf'], action: LayoutGrid },
  'F2-35': { files: ['pdf'], action: Signature },
  'F2-37A': { files: ['pdf'], action: Stamp },
  'F2-37B': { files: ['pdf'], action: Hash },
  'F2-37C': { files: ['pdf'], action: Lock },
  'F2-38': { files: ['excel'], action: ReceiptText },
  'F3-06': { files: ['pdf'], action: Minimize2 },
};
