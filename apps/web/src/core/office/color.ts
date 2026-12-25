import { attr, kid, kids, nameOf, num, type Xml } from './package';

/** Colours travel as six lowercase hex digits, without # */
export type Rgb = [number, number, number];
export const toRgb = (hex: string): Rgb => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0) as Rgb;
export const toHex = (c: readonly number[]): string => c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
export const isHex = (v: string | undefined): v is string => v !== undefined && /^[0-9a-f]{6}$/i.test(v);
/** Perceived brightness from 0 to 1 */
export const brightness = (hex: string): number => {
  const [r, g, b] = toRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
};

function toHsl([r, g, b]: Rgb): [number, number, number] {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const [max, min] = [Math.max(R, G, B), Math.min(R, G, B)];
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === R ? ((G - B) / d + 6) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [h / 6, s, l];
}
function fromHsl([h, s, l]: [number, number, number]): Rgb {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [f(0), f(8), f(4)];
}
export function withLuminance(hex: string, change: (l: number) => number): string {
  const [h, s, l] = toHsl(toRgb(hex));
  return toHex(fromHsl([h, s, Math.min(1, Math.max(0, change(l)))]));
}
/** Excel's tint: negative darkens, positive lightens */
export const tint = (hex: string, t: number): string => withLuminance(hex, (l) => (t < 0 ? l * (1 + t) : l * (1 - t) + t));

// Office mixes shades and tints in linear light
const toLinear = (v: number): number => (v <= 10.31475 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const fromLinear = (v: number): number => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

const PRESETS: Record<string, string> = {
  black: '000000', white: 'ffffff', red: 'ff0000', green: '008000', blue: '0000ff', yellow: 'ffff00', gray: '808080', grey: '808080',
  orange: 'ffa500', purple: '800080', darkblue: '00008b', darkred: '8b0000', darkgreen: '006400', lightgray: 'd3d3d3', cyan: '00ffff', magenta: 'ff00ff',
};

export interface Theme {
  colors: Record<string, string>;
  major: string;
  minor: string;
}
const OFFICE: Record<string, string> = {
  dk1: '000000', lt1: 'ffffff', dk2: '44546a', lt2: 'e7e6e6', accent1: '4472c4', accent2: 'ed7d31',
  accent3: 'a5a5a5', accent4: 'ffc000', accent5: '5b9bd5', accent6: '70ad47', hlink: '0563c1', folHlink: '954f72',
};
export function readTheme(root: Xml | undefined): Theme {
  const el = kid(root, 'themeElements');
  const colors = { ...OFFICE };
  for (const c of kids(kid(el, 'clrScheme'))) {
    const v = kids(c)[0];
    const hex = attr(v, 'lastClr') ?? attr(v, 'val');
    if (isHex(hex)) colors[nameOf(c)] = hex.toLowerCase();
  }
  const face = (kind: string) => attr(kid(kid(kid(el, 'fontScheme'), kind), 'latin'), 'typeface') || 'Calibri';
  return { colors, major: face('majorFont'), minor: face('minorFont') };
}

export interface Paint {
  color: string;
  opacity: number;
}
/** Resolves a DrawingML colour, including theme names and luminance changes */
export function drawingColor(holder: Xml | undefined, theme: Theme, map: Record<string, string> = {}, placeholder?: string): Paint | undefined {
  const c = kids(holder).find((x) => /Clr$/.test(nameOf(x)));
  if (!c) return undefined;
  const val = attr(c, 'val') ?? '';
  const alias: Record<string, string> = { tx1: 'dk1', bg1: 'lt1', tx2: 'dk2', bg2: 'lt2', ...map };
  let hex =
    nameOf(c) === 'srgbClr' ? val
    : nameOf(c) === 'sysClr' ? (attr(c, 'lastClr') ?? (val === 'window' ? 'ffffff' : '000000'))
    : nameOf(c) === 'prstClr' ? PRESETS[val.toLowerCase()]
    : val === 'phClr' ? placeholder
    : theme.colors[alias[val] ?? val];
  if (!isHex(hex)) return undefined;
  hex = hex.toLowerCase();
  let opacity = 1;
  for (const m of kids(c)) {
    const v = (num(m, 'val') ?? 0) / 100_000;
    if (nameOf(m) === 'lumMod') hex = withLuminance(hex, (l) => l * v);
    else if (nameOf(m) === 'lumOff') hex = withLuminance(hex, (l) => l + v);
    else if (nameOf(m) === 'shade') hex = toHex(toRgb(hex).map((x) => fromLinear(toLinear(x) * v)));
    else if (nameOf(m) === 'tint') hex = toHex(toRgb(hex).map((x) => fromLinear(1 - (1 - toLinear(x)) * v)));
    else if (nameOf(m) === 'alpha') opacity = v;
  }
  return { color: hex, opacity };
}
