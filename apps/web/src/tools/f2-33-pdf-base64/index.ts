import { formatBytes } from '@/core/limits';
import { defineSchemaTool, fileFrom, mapResult } from '@/core/schema/schemaTool';
import type { Shape } from './engine';

const PDF = 'application/pdf';
const sample = async () => (await import('@/tools/f2-18-pdf-tools/engine')).samplePdf('Ejemplo', 2);

export const f233aTool = defineSchemaTool({
  id: 'F2-33A', slug: 'pdf-a-base64', category: 'pdf', phase: 2, mode: 'manual',
  title: ['PDF a Base64', 'PDF to Base64'],
  description: ['Convierte un PDF en texto Base64 para guardarlo en una base de datos, enviarlo a una API o ponerlo en una página web.', 'Turns a PDF into Base64 text to store it in a database, send it to an API or place it in a web page.'],
  keywords: ['pdf', 'base64', 'codificar', 'encode', 'texto', 'api', 'data uri'],
  icon: 'Binary',
  sensitive: true,
  fileName: 'pdf-base64.txt',
  fields: [
    {
      key: 'shape', kind: 'select', label: ['Formato del código', 'Code format'],
      options: [
        ['plain', ['Solo el código', 'Just the code']],
        ['data', ['Con prefijo data: (para páginas web)', 'With data: prefix (for web pages)']],
        ['lines', ['En renglones de 76 letras (para correo)', 'In lines of 76 letters (for email)']],
      ],
    },
    { key: 'file', kind: 'files', accept: `.pdf,${PDF}`, label: ['Archivo PDF', 'PDF file'], help: ['Hasta 25 MiB. El código pesa cerca de un tercio más que el PDF.', 'Up to 25 MiB. The code is about a third larger than the PDF.'] },
  ],
  sample: async () => ({ file: [fileFrom('ejemplo.pdf', await sample(), PDF)] }),
  run: async (v, { tr }) => {
    const { pdfToBase64 } = await import('./engine');
    return mapResult(pdfToBase64(v.files('file')[0], v.str('shape') as Shape, tr), (r) => ({
      text: r.text,
      stats: [[tr('PDF', 'PDF'), formatBytes(r.before)] as const, [tr('Código', 'Code'), formatBytes(r.after)] as const],
      links: ['base64-a-pdf'],
    }));
  },
});

export const f233bTool = defineSchemaTool({
  id: 'F2-33B', slug: 'base64-a-pdf', category: 'pdf', phase: 2, mode: 'manual',
  title: ['Base64 a PDF', 'Base64 to PDF'],
  description: ['Recupera el PDF que está guardado como texto Base64, lo muestra en grande y te deja descargarlo.', 'Recovers the PDF stored as Base64 text, shows it large and lets you download it.'],
  keywords: ['base64', 'pdf', 'decodificar', 'decode', 'recuperar', 'ver', 'data uri'],
  icon: 'FileOutput',
  sensitive: true,
  fields: [
    { key: 'name', kind: 'text', label: ['Nombre del PDF (opcional)', 'PDF name (optional)'], placeholder: 'documento' },
    { key: 'text', kind: 'textarea', rows: 8, label: ['Código Base64', 'Base64 code'], placeholder: 'JVBERi0xLjcK…', help: ['Con o sin el prefijo data:application/pdf;base64,', 'With or without the data:application/pdf;base64, prefix'] },
    { key: 'file', kind: 'files', accept: '.txt,.b64,.base64,text/plain', label: ['O un archivo que lo contenga', 'Or a file that contains it'], help: ['Conviene para códigos muy largos. Si eliges un archivo, se usa en lugar del texto.', 'Better for very long codes. If you choose a file, it is used instead of the text.'] },
  ],
  sample: async () => {
    const { pdfToBase64 } = await import('./engine');
    const r = pdfToBase64(fileFrom('ejemplo.pdf', await sample(), PDF), 'data');
    return { name: 'ejemplo', text: r.ok ? r.data.text : '' };
  },
  run: async (v, { tr }) => {
    const { base64ToPdf } = await import('./engine');
    return mapResult(base64ToPdf(v.str('text'), v.files('file')[0], v.str('name'), tr), (r) => ({ files: [r.file], links: ['pdf-a-base64'] }));
  },
});
