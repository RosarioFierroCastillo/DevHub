import { fail } from '@/core/contracts';
import { defineSchemaTool, fileFrom, mapResult, type ToolValues } from '@/core/schema/schemaTool';
import type { Content, QR_INKS, QrLevel } from './engine';

const is = (...kinds: string[]) => (v: ToolValues) => kinds.includes(v.str('kind'));
const content = (v: ToolValues): Content => {
  switch (v.str('kind')) {
    case 'wifi': return { kind: 'wifi', network: v.str('network'), password: v.str('key'), hidden: v.bool('hidden') };
    case 'whatsapp': return { kind: 'whatsapp', phone: v.str('phone'), message: v.str('message') };
    case 'contact': return { kind: 'contact', name: v.str('name'), phone: v.str('phone'), email: v.str('email'), company: v.str('company') };
    case 'email': return { kind: 'email', to: v.str('email'), subject: v.str('subject'), message: v.str('message') };
    default: return { kind: 'text', text: v.str('text') };
  }
};
/** Nothing is shown as a mistake before the person starts to write */
const started = (v: ToolValues) => ({ wifi: ['network'], whatsapp: ['phone'], contact: ['name'], email: ['email'] })[v.str('kind')]?.some((k) => v.str(k).trim() !== '') ?? v.str('text').trim() !== '';

export const f236aTool = defineSchemaTool({
  id: 'F2-36A', slug: 'crear-qr', category: 'image', phase: 2,
  title: ['Crear código QR', 'Create QR code'],
  description: ['Haz un QR para una página, tu Wi-Fi, WhatsApp, un contacto o cualquier texto. No caduca ni pasa por ningún servidor.', 'Make a QR for a page, your Wi-Fi, WhatsApp, a contact or any text. It never expires and no server is involved.'],
  keywords: ['qr', 'codigo qr', 'wifi', 'whatsapp', 'contacto', 'enlace', 'menu', 'qr code'],
  icon: 'QrCode',
  fields: [
    { key: 'kind', kind: 'select', label: ['¿Qué lleva el código?', 'What does the code hold?'], options: [['text', ['Página web o texto', 'Web page or text']], ['wifi', ['Red Wi-Fi', 'Wi-Fi network']], ['whatsapp', ['WhatsApp', 'WhatsApp']], ['contact', ['Contacto', 'Contact']], ['email', ['Correo', 'Email']]] },
    { key: 'text', kind: 'text', label: ['Dirección o texto', 'Address or text'], placeholder: 'https://', showIf: is('text') },
    { key: 'network', kind: 'text', label: ['Nombre de la red', 'Network name'], showIf: is('wifi') },
    { key: 'key', kind: 'text', label: ['Contraseña de la red', 'Network password'], showIf: is('wifi'), help: ['Quien escanee el código podrá verla.', 'Whoever scans the code can see it.'] },
    { key: 'hidden', kind: 'checkbox', label: ['La red está oculta', 'The network is hidden'], showIf: is('wifi') },
    { key: 'name', kind: 'text', label: ['Nombre', 'Name'], showIf: is('contact') },
    { key: 'phone', kind: 'text', label: ['Teléfono', 'Phone'], showIf: is('whatsapp', 'contact') },
    { key: 'email', kind: 'text', label: ['Correo', 'Email'], showIf: is('contact', 'email') },
    { key: 'company', kind: 'text', label: ['Empresa', 'Company'], showIf: is('contact') },
    { key: 'subject', kind: 'text', label: ['Asunto', 'Subject'], showIf: is('email') },
    { key: 'message', kind: 'text', label: ['Mensaje', 'Message'], showIf: is('whatsapp', 'email') },
    { key: 'ink', kind: 'select', label: ['Color', 'Colour'], options: [['black', ['Negro', 'Black']], ['blue', ['Azul', 'Blue']], ['green', ['Verde', 'Green']], ['red', ['Rojo', 'Red']], ['purple', ['Morado', 'Purple']]] },
    { key: 'size', kind: 'select', label: ['Tamaño de la imagen', 'Picture size'], default: '1000', options: [['400', ['Chica (pantalla)', 'Small (screen)']], ['1000', ['Mediana', 'Medium']], ['2000', ['Grande (impresión)', 'Large (print)']]] },
    { key: 'level', kind: 'select', label: ['Resistencia', 'Resistance'], default: 'M', options: [['L', ['Baja', 'Low']], ['M', ['Normal', 'Normal']], ['Q', ['Alta', 'High']], ['H', ['Máxima', 'Highest']]], help: ['Más alta: se lee aunque se raye o se ensucie, pero lleva más cuadros.', 'Higher: it can be read when scratched or dirty, but has more squares.'] },
  ],
  sample: () => ({ kind: 'text', text: 'https://example.com/menu' }),
  run: async (v, { tr }) => {
    if (!started(v)) return { ok: true, data: {}, warnings: [] };
    const { makeQr } = await import('./engine');
    return mapResult(makeQr(content(v), { level: v.str('level') as QrLevel, size: Number(v.str('size')), ink: v.str('ink') as keyof typeof QR_INKS }, tr), (files) => ({ files }));
  },
});

