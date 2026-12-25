import { describe, expect, it } from 'vitest';
import { contentText, explain, makeQr, qrMatrix, type Content } from './engine';
import { findCodes, type Pixels } from './find';

/** Draws codes side by side, as a photo with several of them */
function photo(texts: string[], cell = 4): Pixels {
  const codes = texts.map((t) => { const r = qrMatrix(t, 'M'); if (!r.ok) throw new Error(r.message); return r.data; });
  const side = Math.max(...codes.map((c) => c.length)) + 12;
  const [width, height] = [side * cell * codes.length, side * cell];
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  codes.forEach((m, n) => m.forEach((row, r) => row.forEach((on, c) => {
    if (on) for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) data.set([20, 50, 130, 255], (((r + 6) * cell + y) * width + (n * side + c + 6) * cell + x) * 4);
  })));
  return { data, width, height };
}
const text = (c: Content) => { const r = contentText(c); return r.ok ? r.data : r.code; };

describe('F2-36 QR', () => {
  it('reads back what it writes, with accents and symbols', () => {
    for (const t of ['https://example.com/menú?a=1&b=2', 'Ñandú 🎉 ¿qué tal?', 'x'.repeat(1200), '0123456789']) expect(findCodes(photo([t]))).toEqual([t]);
  });
  it('finds several codes in one photo, and none where there are none', () => {
    expect(findCodes(photo(['uno', 'dos', 'tres'])).sort()).toEqual(['dos', 'tres', 'uno']);
    expect(findCodes({ data: new Uint8ClampedArray(200 * 200 * 4).fill(255), width: 200, height: 200 })).toEqual([]);
  });
  it('writes each kind of content the way phones expect', () => {
    expect(text({ kind: 'wifi', network: 'Casa; "1"', password: 'a:b,c\\d123', hidden: true })).toBe('WIFI:T:WPA;S:Casa\\; \\"1\\";P:a\\:b\\,c\\\\d123;H:true;;');
    expect(text({ kind: 'wifi', network: 'Libre', password: '', hidden: false })).toBe('WIFI:T:nopass;S:Libre;;');
    expect(text({ kind: 'wifi', network: 'x', password: 'corta', hidden: false })).toBe('WIFI');
    expect(text({ kind: 'whatsapp', phone: '55 1234 5678', message: 'Hola, ¿tienes?' })).toBe('https://wa.me/525512345678?text=Hola%2C%20%C2%BFtienes%3F');
    expect(text({ kind: 'whatsapp', phone: '+34 600 000 000', message: '' })).toBe('https://wa.me/34600000000');
    expect(text({ kind: 'whatsapp', phone: '123', message: '' })).toBe('PHONE');
    expect(text({ kind: 'email', to: 'a@example.com', subject: 'Cita & más', message: '' })).toBe('mailto:a@example.com?subject=Cita%20%26%20m%C3%A1s');
    expect(text({ kind: 'contact', name: 'Ana, Ñ', phone: '5512345678', email: '', company: '' })).toBe('BEGIN:VCARD\r\nVERSION:3.0\r\nN:Ana\\, Ñ;;;;\r\nFN:Ana\\, Ñ\r\nTEL;TYPE=CELL:5512345678\r\nEND:VCARD');
  });
  it('delivers a picture with whole squares and a vector', () => {
    const r = makeQr({ kind: 'text', text: 'www.example.com' }, { level: 'H', size: 1000, ink: 'blue' });
    if (!r.ok) throw new Error(r.message);
    const [png, svg] = r.data;
    const width = new DataView(png!.bytes.buffer, png!.bytes.byteOffset).getUint32(16);
    expect(Math.abs(width - 1000)).toBeLessThan(40);
    expect(new TextDecoder().decode(svg!.bytes)).toMatch(/^<svg.*rgb\(20,50,130\)/);
    expect(r.warnings.join()).toContain('https://');
    expect(makeQr({ kind: 'text', text: 'x'.repeat(3000) }, { level: 'M', size: 400, ink: 'black' })).toMatchObject({ ok: false, code: 'LONG' });
  });
  it('explains what was read', () => {
    expect(explain('WIFI:T:WPA;S:Casa\\; 1;P:a\\:b;;')).toMatchObject({ kind: 'Wi-Fi', detail: 'Red: Casa; 1 · Contraseña: a:b' });
    expect(explain('https://user@malo.example/banco.com')).toMatchObject({ detail: 'Sitio: malo.example', link: true });
    expect(explain('hola')).toMatchObject({ kind: 'Texto', link: false });
  });
});
