import { fail, ok, type ToolResult } from '@/core/contracts';
import { imageSize, sniffType } from '@/core/files/binary';
import { reencodeImage } from '@/core/files/canvas';
import { ES, type InputFile, type OutputFile, type Tr } from '@/core/schema/schemaTool';

export type ImageFormat = 'png' | 'jpeg' | 'webp';
export const MAX_IMAGE_PIXELS = 50_000_000;

/** Fits inside the box keeping proportions; never enlarges. NaN means unlimited. */
export function fitSize(w: number, h: number, maxW: number, maxH: number): { width: number; height: number } {
  const scale = Math.min(1, Number.isNaN(maxW) ? 1 : maxW / w, Number.isNaN(maxH) ? 1 : maxH / h);
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

export function validateImage(f: InputFile, tr: Tr = ES): ToolResult<{ type: string; width: number; height: number }> {
  const type = sniffType(f.bytes);
  const dim = imageSize(f.bytes);
  if (!['png', 'jpeg', 'webp', 'gif'].includes(type) || !dim || dim.width < 1 || dim.height < 1) return fail('TYPE', tr(`'${f.name}' no es una imagen compatible (PNG, JPG, WebP o GIF).`, `'${f.name}' is not a supported image (PNG, JPG, WebP or GIF).`));
  if (dim.width * dim.height > MAX_IMAGE_PIXELS) return fail('PIXELS', tr(`'${f.name}' supera 50 megapíxeles.`, `'${f.name}' exceeds 50 megapixels.`));
  return ok({ type, ...dim });
}

export function outputNames(names: string[], format: ImageFormat): string[] {
  const used = new Set<string>();
  return names.map((n) => {
    const base = n.replace(/\.[^.]+$/, '') || 'imagen';
    const ext = format === 'jpeg' ? 'jpg' : format;
    let name = `${base}.${ext}`;
    for (let i = 2; used.has(name.toLowerCase()); i++) name = `${base}-${i}.${ext}`;
    used.add(name.toLowerCase());
    return name;
  });
}

export interface ConvertedImage {
  file: OutputFile;
  before: number;
  width: number;
  height: number;
}

export async function convertImages(files: InputFile[], o: { format: ImageFormat; quality: number; maxWidth: number; maxHeight: number }, signal: AbortSignal, tr: Tr = ES): Promise<ToolResult<ConvertedImage[]>> {
  if (files.length === 0) return fail('COUNT', tr('Agrega al menos una imagen.', 'Add at least one image.'));
  if (!(o.quality >= 1 && o.quality <= 100)) return fail('QUALITY', tr('La calidad va de 1 a 100.', 'Quality ranges from 1 to 100.'));
  if ([o.maxWidth, o.maxHeight].some((n) => !Number.isNaN(n) && !(n >= 1 && n <= 16384))) return fail('SIZE', tr('Las dimensiones van de 1 a 16384 píxeles.', 'Dimensions range from 1 to 16384 pixels.'));
  const names = outputNames(files.map((f) => f.name), o.format);
  const out: ConvertedImage[] = [];
  const warnings = new Set([tr('Se eliminan los metadatos, como ubicación y datos de la cámara. La orientación se aplica a la imagen.', 'Metadata such as location and camera details is removed. Orientation is applied to the image.')]);
  for (const [i, f] of files.entries()) {
    if (signal.aborted) return fail('CANCELLED', tr('Operación cancelada.', 'Operation cancelled.'));
    const info = validateImage(f, tr);
    if (!info.ok) return info;
    if (info.data.type === 'gif') warnings.add(tr('De los GIF solo se conserva el primer cuadro.', 'Only the first frame of GIFs is kept.'));
    let r: Awaited<ReturnType<typeof reencodeImage>>;
    const mime = `image/${o.format}` as const;
    try {
      r = await reencodeImage(f.bytes, `image/${info.data.type}`, { mime, quality: o.quality / 100, size: (w, h) => fitSize(w, h, o.maxWidth, o.maxHeight) });
    } catch {
      return fail('DECODE', tr(`No se pudo leer '${f.name}'; puede estar dañada.`, `Could not read '${f.name}'; it may be damaged.`));
    }
    if (r === 'unsupported') return fail('ENCODE', tr(`Este navegador no puede crear ${o.format.toUpperCase()}.`, `This browser cannot create ${o.format.toUpperCase()}.`));
    if (r.hadAlpha) warnings.add(tr('JPG no admite transparencia: se usó fondo blanco.', 'JPG does not support transparency: a white background was used.'));
    if (r.bytes.length >= f.bytes.length) warnings.add(tr('Alguna imagen no redujo su tamaño; prueba otra calidad o formato.', 'Some image did not get smaller; try another quality or format.'));
    out.push({ file: { name: names[i]!, bytes: r.bytes, mime }, before: f.bytes.length, width: r.width, height: r.height });
  }
  if (o.format === 'png') warnings.add(tr('PNG no pierde calidad, así que el ajuste de calidad no se aplica.', 'PNG is lossless, so the quality setting does not apply.'));
  return ok(out, [...warnings]);
}
