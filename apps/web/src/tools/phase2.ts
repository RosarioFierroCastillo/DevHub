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
import { f210aTool, f210bTool } from '@/tools/f2-10-model-generators';
import { f211Tool } from '@/tools/f2-11-mock-data';
import { f212Tool } from '@/tools/f2-12-jwt-decoder';
import { f213Tool } from '@/tools/f2-13-cron-builder';
import { f214aTool, f214bTool } from '@/tools/f2-14-escape-minify';
import { f215Tool } from '@/tools/f2-15-curl-generator';
import { f216aTool, f216bTool, f216cTool } from '@/tools/f2-16-network-local';
import { f217aTool, f217bTool } from '@/tools/f2-17-http-commands';

export const phase2Tools: SchemaTool[] = [
  f201Tool, f202Tool, f203aTool, f203bTool, f204Tool,
  f205aTool, f205bTool, f205cTool, f205dTool,
  f206aTool, f206bTool, f206cTool, f207aTool, f207bTool,
  f208aTool, f208bTool, f209aTool, f209bTool,
  f210aTool, f210bTool, f211Tool, f212Tool, f213Tool, f214aTool, f214bTool, f215Tool,
  f216aTool, f216bTool, f216cTool, f217aTool, f217bTool,
];
