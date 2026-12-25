import { reencodeImage, svgToPng } from '@/core/files/canvas';
import type { Services } from './toPdf';

/** Gives the page a moment to breathe, so it can be cancelled and does not freeze */
export function breather(): () => Promise<void> {
  let last = performance.now();
  return async () => {
    if (performance.now() - last < 40) return;
    await new Promise((r) => setTimeout(r));
    last = performance.now();
  };
}

/** Fonts from this same site and pictures through the browser's own decoders */
export function webServices(signal: AbortSignal): Services {
  return {
    tick: breather(),
    stopped: () => signal.aborted,
    fonts: async (name) => {
      try {
        const { version } = await import('pdfjs-dist');
        const res = await fetch(`/assets/pdfjs-${version}/${name}`);
        return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
      } catch {
        return null;
      }
    },
    convertImage: async (bytes, type) => {
      if (typeof document === 'undefined') return null;
      const head = new TextDecoder().decode(bytes.subarray(0, 600));
      if (/svg/i.test(type) || /<svg[\s>]/i.test(head)) {
        const text = new TextDecoder().decode(bytes);
        // A drawing that asks for something from another place is not opened
        if (/(?:href|src)\s*=\s*["'](?!#|data:image\/)|url\(\s*["']?(?!#|data:image\/)|<(?:script|foreignObject)/i.test(text)) return null;
        const box = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(text);
        const png = await svgToPng(text, Number(box?.[1]) || 600, Number(box?.[2]) || 400);
        return png === 'unsupported' ? null : png;
      }
      const out = await reencodeImage(bytes, type || 'image/png', { mime: 'image/png', quality: 1, size: (w, h) => {
        const k = Math.min(1, 4000 / Math.max(w, h));
        return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
      } });
      return out === 'unsupported' ? null : out.bytes;
    },
  };
}
