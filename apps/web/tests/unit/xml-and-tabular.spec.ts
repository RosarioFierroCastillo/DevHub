import { describe, expect, it } from 'vitest';
import { parseStrictXml, serializeXmlAst, XmlParseError } from '@/core/xml/strictXml';
import { buildSimpleXlsxBytes, readSafeXlsx } from '@/core/tabular/xlsxReader';
import {
  formatSqlLiteral,
  parseTabularText,
  parseTabularXlsxBytes,
  quoteSqlIdentifier,
} from '@/core/tabular/tabularImporter';

describe('Strict XML Parser & Formatter Core (Anti-XXE & Mixed Content)', () => {
  it('rejects DOCTYPE and external entity XXE payloads explicitly', () => {
    const xxe = `<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><root>&xxe;</root>`;
    expect(() => parseStrictXml(xxe)).toThrowError(XmlParseError);
    try {
      parseStrictXml(xxe);
    } catch (e) {
      expect((e as XmlParseError).code).toBe('XML_DTD_FORBIDDEN');
    }
  });

  it('preserves mixed content and xml:space="preserve" without destructive indentation', () => {
    const xml = `<doc><p>Hola <b>mundo</b> cruel</p><pre xml:space="preserve">  linea 1  </pre></doc>`;
    const ast = parseStrictXml(xml);
    const formatted = serializeXmlAst(ast, { mode: 'pretty', indentUnit: '  ' });
    expect(formatted).toContain('<p>Hola <b>mundo</b> cruel</p>');
    expect(formatted).toContain('<pre xml:space="preserve">  linea 1  </pre>');
  });
});

describe('Safe XLSX Reader & Shared Tabular Importer Core', () => {
  it('reads multi-sheet .xlsx bytes safely, preserving empty cells vs explicit NULL', () => {
    const bytes = buildSimpleXlsxBytes([
      {
        name: 'Clientes',
        rows: [
          ['id', 'nombre', 'nota'],
          ['10', "Ana O'Connor", ''],
          ['20', 'Luis', 'NULL'],
        ],
      },
      {
        name: 'Sucursales',
        rows: [
          ['codigo', 'ciudad'],
          ['MTY', 'Monterrey'],
        ],
      },
    ]);

    const wb = readSafeXlsx(bytes);
    expect(wb.sheetNames).toEqual(['Clientes', 'Sucursales']);

    const ds = parseTabularXlsxBytes(bytes, { hasHeader: true, sheetName: 'Clientes' });
    expect(ds.ok).toBe(true);
    if (ds.ok) {
      expect(ds.data.columns.map((c) => c.name)).toEqual(['id', 'nombre', 'nota']);
      expect(ds.data.rows[0]).toEqual(['10', "Ana O'Connor", '']);
      expect(ds.data.rows[1]).toEqual(['20', 'Luis', 'NULL']);
    }
  });

  it('parses TSV/CSV and formats dialect-specific SQL identifiers and literals accurately', () => {
    const tsv = 'id\tmonto\tactivo\n1\t145.50\ttrue\n2\tNULL\tfalse';
    const res = parseTabularText(tsv, { hasHeader: true });
    expect(res.ok).toBe(true);

    expect(quoteSqlIdentifier('ventas.ordenes', 'postgresql')).toBe('"ventas"."ordenes"');
    expect(quoteSqlIdentifier('ventas.ordenes', 'sqlserver')).toBe('[ventas].[ordenes]');

    expect(formatSqlLiteral('', 'text', 'postgresql', 'empty-string')).toEqual({
      ok: true,
      sql: "''",
    });
    expect(formatSqlLiteral('NULL', 'text', 'postgresql', 'empty-string')).toEqual({
      ok: true,
      sql: 'NULL',
    });
    expect(formatSqlLiteral("O'Reilly", 'text', 'postgresql', 'null')).toEqual({
      ok: true,
      sql: "'O''Reilly'",
    });
    expect(formatSqlLiteral('José', 'text', 'sqlserver', 'null')).toEqual({
      ok: true,
      sql: "N'José'",
    });
  });
});
