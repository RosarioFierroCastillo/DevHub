import {
  degrees, PDFCheckBox, PDFDocument, PDFDropdown, PDFName, PDFOptionList, PDFRadioGroup, PDFTextField, rgb, StandardFonts,
  type PDFFont, type PDFImage, type PDFForm, type PDFWidgetAnnotation,
} from 'pdf-lib';
import { fail, ok, type ToolResult } from '@/core/contracts';
import { ES, type InputFile, type OutputFile, type Tr } from '@/core/schema/schemaTool';
import { loadPdf, PDF_MIME } from '@/tools/f2-18-pdf-tools/engine';

/** Everything on screen is measured in page units at 100% zoom, from the top-left corner */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** How the viewer shows a page. The transform goes from PDF space to screen units. */
export interface PageView {
  width: number;
  height: number;
  rotation: number;
  transform: number[];
}

export type FieldKind = 'text' | 'check' | 'dropdown' | 'radio' | 'list';
export type FieldValue = string | boolean;

export interface FormField {
  name: string;
  kind: FieldKind;
  options: string[];
  multiline: boolean;
  readOnly: boolean;
  maxLength?: number;
  widgets: Array<Rect & { page: number; option?: string }>;
}

export interface TextItem {
  id: number;
  type: 'text';
  page: number;
  x: number;
  y: number;
  text: string;
  size: number;
  color: string;
  bold: boolean;
}
export interface BoxItem extends Rect {
  id: number;
  type: 'cover' | 'field-text' | 'field-check';
  page: number;
  color: string;
  name: string;
}
export interface ImageItem extends Rect {
  id: number;
  type: 'image';
  page: number;
  /** Address used to show it on screen */
  url: string;
  png: Uint8Array;
}
export type Item = TextItem | BoxItem | ImageItem;

/** Where a browser places the first line of Helvetica inside its box, in font sizes */
const BASELINE = 0.95;
export const LINE_HEIGHT = 1.2;

const scaleOf = (v: PageView) => Math.hypot(v.transform[0]!, v.transform[1]!);

function toPdfPoint(v: PageView, x: number, y: number): [number, number] {
  const [a, b, c, d, e, f] = v.transform as [number, number, number, number, number, number];
  const det = a * d - b * c;
  return [(d * (x - e) - c * (y - f)) / det, (a * (y - f) - b * (x - e)) / det];
}

function corners(p: [number, number], q: [number, number]) {
  return { x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), width: Math.abs(p[0] - q[0]), height: Math.abs(p[1] - q[1]) };
}

const toPdfRect = (v: PageView, r: Rect) => corners(toPdfPoint(v, r.x, r.y), toPdfPoint(v, r.x + r.w, r.y + r.h));

function toScreenRect(v: PageView, r: { x: number; y: number; width: number; height: number }): Rect {
  const [a, b, c, d, e, f] = v.transform as [number, number, number, number, number, number];
  const at = (x: number, y: number): [number, number] => [a * x + c * y + e, b * x + d * y + f];
  const s = corners(at(r.x, r.y), at(r.x + r.width, r.y + r.height));
  return { x: s.x, y: s.y, w: s.width, h: s.height };
}

