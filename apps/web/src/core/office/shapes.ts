import { kid, kids, nameOf, num, attr, type Xml } from './package';
import type { Outline } from './sheet';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const K = 0.5523;

function ellipse({ x, y, w, h }: Box): Outline {
  const [rx, ry, cx, cy] = [w / 2, h / 2, x + w / 2, y + h / 2];
  return [
    ['M', cx + rx, cy], ['C', cx + rx, cy + ry * K, cx + rx * K, cy + ry, cx, cy + ry], ['C', cx - rx * K, cy + ry, cx - rx, cy + ry * K, cx - rx, cy],
    ['C', cx - rx, cy - ry * K, cx - rx * K, cy - ry, cx, cy - ry], ['C', cx + rx * K, cy - ry, cx + rx, cy - ry * K, cx + rx, cy], ['Z'],
  ];
}
/** A rectangle whose corners may be rounded: top-left, top-right, bottom-right, bottom-left */
function rounded({ x, y, w, h }: Box, r: [number, number, number, number]): Outline {
  const c = 1 - K;
  const [a, b, d, e] = r;
  return [
    ['M', x + a, y], ['L', x + w - b, y], ['C', x + w - b * c, y, x + w, y + b * c, x + w, y + b], ['L', x + w, y + h - d], ['C', x + w, y + h - d * c, x + w - d * c, y + h, x + w - d, y + h],
    ['L', x + e, y + h], ['C', x + e * c, y + h, x, y + h - e * c, x, y + h - e], ['L', x, y + a], ['C', x, y + a * c, x + a * c, y, x + a, y], ['Z'],
  ];
}
const polygon = (b: Box, points: Array<[number, number]>): Outline => [...points.map(([px, py], i): Outline[number] => [i ? 'L' : 'M', b.x + px * b.w, b.y + py * b.h]), ['Z']];
const star = (b: Box, n: number, inner: number): Outline =>
  polygon(b, Array.from({ length: n * 2 }, (_, i) => {
    const [a, r] = [(Math.PI * i) / n - Math.PI / 2, i % 2 ? inner : 0.5];
    return [0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r];
  }));

/** An arc of an ellipse as curves; angles in radians, clockwise */
function arc(cx: number, cy: number, rx: number, ry: number, from: number, sweep: number): Outline {
  const n = Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 2)));
  const step = sweep / n;
  const t = (4 / 3) * Math.tan(step / 4);
  return Array.from({ length: n }, (_, i): Outline[number] => {
    const [a, b] = [from + step * i, from + step * (i + 1)];
    return ['C', cx + rx * (Math.cos(a) - t * Math.sin(a)), cy + ry * (Math.sin(a) + t * Math.cos(a)), cx + rx * (Math.cos(b) + t * Math.sin(b)), cy + ry * (Math.sin(b) - t * Math.cos(b)), cx + rx * Math.cos(b), cy + ry * Math.sin(b)];
  });
}

