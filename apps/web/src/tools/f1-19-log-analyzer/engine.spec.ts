import { describe, expect, it } from 'vitest';
import { analyzeLogs } from './engine';
import { F119_SAMPLE_LOGS } from './samples';

describe('F1-19 Log Analyzer Engine', () => {
  it('parses ISO, JSONL, and HTTP access logs while preserving unrecognized stack-trace lines intact', () => {
    const res = analyzeLogs(F119_SAMPLE_LOGS);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.totalLines).toBe(7);
    expect(res.data.recognizedLines).toBe(6);
    expect(res.data.unrecognizedLines).toBe(1);
    expect(res.data.countsByLevel.ERROR).toBe(3); // ISO ERROR + JSONL error + HTTP 503
    expect(res.data.countsByLevel.WARN).toBe(1);
    expect(res.data.countsByLevel.INFO).toBe(2);
    expect(res.data.countsByLevel.UNKNOWN).toBe(1);

    // Groups the two OrderWorker batch timeout errors into 1 normalized signature (count = 2)
    const timeoutGroup = res.data.groupedMessages.find((g) =>
      g.signature.includes('Timeout al procesar lote <N>')
    );
    expect(timeoutGroup?.count).toBe(2);
  });

  it('filters deterministically by level and message substring', () => {
    const res = analyzeLogs(F119_SAMPLE_LOGS, {
      levels: ['ERROR'],
      messageQuery: '8812',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.filteredEntries).toHaveLength(1);
    expect(res.data.filteredEntries[0]?.lineNumber).toBe(3);
  });
});
