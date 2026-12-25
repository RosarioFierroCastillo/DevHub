import { defineSchemaTool, fileFrom, mapResult, type FieldDef, type RunContext } from '@/core/schema/schemaTool';
import type { Converted, ImageFormat, TextFormat } from './engine';

const PDF = 'application/pdf';
const file: FieldDef = { key: 'file', kind: 'files', accept: '.pdf,application/pdf', label: ['Archivo PDF', 'PDF file'] };
const pages: FieldDef = { key: 'pages', kind: 'text', label: ['Páginas', 'Pages'], placeholder: '1-3, 5, 8-', help: ['Déjalo vacío para convertir todas.', 'Leave it empty to convert them all.'] };
const sample = async () => ({ file: [fileFrom('reporte.pdf', await (await import('./engine')).sampleReport(), PDF)] });
const show = (r: Converted, tr: RunContext['tr']) => ({
  stats: [[tr('Páginas', 'Pages'), String(r.pages)] as const, ...(r.extra ?? [])],
  files: [r.file],
  ...(r.html !== undefined ? { html: r.html } : r.text !== undefined ? { text: r.text } : {}),
});

export const f231aTool = defineSchemaTool({
  id: 'F2-31A', slug: 'pdf-a-word', category: 'pdf', phase: 2, mode: 'manual', browserOnly: true,
  title: ['PDF a Word', 'PDF to Word'],
  description: ['Convierte un PDF en un documento de Word que puedes editar, con sus tablas, imágenes y columnas. El archivo no sale de tu equipo.', 'Turns a PDF into a Word document you can edit, with its tables, pictures and columns. The file never leaves your device.'],
  keywords: ['pdf', 'word', 'docx', 'convertir', 'editar', 'documento', 'convert'],
  icon: 'FileText',
  fields: [
    pages,
    { key: 'pageBreaks', kind: 'checkbox', default: true, label: ['Conservar los cortes de página', 'Keep the page breaks'], help: ['Desactívalo si quieres que el texto corra de seguido.', 'Turn it off to let the text flow without breaks.'] },
    { key: 'headers', kind: 'checkbox', default: true, label: ['Reconocer encabezado y pie de página', 'Recognize headers and footers'], help: ['Lo que se repite en cada página pasa al encabezado o al pie de Word.', 'What repeats on every page goes to the Word header or footer.'] },
    file,
  ],
  sample,
  run: async (v, ctx) => mapResult(await (await import('./engine')).pdfToWord(v.files('file')[0], { pages: v.str('pages'), pageBreaks: v.bool('pageBreaks'), headers: v.bool('headers') }, ctx), (r) => show(r, ctx.tr)),
});

export const f231bTool = defineSchemaTool({
  id: 'F2-31B', slug: 'pdf-a-excel', category: 'pdf', phase: 2, mode: 'manual', browserOnly: true,
  title: ['PDF a Excel', 'PDF to Excel'],
  description: ['Pasa las tablas de un PDF a un libro de Excel, con los importes y fechas como números para que puedas sumar.', 'Moves the tables of a PDF into an Excel workbook, with amounts and dates as numbers you can add up.'],
  keywords: ['pdf', 'excel', 'xlsx', 'tabla', 'convertir', 'hoja', 'estado de cuenta', 'table', 'convert'],
  icon: 'FileSpreadsheet',
  fields: [
    pages,
    { key: 'sheets', kind: 'select', label: ['Hojas', 'Sheets'], options: [['pages', ['Una hoja por página', 'One sheet per page']], ['one', ['Todo en una sola hoja', 'Everything on one sheet']]] },
    { key: 'tablesOnly', kind: 'checkbox', label: ['Solo las tablas', 'Tables only'], help: ['Deja fuera los títulos, párrafos e imágenes.', 'Leaves out headings, paragraphs and pictures.'] },
    { key: 'numbers', kind: 'checkbox', default: true, label: ['Convertir números y fechas', 'Convert numbers and dates'], help: ['Los códigos con ceros al inicio y los teléfonos se quedan como texto.', 'Codes with leading zeros and phone numbers stay as text.'] },
    file,
  ],
  sample,
  run: async (v, ctx) => mapResult(await (await import('./engine')).pdfToExcel(v.files('file')[0], { pages: v.str('pages'), oneSheet: v.str('sheets') === 'one', tablesOnly: v.bool('tablesOnly'), numbers: v.bool('numbers') }, ctx), (r) => show(r, ctx.tr)),
});