/** Outline of a DrawingML shape. Shapes that are not listed become their rectangle. */
export function outlineOf(spPr: Xml | undefined, b: Box): { path: Outline; line: boolean } {
  const custom = kid(spPr, 'custGeom');
  if (custom) return { path: customPath(custom, b), line: false };
  const geom = kid(spPr, 'prstGeom');
  const name = attr(geom, 'prst') ?? 'rect';
  const adjust = new Map(kids(kid(geom, 'avLst'), 'gd').map((g) => [attr(g, 'name'), Number(/-?\d+/.exec(attr(g, 'fmla') ?? '')?.[0] ?? 0) / 100_000]));
  const adj = (key: string, or: number) => adjust.get(key) ?? or;
  const small = Math.min(b.w, b.h);
  const [ax, ay] = [small / Math.max(b.w, 0.01), small / Math.max(b.h, 0.01)];
  const shape = (path: Outline) => ({ path, line: false });
  switch (name) {
    case 'line': case 'straightConnector1': return { path: [['M', b.x, b.y], ['L', b.x + b.w, b.y + b.h]], line: true };
    case 'bentConnector2': return { path: [['M', b.x, b.y], ['L', b.x + b.w, b.y], ['L', b.x + b.w, b.y + b.h]], line: true };
    case 'bentConnector3': case 'curvedConnector3': {
      const m = b.x + b.w * adj('adj1', 0.5);
      return { path: [['M', b.x, b.y], ['L', m, b.y], ['L', m, b.y + b.h], ['L', b.x + b.w, b.y + b.h]], line: true };
    }
    case 'ellipse': case 'flowChartConnector': return shape(ellipse(b));
    case 'roundRect': case 'flowChartAlternateProcess': case 'wedgeRoundRectCallout': {
      const r = Math.min(0.5, name === 'wedgeRoundRectCallout' ? adj('adj3', 0.16667) : adj('adj', 0.16667)) * small;
      return shape(rounded(b, [r, r, r, r]));
    }
    case 'flowChartTerminator': return shape(rounded(b, [small / 2, small / 2, small / 2, small / 2]));
    case 'round1Rect': return shape(rounded(b, [0, adj('adj', 0.16667) * small, 0, 0]));
    case 'round2SameRect': {
      const [r, s] = [adj('adj1', 0.16667) * small, adj('adj2', 0) * small];
      return shape(rounded(b, [r, r, s, s]));
    }
    case 'triangle': case 'flowChartExtract': return shape(polygon(b, [[adj('adj', 0.5), 0], [1, 1], [0, 1]]));
    case 'rtTriangle': return shape(polygon(b, [[0, 0], [1, 1], [0, 1]]));
    case 'diamond': case 'flowChartDecision': return shape(polygon(b, [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]]));
    case 'parallelogram': case 'flowChartInputOutput': {
      const d = name === 'parallelogram' ? adj('adj', 0.25) * ax : 0.2;
      return shape(polygon(b, [[d, 0], [1, 0], [1 - d, 1], [0, 1]]));
    }
    case 'trapezoid': {
      const d = adj('adj', 0.25) * ax;
      return shape(polygon(b, [[d, 0], [1 - d, 0], [1, 1], [0, 1]]));
    }
    case 'hexagon': {
      const d = adj('adj', 0.25) * ax;
      return shape(polygon(b, [[d, 0], [1 - d, 0], [1, 0.5], [1 - d, 1], [d, 1], [0, 0.5]]));
    }
    case 'octagon': {
      const [dx, dy] = [adj('adj', 0.29289) * ax, adj('adj', 0.29289) * ay];
      return shape(polygon(b, [[dx, 0], [1 - dx, 0], [1, dy], [1, 1 - dy], [1 - dx, 1], [dx, 1], [0, 1 - dy], [0, dy]]));
    }
    case 'pentagon': return shape(polygon(b, [[0.5, 0], [1, 0.382], [0.809, 1], [0.191, 1], [0, 0.382]]));
    case 'homePlate': {
      const d = 1 - adj('adj', 0.5) * ax;
      return shape(polygon(b, [[0, 0], [d, 0], [1, 0.5], [d, 1], [0, 1]]));
    }
    case 'chevron': {
      const d = adj('adj', 0.5) * ax;
      return shape(polygon(b, [[0, 0], [1 - d, 0], [1, 0.5], [1 - d, 1], [0, 1], [d, 0.5]]));
    }
    case 'rightArrow': case 'leftArrow': {
      const [t, d] = [(1 - adj('adj1', 0.5)) / 2, 1 - adj('adj2', 0.5) * ax];
      const p: Array<[number, number]> = [[0, t], [d, t], [d, 0], [1, 0.5], [d, 1], [d, 1 - t], [0, 1 - t]];
      return shape(polygon(b, name === 'rightArrow' ? p : p.map(([x, y]) => [1 - x, y])));
    }
    case 'downArrow': case 'upArrow': {
      const [t, d] = [(1 - adj('adj1', 0.5)) / 2, 1 - adj('adj2', 0.5) * ay];
      const p: Array<[number, number]> = [[t, 0], [t, d], [0, d], [0.5, 1], [1, d], [1 - t, d], [1 - t, 0]];
      return shape(polygon(b, name === 'downArrow' ? p : p.map(([x, y]) => [x, 1 - y])));
    }
    case 'leftRightArrow': {
      const [t, d] = [(1 - adj('adj1', 0.5)) / 2, adj('adj2', 0.5) * ax];
      return shape(polygon(b, [[0, 0.5], [d, 0], [d, t], [1 - d, t], [1 - d, 0], [1, 0.5], [1 - d, 1], [1 - d, 1 - t], [d, 1 - t], [d, 1]]));
    }
    case 'plus': case 'mathPlus': {
      const [dx, dy] = [adj('adj', 0.25) * ax, adj('adj', 0.25) * ay];
      return shape(polygon(b, [[dx, 0], [1 - dx, 0], [1 - dx, dy], [1, dy], [1, 1 - dy], [1 - dx, 1 - dy], [1 - dx, 1], [dx, 1], [dx, 1 - dy], [0, 1 - dy], [0, dy], [dx, dy]]));
    }
    case 'star4': return shape(star(b, 4, 0.19));
    case 'star5': return shape(star(b, 5, 0.19));
    case 'star6': return shape(star(b, 6, 0.29));
    case 'star8': return shape(star(b, 8, 0.375));
    case 'donut': {
      const d = adj('adj', 0.25) * small;
      const hole = ellipse({ x: b.x + d, y: b.y + d, w: b.w - 2 * d, h: b.h - 2 * d });
      // The inner circle runs the other way so it stays empty
      return shape([...ellipse(b), ...reverse(hole)]);
    }
    default: return shape(polygon(b, [[0, 0], [1, 0], [1, 1], [0, 1]]));
  }
}

