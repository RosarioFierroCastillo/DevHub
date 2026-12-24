import { zlibSync } from 'fflate';
import { PDFArray, PDFDict, PDFName, PDFNumber, PDFRawStream, PDFRef, PDFStream, type PDFContext, type PDFObject } from 'pdf-lib';
import { fail, ok, type ToolResult } from '@/core/contracts';
import { concatBytes, imageSize } from '@/core/files/binary';
import { reencodeImage } from '@/core/files/canvas';
import { ES, type InputFile, type OutputFile, type Tr } from '@/core/schema/schemaTool';
import { loadPdf, PDF_MIME, pdfWarnings } from '@/tools/f2-18-pdf-tools/engine';

export type PdfProfile = 'lossless' | 'high' | 'medium' | 'low';
const PROFILES = { high: { quality: 0.85, side: 3000 }, medium: { quality: 0.7, side: 1800 }, low: { quality: 0.5, side: 1200 } } as const;

const name = (o: PDFObject | undefined) => (o instanceof PDFName ? o.asString() : undefined);

/** Drops objects no longer reachable from the document, typically left by earlier edits */
function removeUnreachable(ctx: PDFContext): number {
  const seen = new Set<PDFRef>();
  const queue: Array<PDFObject | undefined> = [ctx.trailerInfo.Root, ctx.trailerInfo.Info];
  while (queue.length > 0) {
    const o = queue.pop();
    if (o instanceof PDFRef) {
      if (seen.has(o)) continue;
      seen.add(o);
      queue.push(ctx.lookup(o));
    } else if (o instanceof PDFDict) queue.push(...o.values());
    else if (o instanceof PDFArray) queue.push(...o.asArray());
    else if (o instanceof PDFStream) queue.push(o.dict);
  }
  let removed = 0;
  for (const [ref] of ctx.enumerateIndirectObjects()) if (!seen.has(ref) && ctx.delete(ref)) removed++;
  return removed;
}

/** Removes metadata segments. PDF viewers ignore EXIF rotation and embedded ICC, so the re-encoder must not see them. */
export function stripJpegMetadata(b: Uint8Array): Uint8Array {
  const parts = [b.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff && b[i + 1] !== 0xda) {
    const m = b[i + 1]!;
    const end = i + 2 + ((b[i + 2]! << 8) | b[i + 3]!);
    const drop = (m >= 0xe1 && m <= 0xef && m !== 0xee) || m === 0xfe;
    if (!drop) parts.push(b.subarray(i, end));
    i = end;
  }
  return concatBytes([...parts, b.subarray(i)]);
}

function canReencode(s: PDFRawStream, ctx: PDFContext): boolean {
  const d = s.dict;
  const get = (k: string) => ctx.lookup(d.get(PDFName.of(k)));
  const filter = get('Filter');
  const dct = name(filter) === '/DCTDecode' || (filter instanceof PDFArray && filter.size() === 1 && name(ctx.lookup(filter.get(0))) === '/DCTDecode');
  if (name(get('Subtype')) !== '/Image' || !dct || get('Decode') || get('DecodeParms') || get('Mask') instanceof PDFArray) return false;
  const cs = get('ColorSpace');
  if (name(cs) === '/DeviceRGB') return true;
  // ICC profiles are kept only when they already describe three components
  if (cs instanceof PDFArray && name(ctx.lookup(cs.get(0))) === '/ICCBased') {
    const profile = ctx.lookup(cs.get(1));
    const n = profile instanceof PDFStream ? ctx.lookup(profile.dict.get(PDFName.of('N'))) : undefined;
    return n instanceof PDFNumber && n.asNumber() === 3;
  }
  return false;
}

export interface CompressResult {
  before: number;
  after: number;
  images: number;
  skippedImages: number;
  removedObjects: number;
  file: OutputFile | null;
}

export async function compressPdf(file: InputFile | undefined, profile: PdfProfile, signal?: AbortSignal, tr: Tr = ES): Promise<ToolResult<CompressResult>> {
  if (!file) return fail('COUNT', tr('Agrega un PDF.', 'Add a PDF.'));
  const loaded = await loadPdf(file, tr);
  if (!loaded.ok) return loaded;
  const { doc } = loaded.data;
  const ctx = doc.context;
  const removedObjects = removeUnreachable(ctx);
  let images = 0;
  let skippedImages = 0;
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    if (signal?.aborted) return fail('CANCELLED', tr('Operación cancelada.', 'Operation cancelled.'));
    if (!(obj instanceof PDFRawStream)) continue;
    if (!obj.dict.has(PDFName.of('Filter'))) {
      const packed = zlibSync(obj.contents, { level: 9 });
      if (packed.length + 30 >= obj.contents.length) continue;
      const dict = obj.dict.clone(ctx);
      dict.set(PDFName.of('Filter'), PDFName.of('FlateDecode'));
      ctx.assign(ref, PDFRawStream.of(dict, packed));
      continue;
    }
    if (profile === 'lossless' || name(ctx.lookup(obj.dict.get(PDFName.of('Subtype')))) !== '/Image') continue;
    const { quality, side } = PROFILES[profile];
    const dim = imageSize(obj.contents);
    if (!canReencode(obj, ctx) || !dim || dim.width * dim.height > 50_000_000) {
      skippedImages++;
      continue;
    }
    let r: Awaited<ReturnType<typeof reencodeImage>>;
    try {
      r = await reencodeImage(stripJpegMetadata(obj.contents), 'image/jpeg', {
        mime: 'image/jpeg', quality,
        size: (w, h) => {
          const k = Math.min(1, side / Math.max(w, h));
          return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
        },
      });
    } catch {
      r = 'unsupported';
    }
    if (r === 'unsupported' || r.bytes.length >= obj.contents.length) {
      skippedImages++;
      continue;
    }
    const dict = obj.dict.clone(ctx);
    dict.set(PDFName.of('Width'), PDFNumber.of(r.width));
    dict.set(PDFName.of('Height'), PDFNumber.of(r.height));
    ctx.assign(ref, PDFRawStream.of(dict, r.bytes));
    images++;
  }
  const bytes = await doc.save({ useObjectStreams: true, updateFieldAppearances: false });
  const smaller = bytes.length < file.bytes.length;
  return ok(
    { before: file.bytes.length, after: bytes.length, images, skippedImages, removedObjects, file: smaller ? { name: file.name.replace(/(\.pdf)?$/i, '-comprimido.pdf'), bytes, mime: PDF_MIME } : null },
    [
      ...pdfWarnings(loaded.data, file.name, tr),
      ...(smaller ? [] : [tr('No se logró reducir el tamaño con este perfil; conserva tu archivo original.', 'This profile did not reduce the size; keep your original file.')]),
      ...(images > 0 ? [tr('Las imágenes perdieron calidad. Revisa el resultado antes de borrar el original.', 'Images lost quality. Review the result before deleting the original.')] : []),
      ...(skippedImages > 0 ? [tr(`${skippedImages} imagen(es) se dejaron igual: ya eran pequeñas o su formato no se puede reducir aquí.`, `${skippedImages} image(s) were left as is: already small or in a format that cannot be reduced here.`)] : []),
    ]
  );
}
