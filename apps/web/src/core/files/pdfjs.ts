import { AnnotationMode, getDocument, GlobalWorkerOptions, version, type PDFDocumentProxy } from 'pdfjs-dist';
import PdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?worker';

export { AnnotationMode };
export type { PDFDocumentProxy };

/** Opens a PDF for display. The bytes are copied because pdf.js keeps the buffer it receives. */
export function openPdfView(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  GlobalWorkerOptions.workerPort ??= new PdfWorker();
  const assets = new URL(`/assets/pdfjs-${version}/`, location.origin).href;
  return getDocument({
    data: bytes.slice(),
    standardFontDataUrl: assets,
    wasmUrl: assets,
    useWasm: false,
    disableWorkerRendering: true,
    verbosity: 0,
  }).promise;
}
