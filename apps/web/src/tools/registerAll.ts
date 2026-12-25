import { registerTool } from '@/tools/registry';
import { phase2Tools } from '@/tools/phase2';
import { phase3Tools } from '@/tools/phase3';
import { f227Tool } from '@/tools/f2-27-offline-app';
import { f228Tool } from '@/tools/f2-28-pdf-editor';
import { f234Tool } from '@/tools/f2-34-pdf-pages';
import { f235Tool } from '@/tools/f2-35-pdf-sign';
import { f229Tool } from '@/tools/f2-29-audio-extract';
import { f230Tool } from '@/tools/f2-30-audio-merge';
import { f311Tool } from '@/tools/f3-11-workflows';
import { f101Tool } from '@/tools/f1-01-sql-in-generator';
import { f102Tool } from '@/tools/f1-02-list-comparator';
import { f103Tool } from '@/tools/f1-03-duplicate-remover';
import { f104Tool } from '@/tools/f1-04-text-diff';
import { f105Tool } from '@/tools/f1-05-excel-to-sql-insert';
import { f106Tool } from '@/tools/f1-06-excel-to-sql-update';
import { f107Tool } from '@/tools/f1-07-json-formatter';
import { f108Tool } from '@/tools/f1-08-json-to-csharp';
import { f109Tool } from '@/tools/f1-09-sql-formatter';
import { f110Tool } from '@/tools/f1-10-xml-formatter';
import { f111Tool } from '@/tools/f1-11-base64-codec';
import { f112Tool } from '@/tools/f1-12-throughput-calculator';
import { f113Tool } from '@/tools/f1-13-guid-generator';
import { f114Tool } from '@/tools/f1-14-password-generator';
import { f115Tool } from '@/tools/f1-15-timezone-converter';
import { f116Tool } from '@/tools/f1-16-regex-tester';
import { f117Tool } from '@/tools/f1-17-table-comparator';
import { f118Tool } from '@/tools/f1-18-command-generator';
import { f119Tool } from '@/tools/f1-19-log-analyzer';
import { f120Tool } from '@/tools/f1-20-csv-repairer';

/**
 * Registers every built utility. Visibility is still gated by features.maxEnabledPhase.
 */
export function registerAllTools(): void {
  const phase1Tools = [
    f101Tool,
    f102Tool,
    f103Tool,
    f104Tool,
    f105Tool,
    f106Tool,
    f107Tool,
    f108Tool,
    f109Tool,
    f110Tool,
    f111Tool,
    f112Tool,
    f113Tool,
    f114Tool,
    f115Tool,
    f116Tool,
    f117Tool,
    f118Tool,
    f119Tool,
    f120Tool,
  ];

  for (const tool of [...phase1Tools, ...phase2Tools, f227Tool, f228Tool, f229Tool, f230Tool, f234Tool, f235Tool, ...phase3Tools, f311Tool]) {
    registerTool(tool);
  }
}
