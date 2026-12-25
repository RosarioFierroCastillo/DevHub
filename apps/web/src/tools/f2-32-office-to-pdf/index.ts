import type { Paper } from '@/core/office/toPdf';
import type { SheetOptions } from '@/core/office/xlsxPdf';
import { defineSchemaTool, fileFrom, mapResult, type FieldDef, type RunContext } from '@/core/schema/schemaTool';
import type { Converted, SourceFormat } from './engine';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const paper: FieldDef = { key: 'paper', kind: 'select', label: ['Tamaño de página', 'Page size'], options: [['letter', ['Carta', 'Letter']], ['a4', ['A4', 'A4']], ['legal', ['Oficio (legal)', 'Legal']]] };
const show = (r: Converted, tr: RunContext['tr'], extra: Array<readonly [string, string]> = []) => ({ stats: [[tr('Páginas', 'Pages'), String(r.pages)] as const, ...extra], files: r.files });
const load = async (signal: AbortSignal) => {
  const [engine, { webServices }] = await Promise.all([import('./engine'), import('@/core/office/web')]);
  return { engine, services: webServices(signal) };
};

export const f232aTool = defineSchemaTool({
  id: 'F2-32A', slug: 'word-a-pdf', category: 'pdf', phase: 2, mode: 'manual',
  title: ['Word a PDF', 'Word to PDF'],
  description: ['Convierte documentos de Word (.docx) en PDF, sin tener Word y sin subirlos a ningún servidor.', 'Converts Word documents (.docx) to PDF, without having Word and without uploading them.'],
  keywords: ['word', 'docx', 'pdf', 'convertir', 'documento', 'convert'],
  icon: 'FileOutput',
  fields: [{ key: 'files', kind: 'files', multiple: true, accept: `.docx,.docm,.dotx,${DOCX}`, label: ['Documentos de Word', 'Word documents'], help: ['Los archivos .doc antiguos se deben guardar antes como .docx.', 'Old .doc files must first be saved as .docx.'] }],
  sample: async () => ({ files: [fileFrom('propuesta.docx', (await import('./samples')).sampleDocx(), DOCX)] }),
  run: async (v, { tr, signal }) => {
    const { engine, services } = await load(signal);
    return mapResult(await engine.wordToPdf(v.files('files'), services, tr), (r) => show(r, tr));
  },
});

export const f232bTool = defineSchemaTool({
  id: 'F2-32B', slug: 'excel-a-pdf', category: 'pdf', phase: 2, mode: 'manual',
  title: ['Excel a PDF', 'Excel to PDF'],
  description: ['Convierte libros de Excel (.xlsx) o archivos CSV en PDF, con todas sus hojas.', 'Converts Excel workbooks (.xlsx) or CSV files to PDF, with all their sheets.'],
  keywords: ['excel', 'xlsx', 'csv', 'pdf', 'convertir', 'hoja', 'tabla', 'convert'],
  icon: 'Sheet',
  fields: [
    paper,
    { key: 'orientation', kind: 'select', label: ['Orientación', 'Orientation'], options: [['auto', ['La más conveniente', 'Whichever fits best']], ['portrait', ['Vertical', 'Portrait']], ['landscape', ['Horizontal', 'Landscape']]] },
    { key: 'fit', kind: 'checkbox', default: true, label: ['Ajustar al ancho de la página', 'Fit to the page width'], help: ['Reduce la letra para que ninguna columna quede en otra página.', 'Makes the text smaller so no column ends up on another page.'] },
    { key: 'lines', kind: 'checkbox', label: ['Dibujar las líneas de todas las celdas', 'Draw the lines of every cell'] },
    { key: 'titles', kind: 'checkbox', label: ['Escribir el nombre de cada hoja', 'Write the name of every sheet'] },
    { key: 'files', kind: 'files', multiple: true, accept: `.xlsx,.xlsm,.xltx,.csv,.tsv,text/csv,${XLSX}`, label: ['Libros de Excel o CSV', 'Excel workbooks or CSV'], help: ['Los archivos .xls antiguos se deben guardar antes como .xlsx.', 'Old .xls files must first be saved as .xlsx.'] },
  ],
  sample: async () => {
    const { writeXlsx } = await import('@/core/tabular/xlsxWriter');
    const n = (value: string) => ({ type: 'number' as const, value });
    const t = (value: string) => ({ type: 'text' as const, value });
    return { files: [fileFrom('ventas.xlsx', writeXlsx([{ name: 'Ventas', headers: ['Producto', 'Cantidad', 'Precio'], rows: [[t('Cemento'), n('120'), n('189.5')], [t('Varilla'), n('85'), n('165')], [t('Pintura'), n('40'), n('249')]] }]), XLSX)] };
  },
  run: async (v, { tr, signal, locale }) => {
    const { engine, services } = await load(signal);
    const o: SheetOptions = { paper: v.str('paper') as Paper, orientation: v.str('orientation') as SheetOptions['orientation'], fit: v.bool('fit'), lines: v.bool('lines'), titles: v.bool('titles') };
    return mapResult(await engine.sheetsToPdf(v.files('files'), o, locale, services, tr), (r) => show(r, tr));
  },
});

