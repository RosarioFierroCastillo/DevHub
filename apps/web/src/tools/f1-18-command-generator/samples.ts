import type { CommandGeneratorInput, CommandTemplateId } from './engine';
import { createDefaultCommandInput } from './engine';

export interface CommandSamplePreset {
  id: string;
  templateId: CommandTemplateId;
  labelKey: string;
  build: () => CommandGeneratorInput;
}

export const COMMAND_SAMPLES: ReadonlyArray<CommandSamplePreset> = [
  {
    id: 'sample-tcp-port',
    templateId: 'connectivity-test',
    labelKey: 'f118.sample.tcpPort',
    build: () => ({
      ...createDefaultCommandInput(),
      shell: 'powershell',
      templateId: 'connectivity-test',
      connectivityTest: {
        targetHost: '192.0.2.45',
        port: 5432,
        dnsOnly: false,
        pingCount: 4,
      },
    }),
  },
  {
    id: 'sample-robocopy-dryrun',
    templateId: 'robocopy-sync',
    labelKey: 'f118.sample.robocopyDryRun',
    build: () => ({
      ...createDefaultCommandInput(),
      shell: 'cmd',
      templateId: 'robocopy-sync',
      robocopySync: {
        source: 'C:\\Exports\\Batch_2026_12',
        destination: 'D:\\Archive\\Batch_2026_12',
        fileMask: '*.csv',
        includeSubdirs: true,
        listOnlyDryRun: true,
        restartable: true,
        retries: 2,
        waitSeconds: 5,
        logPath: 'C:\\Logs\\robocopy-dryrun.log',
      },
    }),
  },
  {
    id: 'sample-search-logs',
    templateId: 'search-text',
    labelKey: 'f118.sample.searchLogs',
    build: () => ({
      ...createDefaultCommandInput(),
      shell: 'powershell',
      templateId: 'search-text',
      searchText: {
        targetPath: 'C:\\Logs\\Gateway',
        filePattern: '*.log',
        searchText: '[ERROR] Timeout contacting 192.0.2.10',
        caseSensitive: false,
        recursive: true,
      },
    }),
  },
];
