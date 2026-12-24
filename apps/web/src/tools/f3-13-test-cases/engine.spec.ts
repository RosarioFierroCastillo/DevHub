// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { parseTabularText } from '@/core/tabular/tabularImporter';
import { buildTestCases, type CaseInput } from './engine';

const base: CaseInput = { feature: 'Login', title: 'Entrar como {rol}', prefix: 'CP', given: 'existe {rol}', when: 'abre la página\nescribe {clave}', then: 've {res}', data: 'rol,clave,res\nadmin,ok,panel\ninvitado,mal,"aviso, rojo"' };
const text = (i: Partial<CaseInput>, f: Parameters<typeof buildTestCases>[1]) => {
  const r = buildTestCases({ ...base, ...i }, f);
  if (!r.ok) throw new Error(r.message);
  return r.data.text;
};

describe('F3-13 test cases', () => {
  it('creates one case per row in Markdown', () => {
    const t = text({}, 'markdown');
    expect(t).toContain('## CP-001: Entrar como admin');
    expect(t).toContain('1. abre la página\n2. escribe mal');
    expect(t).toContain('- ve aviso, rojo');
  });
  it('writes valid Gherkin with an outline', () => {
    expect(text({}, 'gherkin')).toBe('# language: es\nCaracterística: Login\n\n  Esquema del escenario: Entrar como <rol>\n    Dado existe <rol>\n    Cuando abre la página\n    Y escribe <clave>\n    Entonces ve <res>\n\n    Ejemplos:\n      | rol | clave | res |\n      | admin | ok | panel |\n      | invitado | mal | aviso, rojo |');
    expect(text({ data: 'rol,clave,res\na|b,x\\y,z' }, 'gherkin')).toContain('| a\\|b | x\\\\y | z |');
  });
  it('writes criteria and a safe CSV that parses back', () => {
    expect(text({}, 'criteria')).toContain('- [ ] **CP-001** Entrar como admin: Dado existe admin, cuando abre la página y escribe ok, entonces ve panel.');
    const csv = parseTabularText(text({ data: 'rol,clave,res\n=1+1,ok,b' }, 'csv'), { hasHeader: true });
    expect(csv.ok && csv.data.rows).toHaveLength(1);
    expect(text({ title: '=cmd()', data: '', given: '', when: 'x', then: 'y' }, 'csv')).toContain("'=cmd()");
  });
  it('rejects missing columns and reports doubtful data', () => {
    expect(buildTestCases({ ...base, data: 'rol\na' }, 'markdown')).toMatchObject({ ok: false, code: 'PLACEHOLDER' });
    expect(buildTestCases({ ...base, then: '' }, 'markdown').ok).toBe(false);
    expect(buildTestCases({ ...base, prefix: 'a|b' }, 'markdown').ok).toBe(false);
    const r = buildTestCases({ ...base, given: '', data: 'rol,clave,res,otra\na,,c,1\na,,c,1' }, 'markdown');
    expect(r.ok && r.warnings).toHaveLength(4);
  });
  it('leaves JSON braces alone', () => {
    expect(text({ when: 'envía {"a":1}', given: '', title: 't', then: 'ok', data: '' }, 'markdown')).toContain('envía {"a":1}');
  });
});
