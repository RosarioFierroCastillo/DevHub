import { defineSchemaTool, fileFrom, mapResult, type FieldDef } from '@/core/schema/schemaTool';
import type { Ink, Numbering, Watermark } from './engine';

const PDF = 'application/pdf';
const file: FieldDef = { key: 'file', kind: 'files', accept: '.pdf,application/pdf', label: ['Archivo PDF', 'PDF file'] };
const sampleFile = async (name: string, title: string, pages: number) => [fileFrom(name, await (await import('@/tools/f2-18-pdf-tools/engine')).samplePdf(title, pages), PDF)];

export const f237aTool = defineSchemaTool({
  id: 'F2-37A', slug: 'marca-de-agua-pdf', category: 'pdf', phase: 2, mode: 'manual',
  title: ['Marca de agua en PDF', 'PDF watermark'],
  description: ['Pone un texto como "CONFIDENCIAL" o tu logo sobre las páginas de un PDF.', 'Puts a text such as "CONFIDENTIAL" or your logo over the pages of a PDF.'],
  keywords: ['pdf', 'marca de agua', 'watermark', 'confidencial', 'borrador', 'copia', 'logo', 'sello'],
  icon: 'Stamp',
  fields: [
    { key: 'kind', kind: 'select', label: ['Marca', 'Watermark'], options: [['text', ['Un texto', 'A text']], ['image', ['Una imagen o logo', 'A picture or logo']]] },
    { key: 'text', kind: 'text', label: ['Texto', 'Text'], default: 'CONFIDENCIAL', showIf: (v) => v.str('kind') === 'text' },
    { key: 'place', kind: 'select', label: ['Lugar', 'Position'], options: [['diagonal', ['Al centro, inclinada', 'Centred, tilted']], ['center', ['Al centro, derecha', 'Centred, straight']], ['tile', ['Repetida en toda la hoja', 'Repeated over the page']], ['bottom', ['Abajo, pequeña', 'Small, at the bottom']]] },
    { key: 'size', kind: 'select', label: ['Tamaño', 'Size'], default: 'medium', options: [['small', ['Chica', 'Small']], ['medium', ['Mediana', 'Medium']], ['large', ['Grande', 'Large']]] },
    { key: 'ink', kind: 'select', label: ['Color', 'Colour'], showIf: (v) => v.str('kind') === 'text', options: [['gray', ['Gris', 'Grey']], ['red', ['Rojo', 'Red']], ['blue', ['Azul', 'Blue']], ['black', ['Negro', 'Black']]] },
    { key: 'opacity', kind: 'number', label: ['Intensidad (5 a 100)', 'Strength (5 to 100)'], default: '25', help: ['Con un número bajo se lee mejor lo que hay debajo.', 'A low number keeps the page easier to read.'] },
    { key: 'pages', kind: 'text', label: ['Páginas', 'Pages'], placeholder: '1-3, 5, 8-', help: ['Vacío: todas.', 'Empty: all of them.'] },
    file,
    { key: 'image', kind: 'files', accept: 'image/png,image/jpeg,image/webp', label: ['Imagen o logo', 'Picture or logo'], showIf: (v) => v.str('kind') === 'image', help: ['Se ve mejor un PNG con fondo transparente.', 'A PNG with a transparent background looks best.'] },
  ],
  sample: async () => ({ text: 'CONFIDENCIAL', file: await sampleFile('informe.pdf', 'Informe', 2) }),
  run: async (v, { tr, signal }) => {
    const { addWatermark } = await import('./engine');
    const image = v.files('image')[0];
    if (v.str('kind') === 'image' && !image) return { ok: false, code: 'IMAGE', message: tr('Agrega la imagen de la marca.', 'Add the watermark picture.') };
    const o: Watermark = { text: v.str('text'), image: v.str('kind') === 'image' ? image : undefined, place: v.str('place') as Watermark['place'], size: v.str('size') as Watermark['size'], ink: v.str('ink') as Ink, opacity: v.num('opacity'), pages: v.str('pages') };
    return mapResult(await addWatermark(v.files('file')[0], o, signal, tr), (r) => ({ stats: [[tr('Páginas marcadas', 'Pages marked'), String(r.pages)] as const], files: [r.file] }));
  },
});