export function parseColor(hex: string) {
  const n = /^#[0-9a-f]{6}$/i.test(hex) ? parseInt(hex.slice(1), 16) : 0;
  return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** The standard PDF fonts cover Western languages only */
export function encodable(text: string, font: PDFFont): { text: string; replaced: boolean } {
  let replaced = false;
  const out = Array.from(text.replace(/\r\n?/g, '\n').replace(/\t/g, '    '), (ch) => {
    if (ch === '\n') return ch;
    try {
      font.encodeText(ch);
      return ch;
    } catch {
      replaced = true;
      return '?';
    }
  }).join('');
  return { text: out, replaced };
}

function readValue(f: PDFTextField | PDFCheckBox | PDFDropdown | PDFRadioGroup | PDFOptionList): FieldValue {
  if (f instanceof PDFTextField) return f.getText() ?? '';
  if (f instanceof PDFCheckBox) return f.isChecked();
  if (f instanceof PDFRadioGroup) return f.getSelected() ?? '';
  return f.getSelected()[0] ?? '';
}

export interface EditableForm {
  fields: FormField[];
  values: Record<string, FieldValue>;
}

export function readForm(doc: PDFDocument, pages: PageView[]): EditableForm {
  const fields: FormField[] = [];
  const values: Record<string, FieldValue> = {};
  const refs = doc.getPages().map((p) => p.ref);
  const pageOf = (w: PDFWidgetAnnotation): number => {
    const direct = refs.findIndex((r) => r === w.P());
    if (direct >= 0) return direct;
    const ref = doc.context.getObjectRef(w.dict);
    const page = ref && doc.findPageForAnnotationRef(ref);
    return page ? refs.indexOf(page.ref) : -1;
  };
  for (const f of doc.getForm().getFields()) {
    const kind: FieldKind | null =
      f instanceof PDFTextField ? 'text' : f instanceof PDFCheckBox ? 'check' : f instanceof PDFDropdown ? 'dropdown' : f instanceof PDFRadioGroup ? 'radio' : f instanceof PDFOptionList ? 'list' : null;
    if (!kind) continue;
    // One field with an unusual structure must not hide the rest
    try {
      const field = f as PDFTextField | PDFCheckBox | PDFDropdown | PDFRadioGroup | PDFOptionList;
      const options = 'getOptions' in field ? field.getOptions() : [];
      const maxLength = field instanceof PDFTextField ? field.getMaxLength() : undefined;
      const value = readValue(field);
      const widgets = field.acroField.getWidgets().flatMap((w, i) => {
        const page = pageOf(w);
        const view = pages[page];
        return view ? [{ ...toScreenRect(view, w.getRectangle()), page, ...(kind === 'radio' ? { option: options[i] } : {}) }] : [];
      });
      fields.push({ name: field.getName(), kind, options, multiline: field instanceof PDFTextField && field.isMultiline(), readOnly: field.isReadOnly(), ...(maxLength ? { maxLength } : {}), widgets });
      values[field.getName()] = value;
    } catch {
      continue;
    }
  }
  return { fields, values };
}

export interface OpenedPdf extends EditableForm {
  warnings: string[];
}

/** Checks that the file can be saved later and lists its form fields */
export async function openForm(file: InputFile, pages: PageView[], tr: Tr = ES): Promise<ToolResult<OpenedPdf>> {
  const src = await loadPdf(file, tr);
  if (!src.ok) return src;
  const { doc, signed, hasForm } = src.data;
  const warnings = signed ? [tr('Este PDF tiene firma digital: al guardarlo editado, la firma deja de ser válida.', 'This PDF is digitally signed: once saved with edits, the signature is no longer valid.')] : [];
  if (!hasForm) return ok({ fields: [], values: {}, warnings });
  if (doc.catalog.getOrCreateAcroForm().dict.has(PDFName.of('XFA'))) {
    warnings.push(tr('El formulario usa XFA, un formato antiguo de Adobe. Se guardará como formulario normal.', 'The form uses XFA, an old Adobe format. It will be saved as a regular form.'));
    // pdf-lib does this too, but printing a console warning
    doc.getForm().deleteXFA();
  }
  return ok({ ...readForm(doc, pages), warnings });
}

export interface Edits {
  pages: PageView[];
  /** Only the form values that changed */
  values: Record<string, FieldValue>;
  items: Item[];
  flatten: boolean;
  /** Added to the file name */
  ending?: string;
}

function setValue(form: PDFForm, name: string, value: FieldValue, font: PDFFont): boolean {
  const f = form.getField(name);
  let replaced = false;
  if (f instanceof PDFTextField) {
    const safe = encodable(String(value), font);
    replaced = safe.replaced;
    f.setText(safe.text);
    f.updateAppearances(font);
  } else if (f instanceof PDFCheckBox) {
    if (value) f.check();
    else f.uncheck();
  } else if (f instanceof PDFDropdown || f instanceof PDFOptionList || f instanceof PDFRadioGroup) {
    if (value) f.select(String(value));
    else f.clear();
    if (!(f instanceof PDFRadioGroup)) f.updateAppearances(font);
  }
  return replaced;
}

export async function applyEdits(file: InputFile, edits: Edits, tr: Tr = ES): Promise<ToolResult<OutputFile>> {
  const src = await loadPdf(file, tr);
  if (!src.ok) return src;
  const { doc, hasForm } = src.data;
  const { pages, items } = edits;
  const docPages = doc.getPages();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = items.some((i) => i.type === 'text' && i.bold) ? await doc.embedFont(StandardFonts.HelveticaBold) : regular;
  const warnings: string[] = [];
  let replaced = false;
  // getForm() adds an empty form to documents without one
  const form = hasForm || items.some((i) => i.type === 'field-text' || i.type === 'field-check') ? doc.getForm() : null;

  const failed: string[] = [];
  for (const [name, value] of Object.entries(edits.values)) {
    try {
      if (form && setValue(form, name, value, regular)) replaced = true;
    } catch {
      failed.push(name);
    }
  }
  if (failed.length) warnings.push(tr(`No se pudieron llenar estos campos: ${failed.join(', ')}.`, `These fields could not be filled in: ${failed.join(', ')}.`));

  // Covers go first so that text written over them stays visible
  for (const it of items) {
    if (it.type === 'cover') docPages[it.page]!.drawRectangle({ ...toPdfRect(pages[it.page]!, it), color: parseColor(it.color), borderWidth: 0 });
  }
  const drawn = new Map<Uint8Array, PDFImage>();
  for (const it of items) {
    if (it.type !== 'image') continue;
    const image = drawn.get(it.png) ?? (await doc.embedPng(it.png));
    drawn.set(it.png, image);
    const view = pages[it.page]!;
    // The lower left corner as it is seen, which is where the turned image starts
    const [x, y] = toPdfPoint(view, it.x, it.y + it.h);
    const s = scaleOf(view);
    docPages[it.page]!.drawImage(image, { x, y, width: it.w / s, height: it.h / s, rotate: degrees(view.rotation) });
  }
  for (const it of items) {
    if (it.type !== 'text' || !it.text.trim()) continue;
    const view = pages[it.page]!;
    const font = it.bold ? bold : regular;
    const safe = encodable(it.text, font);
    replaced ||= safe.replaced;
    safe.text.split('\n').forEach((line, i) => {
      const [x, y] = toPdfPoint(view, it.x, it.y + it.size * (BASELINE + i * LINE_HEIGHT));
      docPages[it.page]!.drawText(line, { x, y, size: it.size / scaleOf(view), font, color: parseColor(it.color), rotate: degrees(view.rotation) });
    });
  }

  if (form) {
    const used = new Set(form.getFields().map((f) => f.getName()));
    for (const it of items) {
      if (it.type !== 'field-text' && it.type !== 'field-check') continue;
      const base = it.name.trim().replace(/\./g, '_') || 'campo';
      let name = base;
      for (let n = 2; used.has(name); n++) name = `${base}_${n}`;
      used.add(name);
      const view = pages[it.page]!;
      const rect = toPdfRect(view, it);
      const look = { ...rect, rotate: degrees(view.rotation), borderColor: rgb(0.45, 0.45, 0.5), borderWidth: 1 };
      if (it.type === 'field-text') {
        const field = form.createTextField(name);
        field.addToPage(docPages[it.page]!, { ...look, font: regular });
        // addToPage turns the box around its corner; the box drawn by the user is already the final one
        field.acroField.getWidgets()[0]!.setRectangle(rect);
        field.setFontSize(Math.max(6, Math.min(12, (it.h * 0.6) / scaleOf(view))));
        field.updateAppearances(regular);
      } else {
        const field = form.createCheckBox(name);
        field.addToPage(docPages[it.page]!, look);
        field.acroField.getWidgets()[0]!.setRectangle(rect);
        field.updateAppearances();
      }
    }
  }

  if (replaced) warnings.push(tr("Algunos caracteres, como emojis o alfabetos no latinos, no existen en la fuente del PDF y se cambiaron por '?'.", "Some characters, such as emoji or non-Latin alphabets, do not exist in the PDF font and were replaced with '?'."));
  try {
    if (edits.flatten && form) {
      form.updateFieldAppearances(regular);
      form.flatten({ updateFieldAppearances: false });
    }
    const bytes = await doc.save({ updateFieldAppearances: false });
    return ok({ name: `${file.name.replace(/\.pdf$/i, '').slice(0, 100)}-${edits.ending ?? tr('editado', 'edited')}.pdf`, bytes, mime: PDF_MIME }, warnings);
  } catch {
    return edits.flatten
      ? fail('FLATTEN', tr('No se pudo fijar este formulario. Desmarca esa opción y guarda de nuevo.', 'This form could not be locked. Clear that option and save again.'))
      : fail('SAVE', tr('No se pudo guardar este PDF.', 'This PDF could not be saved.'));
  }
}

export async function sampleForm(tr: Tr = ES): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(tr('Solicitud de ejemplo', 'Sample request'));
  const page = doc.addPage([612, 792]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const strong = await doc.embedFont(StandardFonts.HelveticaBold);
  const form = doc.getForm();
  const label = (text: string, y: number) => page.drawText(text, { x: 60, y, size: 11, font });
  const box = (y: number, height = 22) => ({ x: 200, y, width: 340, height, font, borderColor: rgb(0.6, 0.6, 0.65), borderWidth: 1 });
  page.drawText(tr('Solicitud de vacaciones', 'Time off request'), { x: 60, y: 710, size: 22, font: strong });
  page.drawText(tr('Documento ficticio para probar el editor.', 'Made-up document to try the editor.'), { x: 60, y: 688, size: 11, font, color: rgb(0.4, 0.4, 0.45) });
  label(tr('Nombre', 'Name'), 640);
  form.createTextField(tr('nombre', 'name')).addToPage(page, box(633));
  label(tr('Área', 'Department'), 600);
  const area = form.createDropdown(tr('area', 'department'));
  area.setOptions(tr('Ventas,Compras,Sistemas', 'Sales,Purchasing,IT').split(','));
  area.addToPage(page, box(593));
  label(tr('Turno', 'Shift'), 560);
  const shift = form.createRadioGroup(tr('turno', 'shift'));
  tr('Mañana,Tarde', 'Morning,Afternoon').split(',').forEach((o, i) => {
    shift.addOptionToPage(o, page, { x: 200 + i * 110, y: 556, width: 14, height: 14 });
    page.drawText(o, { x: 220 + i * 110, y: 560, size: 11, font });
  });
  label(tr('Motivo', 'Reason'), 520);
  const reason = form.createTextField(tr('motivo', 'reason'));
  reason.enableMultiline();
  reason.addToPage(page, box(460, 75));
  form.createCheckBox(tr('acepto', 'agree')).addToPage(page, { x: 60, y: 420, width: 14, height: 14 });
  page.drawText(tr('Acepto las condiciones', 'I agree to the terms'), { x: 82, y: 423, size: 11, font });
  page.drawText(tr('Folio anterior: 0000 (prueba a taparlo y escribir otro)', 'Old number: 0000 (try covering it and writing another)'), { x: 60, y: 370, size: 11, font });
  return doc.save();
}
