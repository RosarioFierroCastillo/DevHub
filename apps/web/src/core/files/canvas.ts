/** Browser-only image work. Kept apart so engines stay testable without a DOM. */
export interface ReencodeOptions {
  mime: 'image/png' | 'image/jpeg' | 'image/webp';
  quality: number;
  size: (w: number, h: number) => { width: number; height: number };
}

export async function reencodeImage(bytes: Uint8Array, type: string, o: ReencodeOptions): Promise<{ bytes: Uint8Array; width: number; height: number; hadAlpha: boolean } | 'unsupported'> {
  // imageOrientation defaults to 'from-image', so EXIF rotation is applied before metadata is dropped
  const bitmap = await createImageBitmap(new Blob([bytes.slice().buffer], { type }));
  try {
    const { width, height } = o.size(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return 'unsupported';
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, width, height);
    let hadAlpha = false;
    if (o.mime === 'image/jpeg') {
      const data = ctx.getImageData(0, 0, width, height).data;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i]! < 255) {
          hadAlpha = true;
          break;
        }
      }
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, width, height);
    }
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, o.mime, o.quality));
    // Browsers silently fall back to PNG when they cannot encode the requested type
    if (!blob || blob.type !== o.mime) return 'unsupported';
    return { bytes: new Uint8Array(await blob.arrayBuffer()), width, height, hadAlpha };
  } finally {
    bitmap.close();
  }
}
