import { describe, expect, it } from 'vitest';
import { formatXmlDocument } from './engine';

describe('F1-10 XML Formatter Engine', () => {
  it('formats valid XML while preserving mixed content and xml:space="preserve"', () => {
    const raw = `<root><msg>Hola <b>equipo</b> técnico</msg><code xml:space="preserve">  x = 1  </code></root>`;
    const res = formatXmlDocument(raw, { mode: 'pretty', indent: 2 });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.formattedXml).toContain('<msg>Hola <b>equipo</b> técnico</msg>');
    expect(res.data.formattedXml).toContain('<code xml:space="preserve">  x = 1  </code>');
    expect(res.data.elementCount).toBe(4);
  });

  it('rejects DTD / XXE declarations and malformed tags with exact error code', () => {
    const xxe = `<!DOCTYPE test [<!ENTITY e SYSTEM "http://127.0.0.1/secret">]><test>&e;</test>`;
    const xxeRes = formatXmlDocument(xxe);
    expect(xxeRes.ok).toBe(false);
    if (!xxeRes.ok) expect(xxeRes.code).toBe('XML_DTD_FORBIDDEN');

    const bad = `<root><a></root>`;
    const badRes = formatXmlDocument(bad);
    expect(badRes.ok).toBe(false);
    if (!badRes.ok) expect(badRes.code).toBe('XML_MISMATCHED_TAG');
  });
});
