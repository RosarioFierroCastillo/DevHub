import type { SchemaTool } from '@/core/schema/schemaTool';
import { f201Tool } from '@/tools/f2-01-sql-structure-diff';
import { f202Tool } from '@/tools/f2-02-temp-tables';
import { f203aTool, f203bTool } from '@/tools/f2-03-sql-dates-where';
import { f204Tool } from '@/tools/f2-04-json-to-sql';
import { f205aTool, f205bTool, f205cTool, f205dTool } from '@/tools/f2-05-text-operations';
import { f206aTool, f206bTool, f206cTool } from '@/tools/f2-06-text-patterns';
import { f207aTool, f207bTool } from '@/tools/f2-07-naming-sequences';
import { f208aTool, f208bTool } from '@/tools/f2-08-json-viewer-xml';
import { f209aTool, f209bTool } from '@/tools/f2-09-excel-export';

export const phase2Tools: SchemaTool[] = [
  f201Tool, f202Tool, f203aTool, f203bTool, f204Tool,
  f205aTool, f205bTool, f205cTool, f205dTool,
  f206aTool, f206bTool, f206cTool, f207aTool, f207bTool,
  f208aTool, f208bTool, f209aTool, f209bTool,
];
