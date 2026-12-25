/** Works on the RGBA pixels of a picture; nothing here needs a browser */
export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
export type Rgb = readonly [number, number, number];
export interface Point {
  x: number;
  y: number;
  /** 1 is the normal thickness */
  force: number;
}

/** The part that has ink. A few loose dots, such as dust in a photo, do not count */
export function inkBox({ data, width, height }: Pixels, margin = 4): Box | null {
  const columns = new Uint32Array(width);
  const rows = new Uint32Array(height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3]! > 100) {
        columns[x]!++;
        rows[y]!++;
      }
  const ends = (line: Uint32Array) => {
    const inked = (n: number) => n >= 2;
    const first = line.findIndex(inked);
    return first === -1 ? null : ([first, line.length - 1 - [...line].reverse().findIndex(inked)] as const);
  };
  const [across, down] = [ends(columns), ends(rows)];
  if (!across || !down) return null;
  const x = Math.max(0, across[0] - margin);
  const y = Math.max(0, down[0] - margin);
  return { x, y, width: Math.min(width, across[1] + margin + 1) - x, height: Math.min(height, down[1] + margin + 1) - y };
}

/** A picture that already has a transparent background needs no cleaning */
export function hasClearBackground({ data }: Pixels): boolean {
  let clear = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]! < 20) clear++;
  return clear > data.length / 4 / 10;
}

/**
 * Makes the paper of a photo transparent. Each area is compared with the brightness of the paper
 * around it, so a shadow over the sheet does not come out as ink. `strength` goes from 0 to 1.
 */
export function paperToInk(source: Pixels, strength: number, color: Rgb | null): Pixels {
  const { data, width, height } = source;
  const cell = Math.max(8, Math.round(Math.max(width, height) / 32));
  const [cols, rows] = [Math.ceil(width / cell), Math.ceil(height / cell)];
  const light = new Float32Array(width * height);
  for (let i = 0; i < light.length; i++) light[i] = 0.299 * data[i * 4]! + 0.587 * data[i * 4 + 1]! + 0.114 * data[i * 4 + 2]!;

  const paper = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const counts = new Uint32Array(256);
      let total = 0;
      for (let y = r * cell; y < Math.min(height, (r + 1) * cell); y++)
        for (let x = c * cell; x < Math.min(width, (c + 1) * cell); x++) {
          counts[Math.round(light[y * width + x]!)]!++;
          total++;
        }
      // The paper is the bright part of the area, leaving out the few brightest dots
      let [level, above] = [255, 0];
      while (level > 0 && (above += counts[level]!) < total * 0.2) level--;
      paper[r * cols + c] = level;
    }
  // An area full of ink takes the brightness of its neighbours
  const smooth = paper.map((_, i) => {
    const [r, c] = [Math.floor(i / cols), i % cols];
    let best = 0;
    for (let y = Math.max(0, r - 1); y <= Math.min(rows - 1, r + 1); y++) for (let x = Math.max(0, c - 1); x <= Math.min(cols - 1, c + 1); x++) best = Math.max(best, paper[y * cols + x]!);
    return best;
  });
  const at = (x: number, y: number) => {
    const [fx, fy] = [Math.max(0, Math.min(cols - 1, x / cell - 0.5)), Math.max(0, Math.min(rows - 1, y / cell - 0.5))];
    const [x0, y0] = [Math.floor(fx), Math.floor(fy)];
    const [x1, y1] = [Math.min(cols - 1, x0 + 1), Math.min(rows - 1, y0 + 1)];
    const [dx, dy] = [fx - x0, fy - y0];
    return (smooth[y0 * cols + x0]! * (1 - dx) + smooth[y0 * cols + x1]! * dx) * (1 - dy) + (smooth[y1 * cols + x0]! * (1 - dx) + smooth[y1 * cols + x1]! * dx) * dy;
  };

  const from = 0.1 + strength * 0.35;
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const around = Math.max(1, at(x, y));
      const dark = (around - light[i]!) / around;
      const cover = Math.max(0, Math.min(1, (dark - from) / 0.18));
      const [red, green, blue] = color ?? [data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!];
      out.set([red, green, blue, cover * data[i * 4 + 3]!], i * 4);
    }
  return { data: out, width, height };
}

/** Fast strokes come out thinner, as with a real pen. Pens that measure pressure use theirs */
export function forceOf(distance: number, ms: number, before: number, pressure?: number): number {
  const wanted = pressure ? 0.4 + pressure * 1.2 : Math.max(0.5, Math.min(1.25, 1.3 - (distance / Math.max(1, ms)) * 0.55));
  return before + (wanted - before) * 0.3;
}
