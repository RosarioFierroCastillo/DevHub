import {
  PDFArray, PDFCatalog, PDFDict, PDFDocument, PDFHexString, PDFName, PDFPageLeaf, PDFPageTree, PDFParser, PDFStream, PDFString,
  type PDFContext, type PDFObject, type PDFRef,
} from '@cantoo/pdf-lib';
import { fail, ok, type ToolResult } from '@/core/contracts';
import { sniffType, toHex } from '@/core/files/binary';
import { ES, type InputFile, type OutputFile, type Tr } from '@/core/schema/schemaTool';

const PDF_MIME = 'application/pdf';
const name = (n: string) => PDFName.of(n);

interface Reader {
  cryptoFactory?: { createCipherTransform(object: number, generation: number): { decryptBytes(b: Uint8Array): Uint8Array } };
  parseString(ref?: PDFRef): PDFString | PDFHexString;
}
/**
 * The library puts decrypted strings back without protecting their parentheses and backslashes,
 * which breaks texts such as "a (b". Keeping them as hexadecimal avoids it.
 */
const reader = PDFParser.prototype as unknown as Reader;
const parseString = reader.parseString;
reader.parseString = function (this: Reader, ref) {
  const raw = parseString.call(this);
  if (!this.cryptoFactory || !ref) return raw;
  const clear = this.cryptoFactory.createCipherTransform(ref.objectNumber, ref.generationNumber).decryptBytes(raw.asBytes());
  return PDFHexString.of(toHex(Uint8Array.from(clear)));
};

const load = (bytes: Uint8Array, password?: string) => PDFDocument.load(bytes, { password, ignoreEncryption: password === undefined, updateMetadata: false, parseSpeed: 200 });

/** Opens a PDF that has a password. Returns null when the password is not the right one */
async function unlock(bytes: Uint8Array, locked: PDFDocument, password: string): Promise<PDFDocument | null> {
  try {
    const doc = await load(bytes, password);
    // The index of the file is never encrypted, but the library reads it as if it were: it loses the
    // title and guesses the root. The good ones are those of the first reading
    const { Root, Info, ID } = locked.context.trailerInfo;
    Object.assign(doc.context.trailerInfo, { Root, Info, ID });
    (doc as { catalog: PDFCatalog }).catalog = doc.context.lookup(Root) as PDFCatalog;
    return doc;
  } catch (e) {
    if (/password/i.test(String(e))) return null;
    throw e;
  }
}

/**
 * The library only encrypts streams, and these objects are written outside of them: without this
 * their texts would be readable in the file and unreadable in the viewer.
 */
function encryptLooseStrings(context: PDFContext): void {
  const inSig = (d: PDFDict) => d.lookup(name('Type')) === name('Sig');
  for (const [ref, object] of context.enumerateIndirectObjects()) {
    if (ref === context.trailerInfo.Encrypt) continue;
    const loose = object instanceof PDFStream || object instanceof PDFCatalog || object instanceof PDFPageTree || object instanceof PDFPageLeaf || ref.generationNumber !== 0 || (object instanceof PDFDict && inSig(object));
    if (!loose) continue;
    const encrypt = context.security!.getEncryptFn(ref.objectNumber, ref.generationNumber);
    const swap = (o: PDFObject): PDFObject => {
      if (o instanceof PDFString || o instanceof PDFHexString) return PDFHexString.of(toHex(encrypt(o.asBytes())));
      if (o instanceof PDFDict) for (const [k, v] of o.entries()) {
        if (!(k === name('Contents') && inSig(o))) o.set(k, swap(v));
      }
      else if (o instanceof PDFArray) for (let i = 0; i < o.size(); i++) o.set(i, swap(o.get(i)));
      return o;
    };
    const top = swap(object instanceof PDFStream ? object.dict : object);
    if (top !== object && !(object instanceof PDFStream)) context.assign(ref, top);
  }
}

export interface Protection {
  password: string;
  repeat: string;
  print: boolean;
  copy: boolean;
}
async function open(file: InputFile | undefined, tr: Tr): Promise<ToolResult<{ file: InputFile; doc: PDFDocument }>> {
  if (!file) return fail('COUNT', tr('Agrega un PDF.', 'Add a PDF.'));
  if (sniffType(file.bytes) !== 'pdf') return fail('TYPE', tr(`'${file.name}' no es un PDF.`, `'${file.name}' is not a PDF.`));
  try {
    return ok({ file, doc: await load(file.bytes) });
  } catch {
    return damaged(file, tr);
  }
}
const damaged = (f: InputFile, tr: Tr) => fail('DAMAGED', tr(`'${f.name}' está dañado o usa un formato no compatible.`, `'${f.name}' is damaged or uses an unsupported format.`));
const rename = (f: InputFile, ending: string) => `${f.name.replace(/\.pdf$/i, '').slice(0, 100)}-${ending}.pdf`;
/** The document is written again, which a digital signature does not survive */
const signedNote = (f: InputFile, tr: Tr) => (new TextDecoder('latin1').decode(f.bytes).includes('/ByteRange') ? [tr('Este PDF tiene firma digital: el archivo nuevo ya no conserva su validez.', 'This PDF is digitally signed: the new file does not keep its validity.')] : []);

