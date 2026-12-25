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
import { f218aTool, f218bTool, f218cTool } from '@/tools/f2-18-pdf-tools';
import { f219Tool } from '@/tools/f2-19-image-converter';
import { f220aTool, f220bTool, f220cTool } from '@/tools/f2-20-file-utilities';
import { f221Tool } from '@/tools/f2-21-file-hash';
import { f222aTool, f222bTool } from '@/tools/f2-22-password-keys';
import { f223Tool } from '@/tools/f2-23-transfer-calculator';
import { f224Tool } from '@/tools/f2-24-storage-calculator';
import { f225aTool, f225bTool, f225cTool, f225dTool } from '@/tools/f2-25-date-calculators';
import { f226Tool } from '@/tools/f2-26-advanced-concurrency';
import { f231aTool, f231bTool, f231cTool, f231dTool, f231eTool } from '@/tools/f2-31-pdf-to-office';
import { f232aTool, f232bTool, f232cTool, f232dTool } from '@/tools/f2-32-office-to-pdf';
import { f233aTool, f233bTool } from '@/tools/f2-33-pdf-base64';
import { f236aTool, f236bTool } from '@/tools/f2-36-qr';
import { f237aTool, f237bTool, f237cTool } from '@/tools/f2-37-pdf-marks';
import { f238Tool } from '@/tools/f2-38-cfdi';
import { f239aTool, f239bTool, f239cTool } from '@/tools/f2-39-daily-math';

export const phase2Tools: SchemaTool[] = [
  f201Tool, f202Tool, f203aTool, f203bTool, f204Tool,
  f205aTool, f205bTool, f205cTool, f205dTool,
  f206aTool, f206bTool, f206cTool, f207aTool, f207bTool,
  f208aTool, f208bTool, f209aTool, f209bTool,
  f210aTool, f210bTool, f211Tool, f212Tool, f213Tool, f214aTool, f214bTool, f215Tool,
  f216aTool, f216bTool, f216cTool, f217aTool, f217bTool,
  f218aTool, f218bTool, f218cTool, f219Tool, f220aTool, f220bTool, f220cTool, f221Tool,
  f222aTool, f222bTool, f223Tool, f224Tool, f225aTool, f225bTool, f225cTool, f225dTool, f226Tool,
  f231aTool, f231bTool, f231cTool, f231dTool, f231eTool, f232aTool, f232bTool, f232cTool, f232dTool,
  f233aTool, f233bTool, f236aTool, f236bTool, f237aTool, f237bTool, f237cTool, f238Tool, f239aTool, f239bTool, f239cTool,
];
