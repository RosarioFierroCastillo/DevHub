// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { CHECKLISTS, checklistTemplate, parseChecklist, prioritize } from './engine';

const scale = { min: 1, max: 5 };
const rank = (c: string, t: string) => {
  const r = prioritize(c, t, scale);
  if (!r.ok) throw new Error(r.message);
  return r.data.ranking.map((x) => [x.name, x.score, x.tied]);
};

describe('F3-16 prioritization', () => {
  it('weights, normalizes and inverts criteria', () => {
    expect(rank('Impacto; 3\nCosto; 1; menor', 'Op,Costo,Impacto\nA,5,5\nB,1,1\nC,1,5')).toEqual([['C', 100, false], ['A', 75, false], ['B', 25, false]]);
    expect(rank('X; 50%', 'Op;X\nA;2,5')).toEqual([['A', 37.5, false]]);
  });
  it('breaks ties by heaviest criterion, then by original order', () => {
    expect(rank('P; 2\nQ; 1\nR; 1', 'Op,P,Q,R\nZ,1,5,5\nA,5,1,1\nM,3,3,3\nB,3,3,3').map((r) => r[0])).toEqual(['A', 'M', 'B', 'Z']);
    // 0.1 + 0.2 and 0.3 must tie
    expect(rank('a; 0,1\nb; 0,2\nc; 0,3', 'Op,a,b,c\nX,5,5,1\nY,1,1,5').every((r) => r[2])).toBe(true);
  });
  it('rejects invalid input with its location', () => {
    for (const [c, t, code] of [['X', 'O,X\nA,1', 'CRITERIA'], ['X; -1', 'O,X\nA,1', 'CRITERIA'], ['X; 1; igual', 'O,X\nA,1', 'CRITERIA'], ['X; 1\nx; 2', 'O,X\nA,1', 'DUPLICATE'], ['Y; 1', 'O,X\nA,1', 'COLUMNS'], ['X; 1', 'O,X\nA,6', 'VALUE'], ['X; 1', 'O,X\nA,', 'VALUE'], ['X; 1', '', 'OPTIONS']] as const) {
      expect(prioritize(c, t, scale), `${c} / ${t}`).toMatchObject({ ok: false, code });
    }
    expect(prioritize('X; 1', 'O,X\nA,1', { min: 5, max: 1 })).toMatchObject({ code: 'SCALE' });
  });
  it('parses checklists and templates', () => {
    expect(parseChecklist('# S\nx hecho\n- [ ] falta\n- [X] listo\nxilófono')).toMatchObject({ data: [{ group: 'S', text: 'hecho', done: true }, { text: 'falta', done: false }, { text: 'listo', done: true }, { text: 'xilófono', done: false }] });
    for (const id of Object.keys(CHECKLISTS)) {
      const r = parseChecklist(checklistTemplate(id));
      expect(r.ok && r.data).toHaveLength(CHECKLISTS[id]!.items.length);
    }
    expect(parseChecklist('# solo').ok).toBe(false);
  });
});
