import qrcode from 'qrcode-generator';
import { fail, ok, type ToolResult } from '@/core/contracts';
import { encodePng } from '@/core/files/binary';
import { ES, type OutputFile, type Tr } from '@/core/schema/schemaTool';

export type Content =
  | { kind: 'text'; text: string }
  | { kind: 'wifi'; network: string; password: string; hidden: boolean }
  | { kind: 'whatsapp'; phone: string; message: string }
  | { kind: 'contact'; name: string; phone: string; email: string; company: string }
  | { kind: 'email'; to: string; subject: string; message: string };

const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The text a phone understands for each kind of content */
export function contentText(c: Content, tr: Tr = ES): ToolResult<string> {
  switch (c.kind) {
    case 'text': {
      const text = c.text.trim();
      if (!text) return fail('EMPTY', tr('Escribe el texto o la dirección.', 'Enter the text or address.'));
      return ok(text, /^(www\.|[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|mx|org|net|gob|edu|io|app)(\/|$))\S*$/i.test(text) ? [tr('Para que el celular lo abra como página web, agrega https:// al principio.', 'For phones to open it as a web page, add https:// at the beginning.')] : []);
    }
    case 'wifi': {
      if (!c.network) return fail('EMPTY', tr('Escribe el nombre de la red.', 'Enter the network name.'));
      if (c.password && c.password.length < 8) return fail('WIFI', tr('Las contraseñas de Wi-Fi tienen al menos 8 letras.', 'Wi-Fi passwords have at least 8 characters.'));
      const safe = (s: string) => s.replace(/([\\;,":])/g, '\\$1');
      return ok(`WIFI:T:${c.password ? 'WPA' : 'nopass'};S:${safe(c.network)};${c.password ? `P:${safe(c.password)};` : ''}${c.hidden ? 'H:true;' : ''};`);
    }
    case 'whatsapp': {
      const digits = c.phone.replace(/[\s()+.-]/g, '').replace(/^00/, '');
      if (!/^\d{10,15}$/.test(digits)) return fail('PHONE', tr('Escribe el teléfono con 10 dígitos, o con la clave del país.', 'Enter the phone with its country code.'));
      return ok(`https://wa.me/${digits.length === 10 ? `52${digits}` : digits}${c.message.trim() ? `?text=${encodeURIComponent(c.message.trim())}` : ''}`, digits.length === 10 ? [tr('Se agregó la clave de México (52).', 'The country code of Mexico (52) was added.')] : []);
    }
    case 'contact': {
      if (!c.name.trim()) return fail('EMPTY', tr('Escribe el nombre del contacto.', 'Enter the name of the contact.'));
      if (c.email && !MAIL.test(c.email.trim())) return fail('EMAIL', tr('El correo no está completo.', 'The email address is not complete.'));
      const safe = (s: string) => s.trim().replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
      return ok(['BEGIN:VCARD', 'VERSION:3.0', `N:${safe(c.name)};;;;`, `FN:${safe(c.name)}`, ...(c.company.trim() ? [`ORG:${safe(c.company)}`] : []), ...(c.phone.trim() ? [`TEL;TYPE=CELL:${safe(c.phone)}`] : []), ...(c.email.trim() ? [`EMAIL:${safe(c.email)}`] : []), 'END:VCARD'].join('\r\n'));
    }
    case 'email': {
      if (!MAIL.test(c.to.trim())) return fail('EMAIL', tr('Escribe un correo completo.', 'Enter a complete email address.'));
      const extra = [['subject', c.subject], ['body', c.message]].filter(([, v]) => v!.trim()).map(([k, v]) => `${k}=${encodeURIComponent(v!.trim())}`).join('&');
      return ok(`mailto:${c.to.trim()}${extra ? `?${extra}` : ''}`);
    }
  }
}

/** Dark enough for any camera */
export const QR_INKS = { black: [0, 0, 0], blue: [20, 50, 130], green: [15, 85, 45], red: [140, 20, 25], purple: [85, 30, 120] } as const;
export type QrLevel = 'L' | 'M' | 'Q' | 'H';
const MARGIN = 4;

export function qrMatrix(text: string, level: QrLevel, tr: Tr = ES): ToolResult<boolean[][]> {
  const bytes = new TextEncoder().encode(text);
  try {
    const code = qrcode(0, level);
    // One letter per byte: this way the accents travel as UTF-8, which is what phones expect
    code.addData(Array.from(bytes, (b) => String.fromCharCode(b)).join(''), 'Byte');
    code.make();
    const n = code.getModuleCount();
    return ok(Array.from({ length: n }, (_, r) => Array.from({ length: n }, (__, c) => code.isDark(r, c))), n > 100 ? [tr('Es mucho texto: el código tiene cuadros muy pequeños. Imprímelo grande.', 'It is a lot of text: the squares of the code are very small. Print it large.')] : []);
  } catch {
    return fail('LONG', tr(`El texto es demasiado largo para un código QR (${bytes.length} letras).`, `The text is too long for a QR code (${bytes.length} characters).`));
  }
}

export function makeQr(content: Content, o: { level: QrLevel; size: number; ink: keyof typeof QR_INKS }, tr: Tr = ES): ToolResult<OutputFile[]> {
  const text = contentText(content, tr);
  if (!text.ok) return text;
  const matrix = qrMatrix(text.data, o.level, tr);
  if (!matrix.ok) return matrix;
  const m = matrix.data;
  const side = m.length + MARGIN * 2;
  // Whole pixels per square: a blurred code is harder to read
  const cell = Math.max(1, Math.round(o.size / side));
  const ink = QR_INKS[o.ink];
  const png = encodePng(side * cell, side * cell, (x, y) => (m[Math.floor(y / cell) - MARGIN]?.[Math.floor(x / cell) - MARGIN] ? [ink[0], ink[1], ink[2], 255] : [255, 255, 255, 255]));
  const path = m.flatMap((row, r) => row.map((on, c) => (on ? `M${c + MARGIN} ${r + MARGIN}h1v1h-1z` : ''))).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}" shape-rendering="crispEdges"><path fill="white" d="M0 0h${side}v${side}H0z"/><path fill="rgb(${ink.join(',')})" d="${path}"/></svg>`;
  return ok([{ name: 'codigo-qr.png', bytes: png, mime: 'image/png' }, { name: 'codigo-qr.svg', bytes: new TextEncoder().encode(svg), mime: 'image/svg+xml' }], [...text.warnings, ...matrix.warnings]);
}

export interface Reading {
  kind: string;
  /** Easy to read, with its parts named */
  detail: string;
  link: boolean;
}
export function explain(text: string, tr: Tr = ES): Reading {
  if (/^https?:\/\//i.test(text)) {
    let host = '';
    try { host = new URL(text).hostname; } catch { /* shown as it came */ }
    return { kind: tr('Página web', 'Web page'), detail: host ? tr(`Sitio: ${host}`, `Site: ${host}`) : '', link: true };
  }
  if (/^WIFI:/i.test(text)) {
    const part = (k: string) => new RegExp(`(?:^WIFI:|;)${k}:((?:\\\\.|[^;\\\\])*)`, 'i').exec(text)?.[1]?.replace(/\\(.)/g, '$1') ?? '';
    const password = part('P');
    return { kind: 'Wi-Fi', detail: tr(`Red: ${part('S')} · ${password ? `Contraseña: ${password}` : 'Sin contraseña'}`, `Network: ${part('S')} · ${password ? `Password: ${password}` : 'No password'}`), link: false };
  }
  if (/^BEGIN:VCARD/i.test(text)) return { kind: tr('Contacto', 'Contact'), detail: /^FN[^:]*:(.*)$/im.exec(text)?.[1]?.trim().replace(/\\(.)/g, '$1') ?? '', link: false };
  if (/^mailto:/i.test(text)) return { kind: tr('Correo', 'Email'), detail: text.slice(7).split('?')[0]!, link: true };
  if (/^tel:/i.test(text)) return { kind: tr('Teléfono', 'Phone'), detail: text.slice(4), link: true };
  return { kind: tr('Texto', 'Text'), detail: '', link: false };
}
