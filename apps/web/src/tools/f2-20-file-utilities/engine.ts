import { strFromU8, unzipSync, zipSync } from 'fflate';
import { fail, ok, type ToolResult } from '@/core/contracts';
import { imageSize, sniffType, toHex } from '@/core/files/binary';
import { formatBytes } from '@/core/limits';
import { ES, type InputFile, type OutputFile, type Tr } from '@/core/schema/schemaTool';
import { extractXmlTextContent, parseStrictXml } from '@/core/xml/strictXml';
import { digest } from '@/tools/f2-21-file-hash/engine';

export interface RenameOptions {
  template: string;
  find: string;
  replace: string;
  start: number;
  letterCase: 'keep' | 'lower' | 'upper';
}
export interface RenameRow {
  before: string;
  after: string;
  problem: string | null;
}

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;

export function planRenames(names: string[], o: RenameOptions, tr: Tr = ES): ToolResult<RenameRow[]> {
  if (!o.template.trim()) return fail('TEMPLATE', tr('Indica una plantilla, por ejemplo {nombre}.', 'Enter a template, for example {nombre}.'));
  if (!Number.isInteger(o.start) || o.start < 0 || o.start > 1e9) return fail('START', tr('El número inicial debe ser un entero positivo.', 'The start number must be a positive integer.'));
  const unknown = [...o.template.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]!).find((t) => !/^(nombre|n(:[1-9])?)$/.test(t));
  if (unknown !== undefined) return fail('TEMPLATE', tr(`Marcador desconocido: {${unknown}}. Usa {nombre}, {n} o {n:3}.`, `Unknown placeholder: {${unknown}}. Use {nombre}, {n} or {n:3}.`));
  const rows = names.map((before, i): RenameRow => {
    const dot = before.lastIndexOf('.');
    const ext = dot > 0 ? before.slice(dot) : '';
    let stem = dot > 0 ? before.slice(0, dot) : before;
    if (o.find) stem = stem.split(o.find).join(o.replace);
    if (o.letterCase === 'lower') stem = stem.toLowerCase();
    if (o.letterCase === 'upper') stem = stem.toUpperCase();
    const after = o.template.replace(/\{(nombre|n(?::(\d))?)\}/g, (_, k: string, pad?: string) => (k === 'nombre' ? stem : String(o.start + i).padStart(Number(pad ?? 1), '0'))) + ext;
    let problem: string | null = null;
    // eslint-disable-next-line no-control-regex
    if (/[<>:"/\\|?*\u0000-\u001f]/.test(after)) problem = tr('Caracteres no permitidos', 'Characters not allowed');
    else if (WINDOWS_RESERVED.test(after)) problem = tr('Nombre reservado por Windows', 'Name reserved by Windows');
    else if (/^\s|[\s.]$/.test(after) || after === ext) problem = tr('Nombre vacío o con espacios o punto en un extremo', 'Empty name, or space or dot at an end');
    else if (new TextEncoder().encode(after).length > 240) problem = tr('Nombre demasiado largo', 'Name too long');
    return { before, after, problem };
  });
  const seen = new Map<string, number>();
  for (const r of rows) seen.set(r.after.toLowerCase(), (seen.get(r.after.toLowerCase()) ?? 0) + 1);
  for (const r of rows) if (!r.problem && seen.get(r.after.toLowerCase())! > 1) r.problem = tr('Nombre repetido', 'Duplicate name');
  return ok(rows);
}

/** Originals are never touched: renamed copies go into a ZIP, only when there are no conflicts */
export function renameFiles(files: InputFile[], o: RenameOptions, tr: Tr = ES): ToolResult<{ rows: RenameRow[]; zip: OutputFile | null }> {
  if (files.length === 0) return fail('COUNT', tr('Agrega al menos un archivo.', 'Add at least one file.'));
  const plan = planRenames(files.map((f) => f.name), o, tr);
  if (!plan.ok) return plan;
  if (plan.data.some((r) => r.problem)) return ok({ rows: plan.data, zip: null }, [tr('Corrige los conflictos para poder descargar el ZIP.', 'Fix the conflicts to download the ZIP.')]);
  const entries = Object.fromEntries(files.map((f, i) => [plan.data[i]!.after, [f.bytes, { level: 0, mtime: Math.min(Math.max(f.lastModified, Date.UTC(1980, 0, 2)), Date.UTC(2099, 11, 30)) }] as [Uint8Array, { level: 0; mtime: number }]]));
  return ok({ rows: plan.data, zip: { name: 'renombrados.zip', bytes: zipSync(entries), mime: 'application/zip' } }, [tr('Los archivos originales no cambian; el ZIP contiene copias.', 'Original files are unchanged; the ZIP contains copies.')]);
}

export interface FileComparison {
  equal: boolean;
  hashes: [string, string];
  sizes: [number, number];
  differentBytes: number;
  firstDifferences: Array<{ offset: number; a: string; b: string }>;
}

export async function compareFiles(a: InputFile | undefined, b: InputFile | undefined, tr: Tr = ES): Promise<ToolResult<FileComparison>> {
  if (!a || !b) return fail('COUNT', tr('Elige los dos archivos.', 'Choose both files.'));
  const first: FileComparison['firstDifferences'] = [];
  const shared = Math.min(a.bytes.length, b.bytes.length);
  const longest = Math.max(a.bytes.length, b.bytes.length);
  let count = longest - shared;
  const hex = (x: number | undefined) => (x === undefined ? '—' : x.toString(16).padStart(2, '0'));
  for (let i = 0; i < longest && (i < shared || first.length < 50); i++) {
    if (a.bytes[i] === b.bytes[i]) continue;
    if (i < shared) count++;
    if (first.length < 50) first.push({ offset: i, a: hex(a.bytes[i]), b: hex(b.bytes[i]) });
  }
  return ok({ equal: count === 0, hashes: [toHex(await digest('SHA-256', a.bytes)), toHex(await digest('SHA-256', b.bytes))], sizes: [a.bytes.length, b.bytes.length], differentBytes: count, firstDifferences: first });
}

/** Reads a few descriptive EXIF tags. Unknown or truncated structures are ignored. */
export function readExif(b: Uint8Array): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  try {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let i = 2;
    while (i + 4 < b.length && b[i] === 0xff && b[i + 1] !== 0xda) {
      const len = v.getUint16(i + 2);
      if (b[i + 1] === 0xe1 && strFromU8(b.subarray(i + 4, i + 8), true) === 'Exif') {
        const base = i + 10;
        const le = v.getUint16(base) === 0x4949;
        const names: Record<number, string> = { 0x010f: 'Make', 0x0110: 'Model', 0x0112: 'Orientation', 0x0131: 'Software', 0x0132: 'DateTime', 0x013b: 'Artist', 0x8298: 'Copyright', 0x9003: 'DateTimeOriginal' };
        const seen = new Set<number>();
        const ifd = (offset: number) => {
          if (seen.has(offset) || seen.size > 4) return;
          seen.add(offset);
          const n = Math.min(v.getUint16(base + offset, le), 200);
          for (let k = 0; k < n; k++) {
            const p = base + offset + 2 + k * 12;
            const tag = v.getUint16(p, le);
            const type = v.getUint16(p + 2, le);
            const count = v.getUint32(p + 4, le);
            if (tag === 0x8769) ifd(v.getUint32(p + 8, le));
            else if (tag === 0x8825) out.push(['GPS', 'present']);
            else if (names[tag] && type === 2 && count < 2000) {
              const at = count <= 4 ? p + 8 : base + v.getUint32(p + 8, le);
              out.push([names[tag], strFromU8(b.subarray(at, at + count), true).replace(/\0.*$/s, '').trim()]);
            } else if (names[tag] && type === 3) out.push([names[tag], String(v.getUint16(p + 8, le))]);
          }
        };
        ifd(v.getUint32(base + 4, le));
      }
      i += 2 + len;
    }
  } catch {
    // Truncated EXIF: keep what was read
  }
  return out;
}