function reverse(path: Outline): Outline {
  const points: Array<[number, number]> = [];
  for (const s of path) {
    if (s[0] === 'M' || s[0] === 'L') points.push([s[1], s[2]]);
    else if (s[0] === 'C') points.push([s[1], s[2]], [s[3], s[4]], [s[5], s[6]]);
  }
  points.reverse();
  const out: Outline = [['M', ...points[0]!]];
  for (let i = 1; i + 2 < points.length; i += 3) out.push(['C', ...points[i]!, ...points[i + 1]!, ...points[i + 2]!]);
  return [...out, ['Z']];
}

function customPath(geom: Xml, b: Box): Outline {
  const out: Outline = [];
  for (const p of kids(kid(geom, 'pathLst'), 'path')) {
    const [kx, ky] = [b.w / (num(p, 'w') || b.w * 12_700), b.h / (num(p, 'h') || b.h * 12_700)];
    let [x, y] = [b.x, b.y];
    const points = (e: Xml) => kids(e, 'pt').map((q): [number, number] => [b.x + (num(q, 'x') ?? 0) * kx, b.y + (num(q, 'y') ?? 0) * ky]);
    for (const c of kids(p)) {
      const pts = points(c);
      const kind = nameOf(c);
      if (kind === 'close') out.push(['Z']);
      else if (kind === 'arcTo') {
        const angle = (key: string) => ((num(c, key) ?? 0) / 60_000) * (Math.PI / 180);
        const [rx, ry, from, sweep] = [(num(c, 'wR') ?? 0) * kx, (num(c, 'hR') ?? 0) * ky, angle('stAng'), angle('swAng')];
        const [cx, cy] = [x - rx * Math.cos(from), y - ry * Math.sin(from)];
        out.push(...arc(cx, cy, rx, ry, from, sweep));
        [x, y] = [cx + rx * Math.cos(from + sweep), cy + ry * Math.sin(from + sweep)];
      } else if (pts.length) {
        if (kind === 'moveTo') out.push(['M', ...pts[0]!]);
        else if (kind === 'lnTo') out.push(['L', ...pts[0]!]);
        else if (kind === 'cubicBezTo' && pts.length === 3) out.push(['C', ...pts[0]!, ...pts[1]!, ...pts[2]!]);
        else if (kind === 'quadBezTo' && pts.length === 2) {
          const [q, e] = pts as [[number, number], [number, number]];
          out.push(['C', x + (2 / 3) * (q[0] - x), y + (2 / 3) * (q[1] - y), e[0] + (2 / 3) * (q[0] - e[0]), e[1] + (2 / 3) * (q[1] - e[1]), ...e]);
        }
        [x, y] = pts[pts.length - 1]!;
      }
    }
  }
  return out;
}