export const f231cTool = defineSchemaTool({
  id: 'F2-31C', slug: 'pdf-a-powerpoint', category: 'pdf', phase: 2, mode: 'manual', browserOnly: true,
  title: ['PDF a PowerPoint', 'PDF to PowerPoint'],
  description: ['Convierte cada página de un PDF en una diapositiva con el texto editable. Los dibujos y las imágenes quedan como fondo.', 'Turns every page of a PDF into a slide with editable text. Drawings and pictures become the background.'],
  keywords: ['pdf', 'powerpoint', 'pptx', 'presentacion', 'diapositivas', 'convertir', 'slides', 'convert'],
  icon: 'Presentation',
  fields: [pages, file],
  sample,
  run: async (v, ctx) => mapResult(await (await import('./engine')).pdfToSlides(v.files('file')[0], { pages: v.str('pages') }, ctx), (r) => show(r, ctx.tr)),
});

export const f231dTool = defineSchemaTool({
  id: 'F2-31D', slug: 'pdf-a-imagenes', category: 'pdf', phase: 2, mode: 'manual', browserOnly: true,
  title: ['PDF a imágenes', 'PDF to images'],
  description: ['Guarda cada página de un PDF como imagen, o saca solo las fotos que contiene.', 'Saves every page of a PDF as an image, or pulls out just the photos inside it.'],
  keywords: ['pdf', 'imagen', 'jpg', 'png', 'webp', 'foto', 'extraer imagenes', 'convertir', 'image', 'convert'],
  icon: 'FileImage',
  fields: [
    { key: 'what', kind: 'select', label: ['Qué guardar', 'What to save'], options: [['pages', ['Cada página completa', 'Every full page']], ['pictures', ['Solo las fotos del PDF', 'Only the photos in the PDF']]] },
    pages,
    { key: 'format', kind: 'select', label: ['Formato', 'Format'], options: [['png', ['PNG (letras más nítidas)', 'PNG (sharper text)']], ['jpeg', ['JPG (pesa menos)', 'JPG (smaller)']], ['webp', ['WebP', 'WebP']]] },
    { key: 'dpi', kind: 'select', default: '150', label: ['Calidad', 'Quality'], options: [['72', ['Pantalla (72 puntos)', 'Screen (72 dpi)']], ['150', ['Normal (150 puntos)', 'Normal (150 dpi)']], ['300', ['Impresión (300 puntos)', 'Print (300 dpi)']]], showIf: (v) => v.str('what') === 'pages' },
    file,
  ],
  sample,
  run: async (v, ctx) => mapResult(await (await import('./engine')).pdfToImages(v.files('file')[0], { what: v.str('what') === 'pictures' ? 'pictures' : 'pages', pages: v.str('pages'), format: v.str('format') as ImageFormat, dpi: v.num('dpi'), quality: 0.9 }, ctx), (r) => show(r, ctx.tr)),
});

export const f231eTool = defineSchemaTool({
  id: 'F2-31E', slug: 'pdf-a-texto', category: 'pdf', phase: 2, mode: 'manual', browserOnly: true,
  title: ['PDF a texto', 'PDF to text'],
  description: ['Saca el texto de un PDF en el orden en que se lee, como texto simple, Markdown o página web.', 'Pulls the text out of a PDF in reading order, as plain text, Markdown or a web page.'],
  keywords: ['pdf', 'texto', 'txt', 'markdown', 'html', 'extraer', 'copiar', 'text', 'extract', 'convert'],
  icon: 'FileType',
  fields: [
    { key: 'format', kind: 'select', label: ['Formato', 'Format'], options: [['txt', ['Texto simple (TXT)', 'Plain text (TXT)']], ['md', ['Markdown', 'Markdown']], ['html', ['Página web (HTML)', 'Web page (HTML)']]] },
    pages,
    { key: 'headers', kind: 'checkbox', default: true, label: ['Quitar encabezados y pies repetidos', 'Drop repeated headers and footers'] },
    { key: 'marks', kind: 'checkbox', label: ['Marcar dónde empieza cada página', 'Mark where every page starts'], showIf: (v) => v.str('format') !== 'html' },
    file,
  ],
  sample,
  run: async (v, ctx) => mapResult(await (await import('./engine')).pdfToText(v.files('file')[0], { format: v.str('format') as TextFormat, pages: v.str('pages'), headers: v.bool('headers'), marks: v.bool('marks') }, ctx), (r) => show(r, ctx.tr)),
});
