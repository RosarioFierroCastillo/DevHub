import jsQR from 'jsqr';

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}
const crop = (p: Pixels, r: Region): Pixels => {
  if (r.width === p.width && r.height === p.height) return p;
  const data = new Uint8ClampedArray(r.width * r.height * 4);
  for (let y = 0; y < r.height; y++) data.set(p.data.subarray(((r.y + y) * p.width + r.x) * 4, ((r.y + y) * p.width + r.x + r.width) * 4), y * r.width * 4);
  return { data, width: r.width, height: r.height };
};

/**
 * Finds every code of a picture. The reader gets confused when it sees several at once, so after the
 * whole picture it looks at smaller parts, and each code found is painted over.
 */
export function findCodes(picture: Pixels, parts = true, most = 20): string[] {
  const { width, height } = picture;
  const left: Pixels = { data: picture.data.slice(), width, height };
  const found = new Set<string>();
  const regions: Region[] = [{ x: 0, y: 0, width, height }];
  for (const n of parts ? [2, 3] : []) {
    const [w, h] = [Math.floor(width / n), Math.floor(height / n)];
    // The parts overlap by half: a code on the edge of one is whole in the next
    if (Math.min(w, h) >= 40) for (let r = 0; r <= (n - 1) * 2; r++) for (let c = 0; c <= (n - 1) * 2; c++) regions.push({ x: Math.floor((c * w) / 2), y: Math.floor((r * h) / 2), width: w, height: h });
    // Codes in a row or in a column
    if (w >= 40) for (let c = 0; c <= (n - 1) * 2; c++) regions.push({ x: Math.floor((c * w) / 2), y: 0, width: w, height });
    if (h >= 40) for (let r = 0; r <= (n - 1) * 2; r++) regions.push({ x: 0, y: Math.floor((r * h) / 2), width, height: h });
  }
  const start = performance.now();
  for (const region of regions) {
    // With very busy pictures, a few seconds are enough
    if (performance.now() - start > 3000) break;
    for (let n = 0; n < most && found.size < most; n++) {
      const part = crop(left, region);
      const code = jsQR(part.data, part.width, part.height, { inversionAttempts: region === regions[0] ? 'attemptBoth' : 'dontInvert' });
      if (!code) break;
      const bytes = Uint8Array.from(code.binaryData);
      const utf8 = () => { try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('latin1').decode(bytes); } };
      const text = code.data || utf8();
      if (text) found.add(text);
      const l = code.location;
      const corners = [l.topLeftCorner, l.topRightCorner, l.bottomRightCorner, l.bottomLeftCorner];
      const [xs, ys] = [corners.map((p) => p.x + region.x), corners.map((p) => p.y + region.y)];
      const [x0, x1] = [Math.max(0, Math.floor(Math.min(...xs))), Math.min(width, Math.ceil(Math.max(...xs)) + 1)];
      for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(height - 1, Math.ceil(Math.max(...ys))); y++) left.data.fill(255, (y * width + x0) * 4, (y * width + x1) * 4);
    }
  }
  return [...found];
}
