import { imagePixels } from '@/core/files/canvas';
import type { InputFile } from '@/core/schema/schemaTool';
import type { Pixels } from './find';

/** Reads the codes of a picture outside of the page, which would stop responding with some photos */
export async function readCodes(file: InputFile, signal: AbortSignal): Promise<string[]> {
  const worker = new Worker(new URL('./qr.worker.ts', import.meta.url), { type: 'module' });
  const ask = (picture: Pixels, parts: boolean) => new Promise<string[]>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<string[]>) => resolve(e.data);
    worker.onerror = () => reject(new Error('QR reader'));
    signal.addEventListener('abort', () => resolve([]), { once: true });
    worker.postMessage({ picture, parts }, [picture.data.buffer]);
  });
  const look = async (side: number, parts = false) => (signal.aborted ? [] : ask(await imagePixels(file.bytes, file.type, side), parts));
  try {
    let codes: string[] = [];
    // Large photos are read better, and much faster, at a smaller size
    for (const side of [1000, 500, 2000]) if (codes.length === 0) codes = await look(side);
    // Several codes together confuse the reader: it also looks part by part
    return [...new Set([...codes, ...(await look(1000, true))])];
  } finally {
    worker.terminate();
  }
}
