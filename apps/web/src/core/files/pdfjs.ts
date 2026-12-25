import { AnnotationMode, getDocument, GlobalWorkerOptions, version, type PDFDocumentProxy } from 'pdfjs-dist';
import PdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?worker';

export { AnnotationMode };
export type { PDFDocumentProxy };

/**
 * Opens a PDF for display. The bytes are copied because pdf.js keeps the buffer it receives.
 * `fontNames` also asks for the real names of the fonts, needed to write documents.
 */
export function openPdfView(bytes: Uint8Array, fontNames = false, password?: string): Promise<PDFDocumentProxy> {
  GlobalWorkerOptions.workerPort ??= new PdfWorker();
  const assets = new URL(`/assets/pdfjs-${version}/`, location.origin).href;
  return getDocument({
    data: bytes.slice(),
    password,
    standardFontDataUrl: assets,
    wasmUrl: assets,
    useWasm: false,
    disableWorkerRendering: true,
    fontExtraProperties: fontNames,
    verbosity: 0,
  }).promise;
}
