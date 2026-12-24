// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { convertName, generateSequence } from './engine';

const seq = { start: 1, end: 3, step: 1, padding: 0, prefix: '', suffix: '' };

describe('F2-07 naming and sequences', () => {
  it('converts across styles, acronyms and Unicode', () => {
    expect(convertName('HTTPServerName', 'snake')).toBe('http_server_name');
    expect(convertName('total_por-cliente', 'pascal')).toBe('TotalPorCliente');
    expect(convertName('Año fiscal', 'camel')).toBe('añoFiscal');
    expect(convertName('Año fiscal', 'kebab', true)).toBe('ano-fiscal');
    expect(convertName('---', 'camel')).toBe('');
  });
  it('is reversible between snake, kebab and camel', () => {
    for (const s of ['user_id', 'fecha_de_alta']) {
      expect(convertName(convertName(convertName(s, 'camel'), 'kebab'), 'snake')).toBe(s);
    }
  });
  it('generates inclusive ascending and descending sequences', () => {
    expect(generateSequence({ ...seq, end: 10, step: 4, padding: 3, prefix: 'A' })).toMatchObject({ data: ['A001', 'A005', 'A009'] });
    expect(generateSequence({ ...seq, start: 1, end: -1, step: -1, padding: 2 })).toMatchObject({ data: ['01', '00', '-01'] });
  });
  it('rejects unreachable, zero, non-integer and oversized sequences', () => {
    for (const bad of [{ step: 0 }, { step: -1 }, { step: 0.5 }, { end: 200_000 }, { start: Number.NaN }]) {
      expect(generateSequence({ ...seq, ...bad }).ok).toBe(false);
    }
  });
});
