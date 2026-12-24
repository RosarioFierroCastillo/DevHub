import { diffLines } from 'diff';
import { unzipSync } from 'fflate';
import { fail, ok, type ToolResult } from '@/core/contracts';
import { sniffType } from '@/core/files/binary';
import { LIMITS } from '@/core/limits';
import { ES, type InputFile, type Tr } from '@/core/schema/schemaTool';
import { columnLetters } from '@/core/tabular/xlsxWriter';
import { readSafeXlsx } from '@/core/tabular/xlsxReader';
import { findXmlDescendants, getXmlAttr, localXmlName, parseStrictXml, type XmlElementNode } from '@/core/xml/strictXml';

export interface ExtractedDocument {
  format: string;
  lines: string[];
  notes: string[];
}
export interface DocumentDiff {
  a: ExtractedDocument;
  b: ExtractedDocument;
  added: number;
  removed: number;
  report: string;
  changes: Array<{ before: string; after: string }>;
}

const MAX_ENTRIES = 5000;
const MAX_UNPACKED = 60 * 1024 * 1024;
const TEXT = /\.(?:txt|md|markdown|csv|tsv|json|xml|html?|sql|log|ya?ml|ini|cs|js|ts|css|ps1|sh)$/i;

class Reject extends Error {}

const elements = (n: XmlElementNode) => n.children.filter((c): c is XmlElementNode => c.kind === 'element');

/** Reads only the listed text parts; macros, media and embedded files are never unpacked */
function readParts(bytes: Uint8Array, wanted: RegExp, tr: Tr): { text: (name: string) => XmlElementNode | null; names: string[] } {
  const names: string[] = [];
  let total = 0;
  const files = unzipSync(bytes, {
    filter: (f) => {
      names.push(f.name);
      if (names.length > MAX_ENTRIES) throw new Reject(tr('El archivo tiene demasiados elementos internos.', 'The file has too many internal items.'));
      if (!wanted.test(f.name)) return false;
      total += f.originalSize;
      if (total > MAX_UNPACKED) throw new Reject(tr('El contenido descomprimido es demasiado grande.', 'The unpacked content is too large.'));
      return true;
    },
  });
  return { names, text: (name) => (files[name] ? parseStrictXml(new TextDecoder().decode(files[name])).root : null) };
}

const BREAKS = new Set(['tab', 'br', 'cr', 'line-break', 's']);
/** Text of one paragraph, skipping deleted revisions and drawings' alternate copies */
function inline(node: XmlElementNode, revisions: { found: boolean }): string {
  let out = '';
  for (const c of node.children) {
    if (c.kind === 'text' || c.kind === 'cdata') out += c.value;
    if (c.kind !== 'element') continue;
    const name = localXmlName(c.name);
    if (name === 'ins' || name === 'del' || name === 'delText' || name === 'moveFrom') revisions.found = true;
    if (['del', 'delText', 'moveFrom', 'instrText', 'Fallback', 'pPr', 'rPr', 'annotation', 'tracked-changes'].includes(name)) continue;
    if (name === 's') out += ' '.repeat(Math.min(1000, Number(getXmlAttr(c, 'c')) || 1));
    else if (BREAKS.has(name)) out += name === 'tab' ? '\t' : ' ';
    else out += inline(c, revisions);
  }
  return out;
}

const PARAGRAPHS = new Set(['p', 'h']);
const ROWS = new Set(['tr', 'table-row']);
const CELLS = new Set(['tc', 'table-cell']);

/** Paragraphs in reading order; each table row becomes one line */
function blocks(node: XmlElementNode, revisions: { found: boolean }): string[] {
  const out: string[] = [];
  for (const c of elements(node)) {
    const name = localXmlName(c.name);
    if (name === 'tracked-changes' || name === 'Fallback') continue;
    if (PARAGRAPHS.has(name)) out.push(inline(c, revisions));
    else if (ROWS.has(name)) out.push(elements(c).filter((x) => CELLS.has(localXmlName(x.name))).map((x) => blocks(x, revisions).join(' ')).join(' | '));
    else out.push(...blocks(c, revisions));
  }
  return out;
}