export const f232cTool = defineSchemaTool({
  id: 'F2-32C', slug: 'powerpoint-a-pdf', category: 'pdf', phase: 2, mode: 'manual',
  title: ['PowerPoint a PDF', 'PowerPoint to PDF'],
  description: ['Convierte presentaciones de PowerPoint (.pptx) en PDF, una página por diapositiva.', 'Converts PowerPoint presentations (.pptx) to PDF, one page per slide.'],
  keywords: ['powerpoint', 'pptx', 'pdf', 'presentacion', 'diapositivas', 'convertir', 'slides', 'convert'],
  icon: 'Presentation',
  fields: [{ key: 'files', kind: 'files', multiple: true, accept: `.pptx,.pptm,.ppsx,.potx,${PPTX}`, label: ['Presentaciones', 'Presentations'], help: ['Las animaciones no se incluyen. Los archivos .ppt antiguos se deben guardar antes como .pptx.', 'Animations are not included. Old .ppt files must first be saved as .pptx.'] }],
  sample: async () => ({ files: [fileFrom('plan.pptx', (await import('./samples')).samplePptx(), PPTX)] }),
  run: async (v, { tr, signal }) => {
    const { engine, services } = await load(signal);
    return mapResult(await engine.slidesToPdf(v.files('files'), services, tr), (r) => show(r, tr));
  },
});

export const f232dTool = defineSchemaTool({
  id: 'F2-32D', slug: 'texto-a-pdf', category: 'pdf', phase: 2, mode: 'manual',
  title: ['Texto, Markdown o HTML a PDF', 'Text, Markdown or HTML to PDF'],
  description: ['Escribe, pega o abre un texto y guárdalo como PDF con títulos, listas y tablas.', 'Write, paste or open a text and save it as a PDF with headings, lists and tables.'],
  keywords: ['texto', 'txt', 'markdown', 'html', 'pdf', 'convertir', 'notas', 'text', 'convert'],
  icon: 'FileType',
  fields: [
    { key: 'format', kind: 'select', label: ['Tipo de texto', 'Kind of text'], options: [['auto', ['Detectar', 'Detect']], ['text', ['Texto simple', 'Plain text']], ['markdown', ['Markdown', 'Markdown']], ['html', ['HTML', 'HTML']]] },
    paper,
    { key: 'title', kind: 'text', label: ['Nombre del documento', 'Document name'], placeholder: 'minuta' },
    { key: 'mono', kind: 'checkbox', label: ['Letra de máquina de escribir', 'Typewriter font'], help: ['Alinea columnas hechas con espacios.', 'Aligns columns made with spaces.'], showIf: (v) => ['auto', 'text'].includes(v.str('format')) },
    { key: 'source', kind: 'textarea', rows: 14, upload: '.txt,.md,.markdown,.html,.htm,.log,text/plain,text/markdown,text/html', label: ['Texto', 'Text'], help: ['De las páginas HTML se toma el contenido, no su diseño. No se descarga nada de otros sitios.', 'HTML pages keep their content, not their design. Nothing is downloaded from other sites.'] },
  ],
  sample: async () => ({ title: 'minuta', source: (await import('./samples')).SAMPLE_MARKDOWN }),
  run: async (v, { tr, signal }) => {
    const { engine, services } = await load(signal);
    const names = { text: tr('Texto simple', 'Plain text'), markdown: 'Markdown', html: 'HTML', auto: '' };
    return mapResult(await engine.textToPdf(v.str('source'), { format: v.str('format') as SourceFormat, paper: v.str('paper') as Paper, mono: v.bool('mono'), title: v.str('title') }, services, tr), (r) => show(r, tr, [[tr('Tipo', 'Kind'), names[r.format]]]));
  },
});
