import { describe, expect, it } from 'vitest';
import { evaluateRegexSync } from './engine';
import { evaluateRegexInWorker } from './workerClient';

describe('F1-16 Regex Tester Engine & Anti-ReDoS Worker Guard', () => {
  it('extracts matches, indices, named/positional groups, and applies safe template replacement', () => {
    const res = evaluateRegexSync({
      pattern: '(?<codePrefix>[A-Z]{2})-(?<num>\\d+)',
      flags: 'g',
      text: 'Orden MX-105 y orden US-209',
      enableReplacement: true,
      replacementTemplate: '[$<num>/$1]',
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.dialect).toBe('ECMAScript (RegExp)');
    expect(res.data.matchCount).toBe(2);
    expect(res.data.matches[0]?.namedGroups).toEqual({ codePrefix: 'MX', num: '105' });
    expect(res.data.matches[0]?.index).toBe(6);
    expect(res.data.replacedText).toBe('Orden [105/MX] y orden [209/US]');
  });

  it('prevents infinite loops on zero-length global matches and reports invalid syntax/flags cleanly', () => {
    const zeroLen = evaluateRegexSync({
      pattern: '^',
      flags: 'gm',
      text: 'a\nb\nc',
      enableReplacement: false,
      replacementTemplate: '',
    });
    expect(zeroLen.ok).toBe(true);
    if (zeroLen.ok) {
      expect(zeroLen.data.matchCount).toBe(3);
    }

    const badSyntax = evaluateRegexSync({
      pattern: '([a-z+',
      flags: 'g',
      text: 'abc',
      enableReplacement: false,
      replacementTemplate: '',
    });
    expect(badSyntax.ok).toBe(false);
    if (!badSyntax.ok) expect(badSyntax.code).toBe('INVALID_REGEX_SYNTAX');

    const badFlag = evaluateRegexSync({
      pattern: 'abc',
      flags: 'gx',
      text: 'abc',
      enableReplacement: false,
      replacementTemplate: '',
    });
    expect(badFlag.ok).toBe(false);
    if (!badFlag.ok) expect(badFlag.code).toBe('INVALID_REGEX_FLAG');
  });

  it('terminates stalled Web Worker on timeout or user abort (anti-ReDoS protection)', async () => {
    let terminated = false;
    const stalledWorkerFactory = () => ({
      onmessage: null,
      onerror: null,
      postMessage() {
        // Simulates catastrophic backtracking worker hang
      },
      terminate() {
        terminated = true;
      },
    });

    const timeoutRes = await evaluateRegexInWorker(
      {
        pattern: '(a+)+$',
        flags: '',
        text: `${'a'.repeat(40)}!`,
        enableReplacement: false,
        replacementTemplate: '',
      },
      30,
      undefined,
      stalledWorkerFactory
    );

    expect(terminated).toBe(true);
    expect(timeoutRes.ok).toBe(false);
    if (!timeoutRes.ok) {
      expect(timeoutRes.code).toBe('REGEX_TIMEOUT');
    }
  });
});
