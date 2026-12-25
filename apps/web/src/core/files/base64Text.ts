import { sniffType } from './binary';

/** Everything a Base64 text usually comes wrapped in, already removed */
export interface CleanBase64 {
  body: string;
  /** Declared by a `data:` prefix. It is only a hint: the content decides */
  mime: string | null;
}

const PREFIX = /data:([\w.+-]+\/[\w.+-]+)?(?:;[\w.+-]+=[^;,"']*)*;base64,/i;
const CLOSING = ['"', "'", '`', ')', '<', '>'];

/**
 * Finds the Base64 inside what people really paste: with a `data:` prefix, inside an HTML or CSS
 * attribute, between quotes, or with the escapes of a JSON text. The rest is left to the decoder,
 * which explains what is wrong.
 */
export function cleanBase64(text: string): CleanBase64 {
  // The prefix is at the beginning; a whole file is never searched with an expression
  const found = PREFIX.exec(text.slice(0, 4096));
  let start = found ? found.index + found[0].length : 0;
  let end = text.length;
  if (found) {
    for (const c of CLOSING) {
      const at = text.indexOf(c, start);
      if (at !== -1 && at < end) end = at;
    }
  } else {
    while (start < end && text.charCodeAt(start) <= 32) start++;
    while (end > start && text.charCodeAt(end - 1) <= 32) end--;
    const quote = text[start];
    if (end - start > 1 && (quote === '"' || quote === "'" || quote === '`') && text[end - 1] === quote) {
      start++;
      end--;
    }
  }
  let body = text.slice(start, end);
  if (body.includes('\\')) body = body.replace(/\\[rnt]/g, '').replace(/\\\//g, '/');
  return { body, mime: found?.[1]?.toLowerCase() ?? null };
}

export interface FileFormat {
  extension: string;
  mime: string;
}

const OFFICE = 'application/vnd.openxmlformats-officedocument.';
const format = (extension: string, mime: string): FileFormat => ({ extension, mime });

/** Recognizes a file by its content. Text has no mark of its own, so it gives null */
export function detectFormat(b: Uint8Array): FileFormat | null {
  const at = (i: number, s: string) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
  switch (sniffType(b)) {
    case 'pdf': return format('pdf', 'application/pdf');
    case 'png': return format('png', 'image/png');
    case 'jpeg': return format('jpg', 'image/jpeg');
    case 'webp': return format('webp', 'image/webp');
    case 'gif': return format('gif', 'image/gif');
    case 'zip': {
      // The names of the parts are written in the open, near the beginning or in the index at the end
      const latin = new TextDecoder('latin1');
      const names = latin.decode(b.subarray(0, 65_536)) + latin.decode(b.subarray(-65_536));
      if (names.includes('word/')) return format('docx', `${OFFICE}wordprocessingml.document`);
      if (names.includes('xl/')) return format('xlsx', `${OFFICE}spreadsheetml.sheet`);
      if (names.includes('ppt/')) return format('pptx', `${OFFICE}presentationml.presentation`);
      return format('zip', 'application/zip');
    }
    default:
  }
  if (at(0, 'BM') && b.length > 54 && b[14] === 40) return format('bmp', 'image/bmp');
  if (at(0, '\x00\x00\x01\x00')) return format('ico', 'image/x-icon');
  if (at(4, 'ftyp')) return at(8, 'M4A') ? format('m4a', 'audio/mp4') : at(8, 'heic') ? format('heic', 'image/heic') : at(8, 'avif') ? format('avif', 'image/avif') : format('mp4', 'video/mp4');
  if (at(0, 'ID3') || (b[0] === 0xff && [0xfb, 0xf3, 0xf2].includes(b[1]!))) return format('mp3', 'audio/mpeg');
  if (at(0, 'RIFF') && at(8, 'WAVE')) return format('wav', 'audio/wav');
  if (at(0, 'OggS')) return format('ogg', 'audio/ogg');
  if (at(0, 'fLaC')) return format('flac', 'audio/flac');
  if (at(0, 'Rar!')) return format('rar', 'application/vnd.rar');
  if (at(0, '7z\xbc\xaf\x27\x1c')) return format('7z', 'application/x-7z-compressed');
  if (at(0, '\x1f\x8b')) return format('gz', 'application/gzip');
  return null;
}
