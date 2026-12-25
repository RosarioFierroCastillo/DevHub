import { strToU8, unzipSync, zipSync } from 'fflate';
import { sniffType } from '@/core/files/binary';
import { localXmlName, parseStrictXml, type XmlElementNode } from '@/core/xml/strictXml';
import type { Tr } from '@/core/schema/schemaTool';

/** A problem the person can act on, written in both languages */
export class OfficeError extends Error {
  constructor(readonly es: string, readonly en: string) {
    super(es);
  }
}

export type Xml = XmlElementNode;
export const kids = (n: Xml | null | undefined, name?: string): Xml[] =>
  (n?.children ?? []).filter((c): c is Xml => c.kind === 'element' && (!name || localXmlName(c.name) === name));
export const kid = (n: Xml | null | undefined, name: string): Xml | undefined =>
  n?.children.find((c): c is Xml => c.kind === 'element' && localXmlName(c.name) === name);
/** Follows a path of child names */
export const at = (n: Xml | null | undefined, ...path: string[]): Xml | undefined =>
  path.reduce<Xml | undefined>((x, name) => kid(x, name), n ?? undefined);
/** An exact name such as r:id wins over a local match, because id and r:id can appear together */
export const attr = (n: Xml | null | undefined, name: string): string | undefined =>
  (n?.attributes.find((a) => a.name === name) ?? n?.attributes.find((a) => localXmlName(a.name) === localXmlName(name) && (name.includes(':') || !a.name.startsWith('r:'))))?.value;
export const num = (n: Xml | null | undefined, name: string): number | undefined => {
  const v = attr(n, name);
  const x = v === undefined ? NaN : Number.parseFloat(v);
  return Number.isFinite(x) ? x : undefined;
};
export const nameOf = (n: Xml): string => localXmlName(n.name);
export const textOf = (n: Xml | undefined): string =>
  (n?.children ?? []).map((c) => (c.kind === 'text' || c.kind === 'cdata' ? c.value : c.kind === 'element' ? textOf(c) : '')).join('');
/** On/off properties: present means on unless the value says otherwise */
export const toggle = (n: Xml | undefined, name: string): boolean | undefined => {
  const e = kid(n, name);
  return e ? !/^(?:0|false|off|none)$/.test(attr(e, 'val') ?? '1') : undefined;
};
export function descendants(n: Xml | undefined, name: string, out: Xml[] = []): Xml[] {
  for (const c of kids(n)) {
    if (localXmlName(c.name) === name) out.push(c);
    descendants(c, name, out);
  }
  return out;
}

export interface Relation {
  type: string;
  /** Path inside the package, or the address when external */
  target: string;
  external: boolean;
}

const MAX_ENTRIES = 10_000;
const MAX_UNPACKED = 200 * 1024 * 1024;

export class OfficePackage {
  private readonly parsed = new Map<string, Xml | null>();
  private constructor(private readonly files: Record<string, Uint8Array>) {}

  static open(bytes: Uint8Array, name: string): OfficePackage {
    if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
      throw new OfficeError(
        `'${name}' es un formato antiguo de Office (.doc, .xls, .ppt) o tiene contraseña. Ábrelo en Office y guárdalo como .docx, .xlsx o .pptx sin contraseña.`,
        `'${name}' uses an old Office format (.doc, .xls, .ppt) or has a password. Open it in Office and save it as .docx, .xlsx or .pptx without a password.`
      );
    }
    const damaged = () => new OfficeError(`'${name}' está dañado o no es un archivo de Office.`, `'${name}' is damaged or is not an Office file.`);
    if (sniffType(bytes) !== 'zip') throw damaged();
    let [count, total] = [0, 0];
    try {
      return new OfficePackage(
        unzipSync(bytes, {
          filter: (f) => {
            total += f.originalSize;
            if (++count > MAX_ENTRIES || total > MAX_UNPACKED) throw new OfficeError(`'${name}' es demasiado grande al descomprimirlo.`, `'${name}' is too large once unpacked.`);
            return !/vbaProject|\.bin$|embeddings\//.test(f.name);
          },
        })
      );
    } catch (e) {
      throw e instanceof OfficeError ? e : damaged();
    }
  }

  has(path: string): boolean {
    return path in this.files;
  }
  names(): string[] {
    return Object.keys(this.files);
  }
  bytes(path: string): Uint8Array | undefined {
    return this.files[path];
  }
  xml(path: string): Xml | undefined {
    if (!this.parsed.has(path)) {
      const b = this.files[path];
      this.parsed.set(path, b ? parseStrictXml(new TextDecoder().decode(b)).root : null);
    }
    return this.parsed.get(path) ?? undefined;
  }
  relations(part: string): Map<string, Relation> {
    const cut = part.lastIndexOf('/') + 1;
    const [dir, file] = [part.slice(0, cut), part.slice(cut)];
    return new Map(
      kids(this.xml(`${dir}_rels/${file}.rels`), 'Relationship').map((r) => {
        const target = attr(r, 'Target') ?? '';
        const external = attr(r, 'TargetMode') === 'External';
        return [attr(r, 'Id') ?? '', { type: (attr(r, 'Type') ?? '').split('/').pop()!, target: external ? target : resolvePath(dir, target), external }];
      })
    );
  }
}

function resolvePath(dir: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const out = dir.split('/').filter(Boolean);
  for (const p of target.split('/')) {
    if (p === '..') out.pop();
    else if (p && p !== '.') out.push(p);
  }
  return out.join('/');
}

export const explain = (e: unknown, tr: Tr): string | null => (e instanceof OfficeError ? tr(e.es, e.en) : null);

// ---- Writing -------------------------------------------------------------------------------------

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const PKG = 'http://schemas.openxmlformats.org/package/2006';
export const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/** Collects the parts, content types and relationships of a new Office file */
export class PackageWriter {
  private readonly files: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {};
  private readonly types: string[] = [];
  private readonly rels = new Map<string, string[]>();

  part(path: string, contentType: string, xml: string): void {
    this.files[path] = strToU8(HEAD + xml);
    this.types.push(`<Override PartName="/${path}" ContentType="${contentType}"/>`);
  }
  /** Pictures are already compressed */
  media(path: string, bytes: Uint8Array): void {
    this.files[path] = [bytes, { level: 0 }];
  }
  relate(from: string, type: string, target: string, external = false): string {
    const list = this.rels.get(from) ?? [];
    this.rels.set(from, list);
    const id = `rId${list.length + 1}`;
    const kind = type.includes('/') ? type : `${REL}/${type}`;
    list.push(`<Relationship Id="${id}" Type="${kind}" Target="${target.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"${external ? ' TargetMode="External"' : ''}/>`);
    return id;
  }
  build(): Uint8Array {
    for (const [from, list] of this.rels) {
      const cut = from.lastIndexOf('/') + 1;
      this.files[`${from.slice(0, cut)}_rels/${from.slice(cut)}.rels`] = strToU8(`${HEAD}<Relationships xmlns="${PKG}/relationships">${list.join('')}</Relationships>`);
    }
    const defaults = [['rels', 'application/vnd.openxmlformats-package.relationships+xml'], ['xml', 'application/xml'], ['png', 'image/png'], ['jpg', 'image/jpeg']]
      .map(([ext, type]) => `<Default Extension="${ext}" ContentType="${type}"/>`).join('');
    const types = strToU8(`${HEAD}<Types xmlns="${PKG}/content-types">${defaults}${this.types.join('')}</Types>`);
    return zipSync({ '[Content_Types].xml': types, ...this.files });
  }
}
