// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { cleanText, joinLines, sortLines, splitText } from './engine';

const sortBase = { mode: 'text', descending: false, caseSensitive: false, locale: 'es-MX' } as const;
const none = { trimLines: false, collapseSpaces: false, removeEmptyLines: false, removeInvisible: false, removeAccents: false };

describe('F2-05 text operations', () => {
  it('sorts naturally, by locale, numerically and stably', () => {
    expect(sortLines('a10\na2\na1', { ...sortBase, mode: 'natural' })).toMatchObject({ data: 'a1\na2\na10' });
    expect(sortLines('zorro\nárbol\nbeta', sortBase)).toMatchObject({ data: 'árbol\nbeta\nzorro' });
    const num = sortLines('10\nx\n-2.5\n9', { ...sortBase, mode: 'numeric', descending: true });
    expect(num).toMatchObject({ data: '10\n9\n-2.5\nx' });
    expect(num.ok && num.warnings).toHaveLength(1);
    expect(sortLines('bb\naa\nc', { ...sortBase, mode: 'length' })).toMatchObject({ data: 'c\nbb\naa' });
  });
  it('joins and splits as inverse operations', () => {
    const joined = joinLines('a\nb\nc', { delimiter: '\\t', prefix: '', suffix: '', skipEmpty: false });
    expect(joined).toMatchObject({ data: 'a\tb\tc' });
    expect(splitText('a\tb\tc', { delimiter: '\\t', trim: false, skipEmpty: false })).toMatchObject({ data: 'a\nb\nc' });
    expect(splitText('a, ,b', { delimiter: ',', trim: true, skipEmpty: true })).toMatchObject({ data: 'a\nb' });
    expect(splitText('a', { delimiter: '', trim: true, skipEmpty: true }).ok).toBe(false);
  });
  it('only changes what was selected and preserves ñ and emoji', () => {
    const raw = '  Año  é \n\n👩‍💻';
    expect(cleanText(raw, none)).toMatchObject({ data: raw });
    expect(cleanText('Añó pingüino', { ...none, removeAccents: true })).toMatchObject({ data: 'Año pinguino' });
    expect(cleanText('n\u0303', { ...none, removeAccents: true })).toMatchObject({ data: 'ñ' });
    expect(cleanText('👩‍💻\u200b\u0000x', { ...none, removeInvisible: true })).toMatchObject({ data: '👩‍💻x' });
    expect(cleanText('', none).ok).toBe(false);
  });
});
