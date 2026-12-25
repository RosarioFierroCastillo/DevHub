import type { SchemaTool } from '@/core/schema/schemaTool';
import { f301Tool } from '@/tools/f3-01-public-ip';
import { f302Tool } from '@/tools/f3-02-dns-lookup';
import { f303Tool } from '@/tools/f3-03-site-checker';
import { f304Tool } from '@/tools/f3-04-tls-checker';
import { f305Tool } from '@/tools/f3-05-certificates';
import { f306Tool } from '@/tools/f3-06-pdf-compressor';
import { f307aTool, f307bTool } from '@/tools/f3-07-anonymizer';
import { f308Tool } from '@/tools/f3-08-file-encryption';
import { f309Tool } from '@/tools/f3-09-error-analyzer';
import { f310Tool } from '@/tools/f3-10-command-builder';
import { f312Tool } from '@/tools/f3-12-format-detector';
import { f313Tool } from '@/tools/f3-13-test-cases';
import { f314Tool } from '@/tools/f3-14-document-templates';
import { f315Tool } from '@/tools/f3-15-document-compare';
import { f316aTool, f316bTool } from '@/tools/f3-16-prioritization';
import { f317aTool, f317bTool } from '@/tools/f3-17-markdown-diagrams';

export const phase3Tools: SchemaTool[] = [f301Tool, f302Tool, f303Tool, f304Tool, f305Tool, f306Tool, f307aTool, f307bTool, f308Tool, f309Tool, f310Tool, f312Tool, f313Tool, f314Tool, f315Tool, f316aTool, f316bTool, f317aTool, f317bTool];