const byNumber = (a: string, b: string) => Number(/\d+/.exec(a)?.[0] ?? 0) - Number(/\d+/.exec(b)?.[0] ?? 0);

export function extractDocument(file: InputFile, tr: Tr = ES): ToolResult<ExtractedDocument> {
  const reject = (es: string, en: string) => fail<ExtractedDocument>('FORMAT', `${file.name}: ${tr(es, en)}`);
  const { bytes } = file;
  if (bytes.length === 0) return reject('el archivo está vacío.', 'the file is empty.');
  if (bytes.length > LIMITS.MAX_FILE_BYTES) return reject('supera 25 MiB.', 'exceeds 25 MiB.');
  const kind = sniffType(bytes);
  if (kind === 'pdf') return reject('la comparación de PDF no está disponible. Usa el documento original (Word, por ejemplo).', 'PDF comparison is not available. Use the original document (Word, for example).');
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11) return reject('es un formato antiguo de Office o tiene contraseña. Guárdalo como .docx, .xlsx o .pptx sin contraseña.', 'it is an old Office format or has a password. Save it as .docx, .xlsx or .pptx without a password.');
  const revisions = { found: false };
  const notes: string[] = [];
  const done = (format: string, lines: string[]) => {
    if (revisions.found) notes.push(tr(`${file.name}: tiene control de cambios; se compara el texto como si se aceptaran.`, `${file.name}: has tracked changes; the text is compared as if they were accepted.`));
    return ok({ format, lines: lines.map((l) => l.replace(/[\r\n]+/g, ' ').trimEnd()).filter(Boolean), notes });
  };
  if (kind !== 'zip') {
    if (kind !== 'unknown' || !TEXT.test(file.name)) return reject('formato no admitido.', 'unsupported format.');
    try {
      return done(tr('Texto', 'Text'), new TextDecoder('utf-8', { fatal: true }).decode(bytes).split(/\r\n|\n|\r/));
    } catch {
      return reject('el texto debe estar en UTF-8.', 'the text must be UTF-8.');
    }
  }
  try {
    const { names, text } = readParts(bytes, /^(?:content\.xml|word\/(?:document|header\d*|footer\d*|footnotes|endnotes|comments)\.xml|ppt\/(?:slides|notesSlides)\/[^/]+\.xml|ppt\/presentation\.xml|ppt\/_rels\/presentation\.xml\.rels|ppt\/slides\/_rels\/[^/]+\.rels)$/, tr);
    if (names.some((n) => /(?:^|\/)(?:media|Pictures|charts|embeddings)\//.test(n))) notes.push(tr(`${file.name}: contiene imágenes, gráficos u objetos que no se comparan.`, `${file.name}: contains images, charts or objects that are not compared.`));
    if (names.includes('word/document.xml')) {
      const extra = names.filter((n) => /^word\/(?:header\d*|footer\d*|footnotes|endnotes|comments)\.xml$/.test(n)).sort();
      return done('Word', ['word/document.xml', ...extra].flatMap((n) => {
        const root = text(n);
        return root ? blocks(root, revisions) : [];
      }));
    }
    if (names.includes('ppt/presentation.xml')) {
      const rels = new Map((text('ppt/_rels/presentation.xml.rels') ? findXmlDescendants(text('ppt/_rels/presentation.xml.rels')!, 'Relationship') : []).map((r) => [getXmlAttr(r, 'Id'), `ppt/${(getXmlAttr(r, 'Target') ?? '').replace(/^\/?(?:ppt\/)?/, '')}`]));
      const listed = findXmlDescendants(text('ppt/presentation.xml')!, 'sldId').map((s) => rels.get(s.attributes.find((a) => /:id$/.test(a.name))?.value)).filter((n): n is string => Boolean(n && names.includes(n)));
      const slides = listed.length ? listed : names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort(byNumber);
      return done('PowerPoint', slides.flatMap((n, i) => {
        const link = text(n.replace('slides/', 'slides/_rels/') + '.rels');
        const target = link && findXmlDescendants(link, 'Relationship').map((r) => getXmlAttr(r, 'Target') ?? '').find((t) => t.includes('notesSlides/'));
        const speaker = target ? text(`ppt/notesSlides/${target.split('/').pop()}`) : null;
        const said = speaker ? blocks(speaker, revisions).filter((l) => l.trim() && !/^\d+$/.test(l.trim())) : [];
        return [tr(`[Diapositiva ${i + 1}]`, `[Slide ${i + 1}]`), ...blocks(text(n)!, revisions), ...(said.length ? [tr('[Notas]', '[Notes]'), ...said] : [])];
      }));
    }
    if (names.includes('xl/workbook.xml')) {
      const book = readSafeXlsx(bytes);
      notes.push(tr(`${file.name}: se comparan los valores de las celdas, no las fórmulas.`, `${file.name}: cell values are compared, not formulas.`));
      return done('Excel', book.sheetNames.flatMap((s) => (book.sheets[s] ?? []).flatMap((row, r) => row.flatMap((value, c) => (value === '' ? [] : [`${s}!${columnLetters(c)}${r + 1}: ${value}`])))));
    }
    const content = names.includes('content.xml') ? text('content.xml') : null;
    const body = content && findXmlDescendants(content, 'body')[0];
    if (body) return done('OpenDocument', blocks(body, revisions));
  } catch (e) {
    return e instanceof Reject ? reject(e.message, e.message) : reject('el documento está dañado o no se pudo leer.', 'the document is damaged or could not be read.');
  }
  return reject('formato no admitido.', 'unsupported format.');
}

export interface CompareOptions {
  ignoreCase: boolean;
  ignoreSpaces: boolean;
}

export function compareDocuments(a: InputFile | undefined, b: InputFile | undefined, o: CompareOptions, tr: Tr = ES, timeout = 15_000): ToolResult<DocumentDiff> {
  if (!a || !b) return fail('FILES', tr('Elige las dos versiones del documento.', 'Choose both document versions.'));
  const [x, y] = [extractDocument(a, tr), extractDocument(b, tr)];
  if (!x.ok) return x;
  if (!y.ok) return y;
  const normal = (l: string) => {
    const s = o.ignoreSpaces ? l.replace(/\s+/g, ' ').trim() : l;
    return o.ignoreCase ? s.toLowerCase() : s;
  };
  const body = (lines: string[]) => lines.map((l) => `${normal(l)}\n`).join('');
  const parts = diffLines(body(x.data.lines), body(y.data.lines), { timeout });
  if (!parts) return fail('TIMEOUT', tr('Los documentos son demasiado distintos o extensos para compararlos.', 'The documents are too different or too long to compare.'));
  let [i, j, added, removed] = [0, 0, 0, 0];
  const report: string[] = [];
  const changes: DocumentDiff['changes'] = [];
  let pending: { before: string[]; after: string[] } | null = null;
  const flush = () => {
    if (pending) changes.push({ before: pending.before.join('\n'), after: pending.after.join('\n') });
    pending = null;
  };
  // Positions point back to the original text, so ignored differences do not alter what is shown
  for (const p of parts) {
    const n = p.count ?? 0;
    if (p.added) {
      const lines = y.data.lines.slice(j, (j += n));
      added += n;
      (pending ??= { before: [], after: [] }).after.push(...lines);
      report.push(...lines.map((l) => `+ ${l}`));
    } else if (p.removed) {
      const lines = x.data.lines.slice(i, (i += n));
      removed += n;
      (pending ??= { before: [], after: [] }).before.push(...lines);
      report.push(...lines.map((l) => `- ${l}`));
    } else {
      flush();
      report.push(...y.data.lines.slice(j, j + n).map((l) => `  ${l}`));
      i += n;
      j += n;
    }
  }
  flush();
  const warnings = [...x.data.notes, ...y.data.notes, tr('Solo se compara el texto. Los estilos, imágenes y posiciones no se revisan.', 'Only text is compared. Styles, images and positions are not checked.')];
  if (x.data.format !== y.data.format) warnings.unshift(tr('Los archivos tienen formatos distintos; puede haber diferencias de estructura.', 'The files have different formats; there may be structural differences.'));
  return ok({ a: x.data, b: y.data, added, removed, report: report.join('\n'), changes }, warnings);
}