export const f237bTool = defineSchemaTool({
  id: 'F2-37B', slug: 'numerar-pdf', category: 'pdf', phase: 2, mode: 'manual',
  title: ['Numerar páginas de PDF', 'PDF page numbers'],
  description: ['Agrega el número a cada página, donde quieras y desde la página que elijas.', 'Adds a number to every page, wherever you want and starting from the page you choose.'],
  keywords: ['pdf', 'numerar', 'numero de pagina', 'paginas', 'foliar', 'folio', 'page numbers'],
  icon: 'ListOrdered',
  fields: [
    { key: 'style', kind: 'select', label: ['Formato', 'Format'], options: [['n', ['1', '1']], ['n-of', ['1 de 10', '1 of 10']], ['page', ['Página 1', 'Page 1']], ['page-of', ['Página 1 de 10', 'Page 1 of 10']], ['folio', ['0001 (folio)', '0001 (folio)']]] },
    { key: 'place', kind: 'select', label: ['Lugar', 'Position'], options: [['bottom-center', ['Abajo al centro', 'Bottom centre']], ['bottom-right', ['Abajo a la derecha', 'Bottom right']], ['bottom-left', ['Abajo a la izquierda', 'Bottom left']], ['top-center', ['Arriba al centro', 'Top centre']], ['top-right', ['Arriba a la derecha', 'Top right']], ['top-left', ['Arriba a la izquierda', 'Top left']]] },
    { key: 'size', kind: 'number', label: ['Tamaño de letra', 'Font size'], default: '11' },
    { key: 'from', kind: 'number', label: ['Numerar desde la página', 'Start on page'], default: '1', help: ['Pon 2 para dejar la portada sin número.', 'Use 2 to leave the cover without a number.'] },
    { key: 'start', kind: 'number', label: ['Primer número', 'First number'], default: '1' },
    file,
  ],
  sample: async () => ({ style: 'page-of', file: await sampleFile('manual.pdf', 'Manual', 4) }),
  run: async (v, { tr, signal }) => {
    const { addNumbers } = await import('./engine');
    const o: Numbering = { place: v.str('place') as Numbering['place'], style: v.str('style') as Numbering['style'], from: v.num('from'), start: v.num('start'), size: v.num('size') };
    return mapResult(await addNumbers(v.files('file')[0], o, signal, tr), (r) => ({ stats: [[tr('Páginas numeradas', 'Pages numbered'), String(r.pages)] as const], files: [r.file] }));
  },
});

export const f237cTool = defineSchemaTool({
  id: 'F2-37C', slug: 'contrasena-pdf', category: 'pdf', phase: 2, mode: 'manual', sensitive: true,
  title: ['Contraseña en PDF', 'PDF password'],
  description: ['Protege un PDF con contraseña, o se la quita si la conoces. Todo ocurre en tu equipo.', 'Protects a PDF with a password, or removes it if you know it. Everything happens on your device.'],
  keywords: ['pdf', 'contraseña', 'proteger', 'bloquear', 'desbloquear', 'quitar contraseña', 'cifrar', 'password', 'unlock', 'protect'],
  icon: 'Lock',
  fields: [
    { key: 'mode', kind: 'select', label: ['¿Qué quieres hacer?', 'What do you want to do?'], options: [['add', ['Poner contraseña', 'Add a password']], ['remove', ['Quitar la contraseña', 'Remove the password']]] },
    { key: 'password', kind: 'password', label: ['Contraseña', 'Password'], help: ['No se guarda en ningún lado. Si la olvidas, el archivo protegido no se puede recuperar.', 'It is not stored anywhere. If you forget it, the protected file cannot be recovered.'] },
    { key: 'repeat', kind: 'password', label: ['Repite la contraseña', 'Repeat the password'], showIf: (v) => v.str('mode') === 'add' },
    { key: 'print', kind: 'checkbox', default: true, label: ['Permitir imprimir', 'Allow printing'], showIf: (v) => v.str('mode') === 'add' },
    { key: 'copy', kind: 'checkbox', default: true, label: ['Permitir copiar el texto', 'Allow copying the text'], showIf: (v) => v.str('mode') === 'add', help: ['Estos dos permisos dependen de que el programa los respete. La contraseña sí es obligatoria.', 'These two permissions depend on the program honouring them. The password is always required.'] },
    file,
  ],
  sample: async () => ({ password: 'ejemplo-de-clave', repeat: 'ejemplo-de-clave', file: await sampleFile('privado.pdf', 'Privado', 2) }),
  run: async (v, { tr }) => {
    const { addPassword, removePassword } = await import('./password');
    const input = v.files('file')[0];
    const password = v.str('password');
    const res = v.str('mode') === 'remove' ? await removePassword(input, password, tr) : await addPassword(input, { password, repeat: v.str('repeat'), print: v.bool('print'), copy: v.bool('copy') }, tr);
    return mapResult(res, (r) => ({ stats: [[tr('Páginas', 'Pages'), String(r.pages)] as const, [tr('Protección', 'Protection'), r.file.password ? 'AES-256' : tr('Ninguna', 'None')] as const], files: [r.file] }));
  },
});