export async function readMetadata(f: InputFile, tr: Tr = ES): Promise<Array<[string, string]>> {
  const type = sniffType(f.bytes);
  const rows: Array<[string, string]> = [
    [tr('Tamaño', 'Size'), `${formatBytes(f.bytes.length)} (${f.bytes.length} bytes)`],
    [tr('Modificado', 'Modified'), new Date(f.lastModified).toISOString()],
    [tr('Tipo declarado', 'Declared type'), f.type || '—'],
    [tr('Tipo según su contenido', 'Type by content'), type === 'unknown' ? tr('No identificado', 'Not identified') : type.toUpperCase()],
  ];
  const dim = imageSize(f.bytes);
  if (dim) rows.push([tr('Dimensiones', 'Dimensions'), `${dim.width} × ${dim.height}`]);
  if (type === 'jpeg') rows.push(...readExif(f.bytes).map(([k, x]): [string, string] => (k === 'GPS' ? [tr('Ubicación GPS', 'GPS location'), tr('Contiene coordenadas', 'Contains coordinates')] : [`EXIF ${k}`, x])));
  if (type === 'png') {
    const v = new DataView(f.bytes.buffer, f.bytes.byteOffset, f.bytes.byteLength);
    for (let i = 8; i + 12 <= f.bytes.length; ) {
      const len = v.getUint32(i);
      if (strFromU8(f.bytes.subarray(i + 4, i + 8), true) === 'tEXt') {
        const [k = '', ...rest] = strFromU8(f.bytes.subarray(i + 8, i + 8 + Math.min(len, 5000)), true).split('\0');
        rows.push([`PNG ${k}`, rest.join('')]);
      }
      i += 12 + len;
    }
  }
  if (type === 'pdf') {
    const { loadPdf } = await import('@/tools/f2-18-pdf-tools/engine');
    const r = await loadPdf(f, tr);
    if (!r.ok) rows.push(['PDF', r.message]);
    else {
      const d = r.data.doc;
      const safe = (fn: () => string | Date | undefined) => {
        try {
          const x = fn();
          return x instanceof Date ? x.toISOString() : x;
        } catch {
          return undefined;
        }
      };
      rows.push([tr('Páginas', 'Pages'), String(d.getPageCount())]);
      const fields: Array<[string, string | undefined]> = [[tr('Título', 'Title'), safe(() => d.getTitle())], [tr('Autor', 'Author'), safe(() => d.getAuthor())], [tr('Creador', 'Creator'), safe(() => d.getCreator())], [tr('Productor', 'Producer'), safe(() => d.getProducer())], [tr('Creado', 'Created'), safe(() => d.getCreationDate())]];
      for (const [k, x] of fields) if (x) rows.push([k, x]);
      if (r.data.signed) rows.push([tr('Firma digital', 'Digital signature'), tr('Presente, no verificada', 'Present, not verified')]);
    }
  }
  if (type === 'zip') {
    try {
      let entries = 0;
      const core = unzipSync(f.bytes, { filter: (e) => ++entries <= 10_000 && e.name === 'docProps/core.xml' && e.originalSize < 200_000 })['docProps/core.xml'];
      rows.push([tr('Archivos internos', 'Inner files'), String(entries)]);
      if (core) for (const n of parseStrictXml(strFromU8(core)).root.children) if (n.kind === 'element') rows.push([`Office ${n.name.replace(/^.*:/, '')}`, extractXmlTextContent(n)]);
    } catch {
      rows.push(['ZIP', tr('No se pudo leer su índice.', 'Its index could not be read.')]);
    }
  }
  return rows;
}
