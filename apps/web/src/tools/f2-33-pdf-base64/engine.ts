import { fail, ok, type ToolResult } from '@/core/contracts';
import { cleanBase64, detectFormat } from '@/core/files/base64Text';
import { formatBytes, LIMITS } from '@/core/limits';
import { ES, type InputFile, type OutputFile, type Tr } from '@/core/schema/schemaTool';
import { sanitizeFileName } from '@/core/security';
import { decodeBase64ToBytes, encodeBytesToBase64Raw, type Base64ErrorDetails } from '@/tools/f1-11-base64-codec/engine';

export type Shape = 'plain' | 'data' | 'lines';
const PDF = 'application/pdf';
const isPdf = (b: Uint8Array) => pdfStart(b) !== -1;

/** Some programs write a few bytes before the PDF, and readers accept it */
function pdfStart(b: Uint8Array): number {
  const last = Math.min(b.length - 5, 1024);
  for (let i = 0; i <= last; i++) if (b[i] === 0x25 && b[i + 1] === 0x50 && b[i + 2] === 0x44 && b[i + 3] === 0x46 && b[i + 4] === 0x2d) return i;
  return -1;
}

export function pdfToBase64(file: InputFile | undefined, shape: Shape, tr: Tr = ES): ToolResult<{ text: string; before: number; after: number }> {
  if (!file) return fail('COUNT', tr('Agrega un PDF.', 'Add a PDF.'));
  if (!isPdf(file.bytes)) return fail('FORMAT', tr(`'${file.name}' no es un PDF. Para otros archivos usa la herramienta Base64.`, `'${file.name}' is not a PDF. For other files use the Base64 tool.`));
  const body = encodeBytesToBase64Raw(file.bytes, { lineWrap76: shape === 'lines' });
  const text = shape === 'data' ? `data:${PDF};base64,${body}` : body;
  return ok({ text, before: file.bytes.length, after: text.length });
}

function reason(code: string, d: Base64ErrorDetails, tr: Tr): string {
  if (code === 'FILE_TOO_LARGE') return tr(`El PDF pesa más de ${formatBytes(LIMITS.MAX_FILE_BYTES)}.`, `The PDF is larger than ${formatBytes(LIMITS.MAX_FILE_BYTES)}.`);
  if (code === 'INVALID_BASE64_CHAR')
    return tr(
      `El carácter "${d.character ?? '?'}" en la posición ${(d.offset ?? 0) + 1} no pertenece a un código Base64. Revisa que hayas copiado solo el código.`,
      `The character "${d.character ?? '?'}" at position ${(d.offset ?? 0) + 1} does not belong to a Base64 code. Check that you copied only the code.`
    );
  return tr('El código está incompleto: faltan caracteres al final. Cópialo de nuevo completo.', 'The code is incomplete: characters are missing at the end. Copy all of it again.');
}

export function base64ToPdf(pasted: string, file: InputFile | undefined, name: string, tr: Tr = ES): ToolResult<{ file: OutputFile }> {
  const text = file ? new TextDecoder().decode(file.bytes) : pasted;
  if (file && isPdf(file.bytes)) return fail('FORMAT', tr(`'${file.name}' ya es un PDF.`, `'${file.name}' is already a PDF.`));
  if (!text.trim()) return fail('EMPTY_INPUT', tr('Pega el código Base64 o elige el archivo que lo contiene.', 'Paste the Base64 code or choose the file that contains it.'));
  const { body } = cleanBase64(text);
  const urlSafe = /[-_]/.test(body);
  const decoded = decodeBase64ToBytes(body, { variant: urlSafe ? 'url-safe' : 'standard' });
  if (!decoded.ok) return fail(decoded.code, decoded.code === 'EMPTY_INPUT' ? tr('No hay código después del prefijo.', 'There is no code after the prefix.') : reason(decoded.code, (decoded.details ?? {}) as Base64ErrorDetails, tr));
  const { bytes } = decoded.data;
  const start = pdfStart(bytes);
  if (start === -1) {
    const other = detectFormat(bytes);
    return fail(
      'FORMAT',
      other
        ? tr(`El código es válido, pero contiene un archivo .${other.extension}, no un PDF. Usa la herramienta Base64 para recuperarlo.`, `The code is valid, but it holds a .${other.extension} file, not a PDF. Use the Base64 tool to recover it.`)
        : tr('El código es válido, pero lo que contiene no es un PDF.', 'The code is valid, but what it holds is not a PDF.')
    );
  }
  const tail = new TextDecoder('latin1').decode(bytes.subarray(-2048));
  const warnings = tail.includes('%%EOF') ? [] : [tr('El PDF parece incompleto: quizá falta la última parte del código.', 'The PDF looks incomplete: the last part of the code may be missing.')];
  const fallback = file ? file.name.replace(/(?:\.pdf)?(?:\.(?:b64|base64))?(?:\.txt)?$/i, '') : '';
  const base = (name.trim() || fallback || tr('documento', 'document')).replace(/\.pdf$/i, '').slice(0, 100);
  return ok({ file: { name: sanitizeFileName(`${base}.pdf`, 'documento.pdf'), bytes: start ? bytes.slice(start) : bytes, mime: PDF } }, warnings);
}
