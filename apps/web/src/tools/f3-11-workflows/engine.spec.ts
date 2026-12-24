// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ES } from '@/core/schema/schemaTool';
import { checkContracts, defaultOptions, exportRecipe, importRecipe, MAX_STEPS, runWorkflow, type RecipeStep } from './engine';
import { findStep, STEPS, type DataKind } from './steps';

const live = new AbortController().signal;
const step = (id: string, options: Record<string, string> = {}): RecipeStep => ({ id, options });
const SAMPLE: Record<DataKind, string> = { text: 'a@x.test\nb 1', json: '[{"a":1}]', xml: '<a><b>1</b></a>', sql: 'select 1', base64: 'aG9sYQ==' };
/** Checks that an output really has the declared kind */
const VALID: Record<DataKind, (s: string) => boolean> = {
  text: () => true, json: (s) => JSON.parse(s) !== undefined, xml: (s) => s.trim().startsWith('<'), sql: (s) => /IN|INSERT|SELECT/i.test(s), base64: (s) => /^[A-Za-z0-9+/=]+$/.test(s),
};

describe('F3-11 workflows', () => {
  it('every step honours its contract for each kind it accepts', async () => {
    expect(new Set(STEPS.map((s) => s.id)).size).toBe(STEPS.length);
    for (const s of STEPS) {
      const kinds = (s.accepts === 'any' ? (Object.keys(SAMPLE) as DataKind[]) : s.accepts).filter((k) => k !== 'text');
      const inputs = kinds.length ? kinds.map((k) => SAMPLE[k]) : [SAMPLE.text];
      for (const text of s.id === 'extract' ? [SAMPLE.text] : inputs) {
        const r = await s.run(text, { ...defaultOptions(s), ...(s.id === 'replace' ? { find: 'a' } : {}) }, ES);
        expect(r.ok, `${s.id}: ${r.ok ? '' : r.message}`).toBe(true);
        expect(r.ok && VALID[s.produces](r.data), s.id).toBe(true);
      }
    }
  });
  it('chains steps, keeps intermediate results and is reproducible', async () => {
    const recipe = [step('case', { to: 'lower' }), step('extract', { kind: 'email' }), step('sort-lines'), step('sql-in', { column: 'Correo' })];
    const [a, b] = [await runWorkflow('z@x.test A@x.test Z@X.test', recipe, live), await runWorkflow('z@x.test A@x.test Z@X.test', recipe, live)];
    expect(a).toEqual(b);
    if (!a.ok) throw new Error(a.message);
    expect(a.data.outcomes.map((o) => o.kind)).toEqual(['text', 'text', 'text', 'sql']);
    expect(a.data.outcomes[2]!.text).toBe('a@x.test\nz@x.test');
    expect(a.data.outcomes[3]!.text).toContain("'a@x.test'");
  });
  it('finds incompatible steps before running', async () => {
    const recipe = [step('sql-in'), step('json-format')];
    expect(checkContracts(recipe)).toMatchObject({ step: 1 });
    expect(await runWorkflow('a', recipe, live)).toMatchObject({ data: { outcomes: [], failure: { step: 1 } } });
  });
  it('stops at the failing step and keeps earlier results', async () => {
    expect(await runWorkflow('hola', [step('case'), step('json-format'), step('case')], live)).toMatchObject({ data: { outcomes: [{ text: 'HOLA' }], failure: { step: 1 } } });
  });
  it('can be cancelled and enforces limits', async () => {
    const c = new AbortController();
    const running = runWorkflow('a', Array.from({ length: 5 }, () => step('case')), c.signal);
    c.abort();
    expect(await running).toMatchObject({ code: 'CANCELLED' });
    expect(await runWorkflow('a', Array.from({ length: MAX_STEPS + 1 }, () => step('case')), live)).toMatchObject({ code: 'LIMIT' });
    expect(await runWorkflow('a'.repeat(3 * 1024 * 1024), [step('case')], live)).toMatchObject({ data: { failure: { step: 0 } } });
    expect((await runWorkflow('', [step('case')], live)).ok).toBe(false);
  });
  it('round-trips recipes without input data', () => {
    const steps = [step('replace', { find: 'a', with: 'b' }), step('base64-encode')];
    const text = exportRecipe('Mi flujo', steps);
    expect(importRecipe(text)).toMatchObject({ data: { name: 'Mi flujo', steps } });
    expect(Object.keys(JSON.parse(text) as object)).toEqual(['format', 'version', 'name', 'steps']);
  });
  it('rejects unknown, altered and hostile recipes', () => {
    const base = { format: 'workflow-recipe', version: 1, name: '', steps: [{ id: 'case', options: {} }] };
    expect(importRecipe(JSON.stringify(base)).ok).toBe(true);
    for (const bad of [null, { ...base, version: 2 }, { ...base, steps: [] }, { ...base, steps: [{ id: 'eval' }] }, { ...base, steps: [null] }, { ...base, steps: [{ id: 'case', options: { to: 'x' } }] }, { ...base, steps: [{ id: 'case', options: { otro: 'x' } }] }, { ...base, steps: [{ id: 'replace', options: { find: 1 } }] }, { ...base, steps: Array(30).fill({ id: 'case' }) }]) {
      expect(importRecipe(JSON.stringify(bad)).ok, JSON.stringify(bad)).toBe(false);
    }
    expect(importRecipe('{').ok).toBe(false);
    expect(findStep('constructor')).toBeUndefined();
    expect(importRecipe('{"format":"workflow-recipe","version":1,"steps":[{"id":"case","options":{"__proto__":"x"}}]}').ok).toBe(false);
  });
});