export const f236bTool = defineSchemaTool({
  id: 'F2-36B', slug: 'leer-qr', category: 'image', phase: 2, mode: 'manual', browserOnly: true,
  title: ['Leer código QR', 'Read QR code'],
  description: ['Dice qué contiene un QR a partir de una foto o captura, sin abrir el enlace.', 'Tells what a QR contains from a photo or screenshot, without opening the link.'],
  keywords: ['qr', 'leer qr', 'escanear', 'captura', 'decodificar', 'scan', 'read qr'],
  icon: 'ScanLine', fileName: 'contenido-qr.txt',
  fields: [{ key: 'files', kind: 'files', multiple: true, paste: true, accept: 'image/png,image/jpeg,image/webp', label: ['Fotos o capturas', 'Photos or screenshots'], help: ['También puedes pegar una captura con Ctrl + V.', 'You can also paste a screenshot with Ctrl + V.'] }],
  sample: async () => {
    const { makeQr } = await import('./engine');
    const r = makeQr({ kind: 'wifi', network: 'Casa de ejemplo', password: 'clave-ficticia', hidden: false }, { level: 'M', size: 400, ink: 'black' });
    return { files: r.ok ? [fileFrom('qr-wifi.png', r.data[0]!.bytes, 'image/png')] : [] };
  },
  run: async (v, { tr, signal }) => {
    const files = v.files('files');
    if (files.length === 0) return fail('COUNT', tr('Agrega una foto o captura con el código.', 'Add a photo or screenshot with the code.'));
    const [{ explain }, { readCodes }] = await Promise.all([import('./engine'), import('./reader')]);
    const rows: string[][] = [];
    const texts: string[] = [];
    const without: string[] = [];
    let link = false;
    for (const f of files) {
      let codes: string[] = [];
      try {
        codes = await readCodes(f, signal);
      } catch {
        return fail('IMAGE', tr(`'${f.name}' no se pudo abrir. Usa una imagen PNG, JPG o WebP.`, `'${f.name}' could not be opened. Use a PNG, JPG or WebP picture.`));
      }
      if (signal.aborted) return fail('CANCELLED', tr('Operación cancelada.', 'Operation cancelled.'));
      if (codes.length === 0) without.push(f.name);
      for (const text of codes) {
        const e = explain(text, tr);
        link ||= e.link;
        texts.push(text);
        rows.push([...(files.length > 1 ? [f.name] : []), e.kind, e.detail || text.slice(0, 200)]);
      }
    }
    const none = tr('No se encontró un código QR. Prueba con una foto derecha, enfocada y donde se vea completo.', 'No QR code was found. Try a straight, sharp photo where all of it can be seen.');
    if (texts.length === 0) return fail('NONE', none);
    return {
      ok: true,
      data: { text: texts.join('\n\n'), tables: [{ headers: [...(files.length > 1 ? [tr('Archivo', 'File')] : []), tr('Tipo', 'Kind'), tr('Contenido', 'Content')], rows }] },
      warnings: [
        ...(link ? [tr('Antes de abrir un enlace, revisa que el sitio sea el que esperas.', 'Before opening a link, check that the site is the one you expect.')] : []),
        ...(without.length ? [tr(`Sin código: ${without.join(', ')}`, `No code found: ${without.join(', ')}`)] : []),
      ],
    };
  },
});
