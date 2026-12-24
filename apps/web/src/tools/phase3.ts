import type { SchemaTool } from '@/core/schema/schemaTool';
import { f305Tool } from '@/tools/f3-05-certificates';
import { f306Tool } from '@/tools/f3-06-pdf-compressor';
import { f307aTool, f307bTool } from '@/tools/f3-07-anonymizer';
import { f308Tool } from '@/tools/f3-08-file-encryption';

export const phase3Tools: SchemaTool[] = [f305Tool, f306Tool, f307aTool, f307bTool, f308Tool];
