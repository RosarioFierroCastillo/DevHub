// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { buildJsonTree, jsonToXml, xmlToJson } from './engine';

describe('F2-08 JSON viewer and JSON/XML', () => {
  it('builds a typed tree', () => {
    expect(buildJsonTree('{"a":[1,null],"b":"x"}')).toMatchObject({
      ok: true,
      data: { type: 'object', children: [{ label: 'a', type: 'array', children: [{ value: '1' }, { type: 'null' }] }, { label: 'b', value: '"x"' }] },
    });
    expect(buildJsonTree('{"a":').ok).toBe(false);
  });
  it('round-trips attributes, repeated elements, text and escaping', () => {
    const src = { p: { '@id': '1', n: 'a & <b>', i: [{ '@s': 'x', '#text': '2' }, 'dos'] } };
    const xml = jsonToXml(JSON.stringify(src.p), 'p');
    expect(xml.ok).toBe(true);
    const back = xmlToJson(xml.ok ? xml.data : '');
    expect(back.ok && JSON.parse(back.data)).toEqual(src);
  });
  it('warns about losses and rejects what XML cannot represent', () => {
    const r = jsonToXml('{"n":1,"e":[],"u":[1],"z":null}', 'r');
    expect(r.ok && r.warnings.length).toBeGreaterThanOrEqual(4);
    expect(jsonToXml('{"mala clave":1}', 'r').ok).toBe(false);
    expect(jsonToXml('{"a":"\\u0001"}', 'r').ok).toBe(false);
  });
  it('blocks DTD entities and keeps dangerous keys as data', () => {
    expect(xmlToJson('<!DOCTYPE a [<!ENTITY x "y">]><a>&x;</a>').ok).toBe(false);
    const r = xmlToJson('<a><__proto__>1</__proto__></a>');
    expect(r.ok && r.data).toContain('__proto__');
    expect(({} as Record<string, unknown>)['1']).toBeUndefined();
  });
  it('preserves mixed content with a warning', () => {
    const r = xmlToJson('<a>hola <b>x</b></a>');
    expect(r.ok && JSON.parse(r.data)).toEqual({ a: { b: 'x', '#text': 'hola' } });
    expect(r.ok && r.warnings.length).toBe(2);
  });
});
