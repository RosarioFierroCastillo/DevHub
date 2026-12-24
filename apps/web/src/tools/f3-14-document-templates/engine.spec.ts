// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { buildDocument, type DocKind, type DocStyle } from './engine';

const make = (kind: DocKind, v: Record<string, string>, style: DocStyle = 'markdown') => buildDocument(kind, (k) => v[k] ?? '', style);

describe('F3-14 document templates', () => {
  it('builds a user story only from what was typed', () => {
    expect(make('story', { title: 'Exportar', role: 'contador', want: 'exportar a Excel', benefit: 'revisar cifras', criteria: 'Incluye totales\n\nAbre sin avisos' })).toMatchObject({
      data: '# Exportar\n\n## Historia\n\nComo contador, quiero exportar a Excel, para revisar cifras.\n\n## Criterios de aceptación\n\n- [ ] Incluye totales\n- [ ] Abre sin avisos', warnings: [expect.stringContaining('Notas')],
    });
  });
  it('computes incident duration across midnight and leaves open incidents open', () => {
    const v = { title: 'Caída', start: '2026-03-31T23:50', end: '2026-04-01T01:05', impact: 'Sin acceso', severity: 'high' };
    const closed = make('incident', v);
    expect(closed.ok && closed.data).toContain('**Duración:** 1 h 15 min');
    const open = make('incident', { ...v, end: '' });
    expect(open.ok && open.data).toContain('**Estado:** Abierto');
    expect(open.ok && open.data).not.toContain('Duración');
    expect(make('incident', { ...v, end: '2026-03-31T20:00' })).toMatchObject({ code: 'RANGE' });
  });
  it('writes release notes as plain text and requires content', () => {
    expect(make('release', { title: 'Portal', version: '2.1', date: '2026-05-01', fixed: 'Error al guardar' }, 'plain')).toMatchObject({ data: 'PORTAL 2.1\n==========\n\nFecha: 2026-05-01\n\nCORRECCIONES\n------------\n\n- Error al guardar' });
    expect(make('release', { title: 'Portal', version: '2.1' }).ok).toBe(false);
    expect(make('story', { title: 'x' })).toMatchObject({ code: 'MISSING' });
  });
});
