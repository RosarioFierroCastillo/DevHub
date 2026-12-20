import { describe, expect, it } from 'vitest';
import {
  createDefaultCommandInput,
  escapePowerShellLiteral,
  generateCommand,
  type CommandGeneratorInput,
} from './engine';

describe('F1-18 Command Generator Engine', () => {
  it('generates all 7 templates deterministically for both PowerShell and CMD', () => {
    const templates = [
      'network-info',
      'connectivity-test',
      'active-ports',
      'find-files',
      'search-text',
      'file-hash',
      'robocopy-sync',
    ] as const;

    for (const shell of ['powershell', 'cmd'] as const) {
      for (const templateId of templates) {
        const input: CommandGeneratorInput = {
          ...createDefaultCommandInput(),
          shell,
          templateId,
          locale: 'en',
        };
        const res = generateCommand(input);
        expect(res.ok).toBe(true);
        if (res.ok) {
          expect(res.data.command.length).toBeGreaterThan(3);
          expect(res.data.explanations.length).toBeGreaterThan(0);
          expect(res.data.safetyNotes.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('escapes single quotes in PowerShell literals safely without allowing $(...) expansion', () => {
    expect(escapePowerShellLiteral("O'Reilly $(whoami)")).toBe("'O''Reilly $(whoami)'");

    const input = createDefaultCommandInput();
    input.shell = 'powershell';
    input.templateId = 'search-text';
    input.searchText.searchText = "User's $(Stop-Computer) $env:SECRET";

    const res = generateCommand(input);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.command).toContain("-Pattern 'User''s $(Stop-Computer) $env:SECRET'");
      expect(res.data.command).toContain('-SimpleMatch');
    }
  });

  it('rejects CMD command-chaining and expansion metacharacters (&, |, <, >, ^, %)', () => {
    const dangerousPayloads = [
      'timeout & calc.exe',
      'err | whoami',
      'err > C:\\pwn.txt',
      'err < C:\\in.txt',
      'err ^& dir',
      '%USERNAME%',
      'bad"quote',
    ];

    for (const payload of dangerousPayloads) {
      const input = createDefaultCommandInput();
      input.shell = 'cmd';
      input.templateId = 'search-text';
      input.searchText.searchText = payload;

      const res = generateCommand(input);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.code).toBe('CMD_METACHAR_FORBIDDEN');
      }
    }
  });

  it('rejects newlines and control characters in any parameter', () => {
    const input = createDefaultCommandInput();
    input.templateId = 'file-hash';
    input.fileHash.filePath = 'C:\\Releases\\app.zip\r\ndel /q C:\\*';

    const res = generateCommand(input);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('CONTROL_CHAR_FORBIDDEN');
    }
  });

  it('rejects UNC paths, credential flags, passwords, and destructive robocopy flags', () => {
    const uncInput = createDefaultCommandInput();
    uncInput.templateId = 'robocopy-sync';
    uncInput.robocopySync.source = '\\\\fileserver\\share\\data';
    const uncRes = generateCommand(uncInput);
    expect(uncRes.ok).toBe(false);
    if (!uncRes.ok) {
      expect(uncRes.code).toBe('UNC_PATH_FORBIDDEN');
    }

    const credInput = createDefaultCommandInput();
    credInput.templateId = 'search-text';
    credInput.searchText.searchText = '/USER:admin';
    const credRes = generateCommand(credInput);
    expect(credRes.ok).toBe(false);
    if (!credRes.ok) {
      expect(credRes.code).toBe('CREDENTIALS_FORBIDDEN');
    }

    const destructiveInput = createDefaultCommandInput();
    destructiveInput.templateId = 'search-text';
    destructiveInput.searchText.searchText = 'robocopy /MIR';
    const destRes = generateCommand(destructiveInput);
    expect(destRes.ok).toBe(false);
    if (!destRes.ok) {
      expect(destRes.code).toBe('DESTRUCTIVE_FLAG_FORBIDDEN');
    }
  });

  it('defaults Robocopy to safe dry-run (/L) and never emits /MIR or /PURGE', () => {
    const input = createDefaultCommandInput();
    input.templateId = 'robocopy-sync';
    expect(input.robocopySync.listOnlyDryRun).toBe(true);

    const dryRes = generateCommand(input);
    expect(dryRes.ok).toBe(true);
    if (dryRes.ok) {
      expect(dryRes.data.command).toContain(' /L ');
      expect(dryRes.data.command).not.toMatch(/\/MIR\b/i);
      expect(dryRes.data.command).not.toMatch(/\/PURGE\b/i);
      expect(dryRes.data.isReadOnlyDiagnostic).toBe(true);
    }

    // Disabling dry-run emits a clear warning while still omitting /MIR and /PURGE
    input.robocopySync.listOnlyDryRun = false;
    const writeRes = generateCommand(input);
    expect(writeRes.ok).toBe(true);
    if (writeRes.ok) {
      expect(writeRes.data.command).not.toContain(' /L ');
      expect(writeRes.data.command).not.toMatch(/\/MIR\b/i);
      expect(writeRes.data.command).not.toMatch(/\/PURGE\b/i);
      expect(writeRes.data.isReadOnlyDiagnostic).toBe(false);
      expect(writeRes.warnings.length).toBeGreaterThan(0);
    }
  });

  it('validates hostname and TCP port boundaries strictly', () => {
    const badHost = createDefaultCommandInput();
    badHost.templateId = 'connectivity-test';
    badHost.connectivityTest.targetHost = '-ExecutionPolicy Bypass';
    const hostRes = generateCommand(badHost);
    expect(hostRes.ok).toBe(false);

    const badPort = createDefaultCommandInput();
    badPort.templateId = 'connectivity-test';
    badPort.connectivityTest.port = 70000;
    const portRes = generateCommand(badPort);
    expect(portRes.ok).toBe(false);
    if (!portRes.ok) {
      expect(portRes.code).toBe('INVALID_PORT');
    }
  });
});
