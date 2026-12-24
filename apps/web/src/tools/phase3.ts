import type { SchemaTool } from '@/core/schema/schemaTool';
import { f305Tool } from '@/tools/f3-05-certificates';
import { f306Tool } from '@/tools/f3-06-pdf-compressor';
import { f307aTool, f307bTool } from '@/tools/f3-07-anonymizer';
import { f308Tool } from '@/tools/f3-08-file-encryption';
import { f309Tool } from '@/tools/f3-09-error-analyzer';
import { f310Tool } from '@/tools/f3-10-command-builder';
import { f312Tool } from '@/tools/f3-12-format-detector';

export const phase3Tools: SchemaTool[] = [f305Tool, f306Tool, f307aTool, f307bTool, f308Tool, f309Tool, f310Tool, f312Tool];
