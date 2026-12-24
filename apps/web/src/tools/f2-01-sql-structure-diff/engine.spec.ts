// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { compareStructures, normalizeType, parseStructure } from './engine';

describe('F2-01 SQL structure diff', () => {
  it('parses quoted names, defaults, table-level keys and comments', () => {
    const r = parseStructure("CREATE TABLE [dbo].[A b] (\n [Id] INT IDENTITY(1,1), -- clave\n \"n,x\" VARCHAR (20) DEFAULT 'a,b)' NOT NULL,\n p DECIMAL(10, 2) DEFAULT (0),\n CONSTRAINT pk PRIMARY KEY (p)\n);");
    expect(r).toMatchObject({
      ok: true,
      data: [{ name: 'dbo.A b', columns: [
        { name: 'Id', type: 'INTEGER', nullable: false },
        { name: 'n,x', type: 'VARCHAR(20)', nullable: false, defaultValue: "'a,b)'" },
        { name: 'p', type: 'NUMERIC(10,2)', nullable: false, defaultValue: '(0)' },
      ] }],
    });
  });
  it('reports every kind of change and none for equivalent definitions', () => {
    const r = compareStructures(
      'CREATE TABLE t (a INT, b TEXT, c INT DEFAULT 1); CREATE TABLE old (x INT);',
      'CREATE TABLE T (a BIGINT NOT NULL, c INT DEFAULT 2, d DATE); CREATE TABLE neu (x INT);'
    );
    expect(r.ok && r.data.map((c) => c.kind).sort()).toEqual(['added', 'default', 'nullable', 'removed', 'table-added', 'table-removed', 'type']);
    expect(compareStructures('CREATE TABLE t (a int4)', 'create table t ("a" INTEGER NULL)')).toMatchObject({ data: [] });
  });
  it('accepts pasted metadata', () => {
    const r = compareStructures('column_name,data_type,is_nullable\nid,int,NO', 'column_name,data_type,is_nullable\nid,int,YES');
    expect(r).toMatchObject({ ok: true, data: [{ kind: 'nullable', before: 'NOT NULL', after: 'NULL' }] });
  });
  it('rejects malformed input', () => {
    for (const bad of ['', 'CREATE TABLE t (a INT', "CREATE TABLE t (a TEXT DEFAULT 'x)", 'hola,mundo\n1,2']) {
      expect(compareStructures(bad, 'CREATE TABLE t (a INT)').ok).toBe(false);
    }
  });
  it('normalizes aliases', () => {
    expect(normalizeType('character  varying ( 10 )')).toBe('VARCHAR(10)');
    expect(normalizeType('timestamptz')).toBe('TIMESTAMP WITH TIME ZONE');
  });
});