export async function addPassword(input: InputFile | undefined, o: Protection, tr: Tr = ES): Promise<ToolResult<{ file: OutputFile; pages: number }>> {
  const source = await open(input, tr);
  if (!source.ok) return source;
  const { file, doc } = source.data;
  if (doc.isEncrypted) return fail('LOCKED', tr('Este PDF ya está protegido. Primero quítale la contraseña y después ponle la nueva.', 'This PDF is already protected. Remove its password first, then add the new one.'));
  if (o.password === '') return fail('PASSWORD', tr('Escribe la contraseña que quieres poner.', 'Enter the password you want to set.'));
  if (o.password !== o.repeat) return fail('REPEAT', tr('Las dos contraseñas no son iguales. Escríbelas de nuevo.', 'The two passwords do not match. Type them again.'));
  if (new TextEncoder().encode(o.password.normalize('NFKC')).length > 127) return fail('LENGTH', tr('La contraseña es demasiado larga: el máximo es de 127 letras.', 'The password is too long: the maximum is 127 letters.'));
  let bytes: Uint8Array;
  let pages: number;
  try {
    pages = doc.getPageCount();
    // Nobody knows the owner password: the limits can only be lifted by who has the file password
    const owner = toHex(crypto.getRandomValues(new Uint8Array(24)));
    doc.encrypt({
      userPassword: o.password,
      ownerPassword: owner,
      algorithm: 'AES-256',
      permissions: { printing: o.print && 'highResolution', copying: o.copy, contentAccessibility: true, fillingForms: true, annotating: true, modifying: true, documentAssembly: true },
    });
    encryptLooseStrings(doc.context);
    bytes = await doc.save({ updateFieldAppearances: false, useObjectStreams: true });
  } catch (e) {
    return /PDF\/A/.test(String(e)) ? fail('PDFA', tr('Este PDF es de archivo permanente (PDF/A) y ese formato no permite contraseña.', 'This is an archival PDF (PDF/A), a format that does not allow passwords.')) : damaged(file, tr);
  }
  // A file nobody can open is worse than none
  const again = await removePassword({ ...file, bytes }, o.password, tr);
  if (!again.ok || again.data.pages !== pages) return fail('CHECK', tr('El PDF protegido no pasó la revisión final, así que no se entrega. El original sigue igual.', 'The protected PDF did not pass the final check, so it is not delivered. The original is unchanged.'));
  const weak = o.password.length < 8 ? [tr('Es una contraseña corta y se puede adivinar. Es mejor usar 12 letras o más.', 'This password is short and can be guessed. 12 letters or more are better.')] : [];
  return ok({ file: { name: rename(file, tr('protegido', 'protected')), bytes, mime: PDF_MIME, password: o.password }, pages }, [...weak, ...signedNote(file, tr)]);
}

export async function removePassword(input: InputFile | undefined, password: string, tr: Tr = ES): Promise<ToolResult<{ file: OutputFile; pages: number }>> {
  const source = await open(input, tr);
  if (!source.ok) return source;
  const { file, doc } = source.data;
  if (!doc.isEncrypted) return fail('OPEN', tr('Este PDF no tiene contraseña ni restricciones.', 'This PDF has no password or restrictions.'));
  if (password === '') return fail('PASSWORD', tr('Escribe la contraseña del PDF. Si se abre sin contraseña pero no deja imprimir o copiar, hace falta la del dueño.', 'Enter the password of the PDF. If it opens without one but does not allow printing or copying, the owner password is needed.'));
  try {
    const free = await unlock(file.bytes, doc, password);
    if (!free) return fail('WRONG', tr('Esa no es la contraseña de este PDF.', 'That is not the password of this PDF.'));
    const pages = free.getPageCount();
    const bytes = await free.save({ updateFieldAppearances: false });
    return ok({ file: { name: rename(file, tr('sin-clave', 'unlocked')), bytes, mime: PDF_MIME }, pages }, signedNote(file, tr));
  } catch {
    return damaged(file, tr);
  }
}
