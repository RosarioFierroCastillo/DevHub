import type { Point, Rgb } from './ink';
import { hasClearBackground, inkBox, paperToInk, type Pixels } from './ink';

export interface Signature {
  url: string;
  png: Uint8Array;
  width: number;
  height: number;
}
export const INKS: Record<'black' | 'blue', Rgb> = { black: [17, 17, 24], blue: [22, 56, 160] };
export const css = (c: Rgb) => `rgb(${c.join(' ')})`;
/** Width of the drawing area that the points refer to */
export const PAD = 1000;
export const PAD_HEIGHT = 420;
const SHARP = 2;

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return { canvas, pen: canvas.getContext('2d', { willReadFrequently: true })! };
}

export function drawStrokes(pen: CanvasRenderingContext2D, strokes: Point[][], scale: number, color: Rgb, thickness: number): void {
  pen.save();
  pen.scale(scale, scale);
  pen.strokeStyle = pen.fillStyle = css(color);
  pen.lineCap = pen.lineJoin = 'round';
  for (const s of strokes) {
    const first = s[0]!;
    if (s.length === 1) {
      pen.beginPath();
      pen.arc(first.x, first.y, thickness * 0.7, 0, Math.PI * 2);
      pen.fill();
      continue;
    }
    // Curves through the middle of each pair of points, so the corners do not show
    let from = first;
    for (let i = 1; i < s.length; i++) {
      const [a, b] = [s[i - 1]!, s[i]!];
      const to = i === s.length - 1 ? b : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, force: b.force };
      pen.beginPath();
      pen.lineWidth = thickness * b.force;
      pen.moveTo(from.x, from.y);
      pen.quadraticCurveTo(a.x, a.y, to.x, to.y);
      pen.stroke();
      from = to;
    }
  }
  pen.restore();
}

async function finish(canvas: HTMLCanvasElement, pen: CanvasRenderingContext2D): Promise<Signature | null> {
  const box = inkBox(pen.getImageData(0, 0, canvas.width, canvas.height));
  if (!box) return null;
  const cut = surface(box.width, box.height);
  cut.pen.drawImage(canvas, -box.x, -box.y);
  const blob = await new Promise<Blob | null>((done) => cut.canvas.toBlob(done, 'image/png'));
  return blob && { url: URL.createObjectURL(blob), png: new Uint8Array(await blob.arrayBuffer()), width: box.width, height: box.height };
}

export function fromStrokes(strokes: Point[][], color: Rgb, thickness: number): Promise<Signature | null> {
  const { canvas, pen } = surface(PAD * SHARP, PAD_HEIGHT * SHARP);
  drawStrokes(pen, strokes, SHARP, color, thickness);
  return finish(canvas, pen);
}

export const HAND = "'Segoe Script', 'Snell Roundhand', 'Dancing Script', 'Brush Script MT', cursive";
export function fromName(name: string, color: Rgb): Promise<Signature | null> {
  const font = `160px ${HAND}`;
  const probe = surface(1, 1).pen;
  probe.font = font;
  const { canvas, pen } = surface(Math.min(6000, probe.measureText(name).width + 200), 400);
  pen.font = font;
  pen.fillStyle = css(color);
  pen.textBaseline = 'middle';
  pen.fillText(name, 100, 200);
  return finish(canvas, pen);
}

/** Opens the photo upright and no larger than needed for a signature */
export async function readPhoto(file: File): Promise<Pixels> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(image.width, image.height));
  const { canvas, pen } = surface(image.width * scale, image.height * scale);
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return pen.getImageData(0, 0, canvas.width, canvas.height);
}
export function fromPhoto(photo: Pixels, strength: number, color: Rgb | null): Promise<Signature | null> {
  const clean = hasClearBackground(photo) ? photo : paperToInk(photo, strength, color);
  const { canvas, pen } = surface(clean.width, clean.height);
  pen.putImageData(new ImageData(new Uint8ClampedArray(clean.data), clean.width, clean.height), 0, 0);
  return finish(canvas, pen);
}
