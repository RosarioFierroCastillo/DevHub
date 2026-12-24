import { ok, type ToolResult } from '@/core/contracts';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { guardText, splitLines } from '@/tools/f2-05-text-operations/engine';
import { ERROR_RULES, type ErrorArea, type ErrorRule } from './catalog';

export interface ErrorMatch {
  rule: ErrorRule;
  line: number;
  count: number;
  evidence: string;
}

/** Rules run in catalog order. Results: higher priority first, then first appearance. */
export function analyzeErrors(text: string, area: ErrorArea | 'all', tr: Tr = ES): ToolResult<ErrorMatch[]> {
  const bad = guardText(text, tr);
  if (bad) return bad;
  const found = new Map<string, ErrorMatch>();
  const rules = ERROR_RULES.filter((r) => area === 'all' || r.area === area);
  splitLines(text).forEach((full, i) => {
    const line = full.slice(0, 2000);
    for (const rule of rules) {
      const m = rule.pattern.exec(line);
      if (!m) continue;
      const known = found.get(rule.id);
      if (known) known.count++;
      else found.set(rule.id, { rule, line: i + 1, count: 1, evidence: line.trim().slice(0, 200) });
    }
  });
  const matches = [...found.values()].sort((a, b) => b.rule.priority - a.rule.priority || a.line - b.line);
  return ok(matches, matches.length === 0
    ? [tr('No identificado: ninguna regla del catálogo coincide. No significa que no haya un error.', 'Not identified: no catalog rule matches. This does not mean there is no error.')]
    : [tr('Son causas posibles, no un diagnóstico definitivo. Confírmalas con los pasos indicados.', 'These are possible causes, not a definitive diagnosis. Confirm them with the listed steps.')]);
}
