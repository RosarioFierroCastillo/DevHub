import { encodeXmlAttr, encodeXmlText } from '@/core/xml/strictXml';
import { brightness } from '@/core/office/color';
import { fontInfo } from '@/core/office/fonts';
import { PackageWriter } from '@/core/office/package';
import type { Box } from '@/core/office/shapes';
import { bodySize, headingLevel, PAGE_MARK, type PdfDocumentLayout } from './document';
import type { ColumnsBlock, Line, PageBlock, PageLayout, TableBlock, TextBlock } from './layout';
import type { Style } from './lines';

export interface PictureFile {
  bytes: Uint8Array;
  mime: 'image/png' | 'image/jpeg';
}
/** Cuts pieces out of a page as pictures, without its loose text */
export type Cutter = (page: number, boxes: Array<Box & { density: number }>, wholePage?: boolean) => Promise<PictureFile[]>;

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const WP = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const WPS = 'http://schemas.microsoft.com/office/word/2010/wordprocessingShape';
const PIC = 'http://schemas.openxmlformats.org/drawingml/2006/picture';
const NS = `xmlns:w="${W}" xmlns:r="${R}" xmlns:wp="${WP}" xmlns:a="${A}" xmlns:pic="${PIC}" xmlns:wps="${WPS}"`;
const CT = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
const tw = (pt: number) => Math.round(pt * 20);
const emu = (pt: number) => Math.round(pt * 12_700);
// eslint-disable-next-line no-control-regex
export const xmlSafe = (s: string): string => encodeXmlText(s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, ''));

interface Margins {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export async function writeDocx(doc: PdfDocumentLayout, cut: Cutter, o: { pageBreaks: boolean; title: string }, tick: () => Promise<void>): Promise<Uint8Array> {
  const w = new PackageWriter();
  const main = 'word/document.xml';
  w.relate('', 'officeDocument', main);
  let pictures = 0;
  const bullets: string[] = [];
  const body = bodySize(doc.pages);

  const run = (s: Style, back?: string) => {
    // White letters without their dark background could not be seen
    const color = !back && brightness(s.color) > 0.87 ? '404040' : s.color;
    return (
      `<w:rPr><w:rFonts w:ascii="${encodeXmlAttr(s.font)}" w:hAnsi="${encodeXmlAttr(s.font)}" w:cs="${encodeXmlAttr(s.font)}"/>${s.bold ? '<w:b/>' : ''}${s.italic ? '<w:i/>' : ''}${s.strike ? '<w:strike/>' : ''}` +
      `<w:color w:val="${color}"/><w:sz w:val="${Math.max(2, Math.round(s.size * 2))}"/><w:szCs w:val="${Math.max(2, Math.round(s.size * 2))}"/>${s.underline ? '<w:u w:val="single"/>' : ''}${s.shift ? `<w:vertAlign w:val="${s.shift === 'super' ? 'superscript' : 'subscript'}"/>` : ''}</w:rPr>`
    );
  };
  const text = (value: string, s: Style, back?: string) => {
    const props = run(s, back);
    return value.split(new RegExp(`(\\t|${PAGE_MARK})`)).map((t) => {
      if (t === '\t') return `<w:r>${props}<w:tab/></w:r>`;
      if (t === PAGE_MARK) return `<w:r>${props}<w:fldChar w:fldCharType="begin"/></w:r><w:r>${props}<w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r>${props}<w:fldChar w:fldCharType="separate"/></w:r><w:r>${props}<w:t>1</w:t></w:r><w:r>${props}<w:fldChar w:fldCharType="end"/></w:r>`;
      return t ? `<w:r>${props}<w:t xml:space="preserve">${xmlSafe(t)}</w:t></w:r>` : '';
    }).join('');
  };
  const blip = (part: string, f: PictureFile, b: Box, anchor: boolean) => {
    const id = ++pictures;
    const name = `image${id}.${f.mime === 'image/png' ? 'png' : 'jpg'}`;
    w.media(`word/media/${name}`, f.bytes);
    const rel = w.relate(part, 'image', `media/${name}`);
    const size = `cx="${emu(b.w)}" cy="${emu(b.h)}"`;
    const graphic = `<a:graphic><a:graphicData uri="${PIC}"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rel}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;
    if (!anchor) return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent ${size}/><wp:docPr id="${id}" name="${name}"/>${graphic}</wp:inline></w:drawing></w:r>`;
    return floating(id, name, b, true, graphic);
  };
  const floating = (id: number, name: string, b: Box, behind: boolean, graphic: string) => {
    const at = (axis: 'H' | 'V', v: number) => `<wp:position${axis} relativeFrom="page"><wp:posOffset>${emu(v)}</wp:posOffset></wp:position${axis}>`;
    return `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${id}" behindDoc="${behind ? 1 : 0}" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/>${at('H', b.x)}${at('V', b.y)}<wp:extent cx="${emu(b.w)}" cy="${emu(b.h)}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${id}" name="${name}"/>${graphic}</wp:anchor></w:drawing></w:r>`;
  };
  /** A text box without lines or fill, in the exact place of the page */
  const textBox = (b: Box, content: string) => {
    const id = ++pictures;
    return floating(id, `Texto ${id}`, b, false, `<a:graphic><a:graphicData uri="${WPS}"><wps:wsp><wps:cNvSpPr txBox="1"/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu(b.w)}" cy="${emu(b.h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></wps:spPr><wps:txbx><w:txbxContent>${content}</w:txbxContent></wps:txbx><wps:bodyPr lIns="0" tIns="0" rIns="0" bIns="0" anchor="t"><a:noAutofit/></wps:bodyPr></wps:wsp></a:graphicData></a:graphic>`);
  };

  interface Extra {
    pageBreak?: boolean;
    lead?: string;
    section?: string;
  }
  const spacer = (height: number, x: Extra = {}) =>
    `<w:p><w:pPr>${x.pageBreak ? '<w:pageBreakBefore/>' : ''}<w:spacing w:before="0" w:after="0" w:line="${Math.max(20, tw(height))}" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr>${x.section ?? ''}</w:pPr>${x.lead ?? ''}</w:p>`;
  const paragraph = (b: TextBlock, x: Extra, level = 0, behind?: string) => {
    const f = fontInfo(b.spans[0]!.style.font);
    const ratio = Math.min(3, Math.max(0.7, b.pitch / (b.size * (f.ascent + f.descent))));
    let list = '';
    if (b.bullet) {
      let id = bullets.indexOf(b.bullet);
      if (id < 0) id = bullets.push(b.bullet) - 1;
      list = `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${id + 1}"/></w:numPr>`;
    }
    const tabs = b.tabs.length ? `<w:tabs>${b.tabs.map((t) => `<w:tab w:val="${t.align}" w:pos="${tw(t.at)}"/>`).join('')}</w:tabs>` : '';
    const indent = `<w:ind w:left="${tw(b.left)}" w:right="${tw(b.right)}" ${b.first < 0 ? `w:hanging="${tw(-b.first)}"` : `w:firstLine="${tw(b.first)}"`}/>`;
    return (
      `<w:p><w:pPr>${level ? `<w:pStyle w:val="Heading${level}"/>` : ''}${x.pageBreak ? '<w:pageBreakBefore/>' : ''}${list}${b.back ? `<w:shd w:val="clear" w:color="auto" w:fill="${b.back}"/>` : ''}${tabs}` +
      `<w:spacing w:before="${tw(b.before)}" w:after="0" w:line="${Math.round(ratio * 240)}" w:lineRule="auto"/>${indent}<w:jc w:val="${b.align === 'justify' ? 'both' : b.align}"/></w:pPr>${x.lead ?? ''}${b.spans.map((s) => text(s.text, s.style, b.back ?? behind ?? (b.over ? 'picture' : undefined))).join('')}</w:p>`
    );
  };
  const border = (name: string, l: Line | undefined) => (l ? `<w:${name} w:val="single" w:sz="${Math.max(2, Math.round(l.width * 8))}" w:space="0" w:color="${l.color}"/>` : `<w:${name} w:val="nil"/>`);

  type PictureOf = (b: Box) => PictureFile | undefined;
  const table = (t: TableBlock, part: string, picture: PictureOf): string => {
    const grid = t.columns.map((c) => `<w:gridCol w:w="${tw(c)}"/>`).join('');
    const count = t.columns.length;
    const open = new Map<number, { left: number; span: number; cell: TableBlock['rows'][number]['cells'][number] }>();
    const rows = t.rows.map((r) => {
      const starts = new Map(r.cells.map((c) => [c.col, c]));
      let cells = '';
      for (let k = 0; k < count; ) {
        const held = open.get(k);
        const c = held?.cell ?? starts.get(k);
        const span = c?.span ?? 1;
        const width = t.columns.slice(k, k + span).reduce((n, x) => n + x, 0);
        const merge = held ? '<w:vMerge/>' : c && c.rows > 1 ? '<w:vMerge w:val="restart"/>' : '';
        const b = c?.borders ?? {};
        const props = `<w:tcPr><w:tcW w:w="${tw(width)}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${merge}<w:tcBorders>${border('top', b.top)}${border('left', b.left)}${border('bottom', b.bottom)}${border('right', b.right)}</w:tcBorders>${c?.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${c.fill}"/>` : ''}${c?.middle ? '<w:vAlign w:val="center"/>' : ''}</w:tcPr>`;
        const inner = held || !c ? '' : blocks(c.blocks, part, picture, c.fill);
        cells += `<w:tc>${props}${inner && !inner.endsWith('</w:tbl>') ? inner : inner + spacer(inner ? 1 : 10)}</w:tc>`;
        if (held) {
          if (--held.left === 0) open.delete(k);
        } else if (c && c.rows > 1) open.set(k, { left: c.rows - 1, span, cell: c });
        k += span;
      }
      const height = r.height > 0 && !t.layout ? `<w:trPr><w:trHeight w:val="${tw(r.height * 0.97)}" w:hRule="atLeast"/></w:trPr>` : '';
      return `<w:tr>${height}${cells}</w:tr>`;
    });
    return `<w:tbl><w:tblPr><w:tblW w:w="${tw(t.columns.reduce((n, x) => n + x, 0))}" w:type="dxa"/><w:tblInd w:w="${tw(t.left)}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="${tw(t.pad)}" w:type="dxa"/><w:right w:w="${tw(Math.max(0, t.pad - 1))}" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${rows.join('')}</w:tbl>`;
  };
  const blocks = (list: PageBlock[], part: string, picture: PictureOf, back?: string, first: Extra = {}): string => {
    let out = '';
    let extra = first;
    list.forEach((b) => {
      if (b.kind === 'text') out += paragraph(b, extra, part === main && !back ? headingLevel(b, body) : 0, back);
      else if (b.kind === 'picture') {
        const f = picture(b.box);
        if (!f) return;
        out += `<w:p><w:pPr>${extra.pageBreak ? '<w:pageBreakBefore/>' : ''}<w:spacing w:before="${tw(b.before)}" w:after="0"/><w:ind w:left="${b.align === 'left' ? tw(b.left) : 0}"/><w:jc w:val="${b.align}"/></w:pPr>${extra.lead ?? ''}${blip(part, f, b.box, false)}</w:p>`;
      } else if (b.kind === 'table') {
        // Two tables in a row would become one without something between them
        if (b.before > 1 || extra.pageBreak || extra.lead || out.endsWith('</w:tbl>')) out += spacer(b.before, extra);
        out += table(b, part, picture);
      } else out += blocks(b.columns.flatMap((c) => c.blocks), part, picture, back, extra);
      extra = {};
    });
    return out;
  };

  const headerRefs: string[] = [];
  const extraPart = (kind: 'header' | 'footer', list: PageBlock[]) => {
    if (!list.length) return;
    const path = `word/${kind}1.xml`;
    const tag = kind === 'header' ? 'hdr' : 'ftr';
    if (list[0]) list[0].before = 0;
    const inner = blocks(list, path, () => undefined);
    w.part(path, `${CT}.${kind}+xml`, `<w:${tag} ${NS}>${inner}${inner.endsWith('</w:tbl>') ? spacer(1) : ''}</w:${tag}>`);
    headerRefs.push(`<w:${kind}Reference w:type="default" r:id="${w.relate(main, kind, `${kind}1.xml`)}"/>`);
  };
  extraPart('header', doc.header);
  extraPart('footer', doc.footer);

  // Margins that suit every page of the same size
  const margins = new Map<string, Margins>();
  const keyOf = (p: PageLayout) => `${Math.round(p.width)}x${Math.round(p.height)}`;
  for (const p of doc.pages) {
    if (!p.blocks.length) continue;
    const m = margins.get(keyOf(p));
    const own = { top: p.area.y, bottom: p.height - p.area.y - p.area.h, left: p.area.x, right: p.width - p.area.x - p.area.w };
    margins.set(keyOf(p), m ? { top: Math.min(m.top, own.top), bottom: Math.min(m.bottom, own.bottom), left: Math.min(m.left, own.left), right: Math.min(m.right, own.right) } : own);
  }
  const boxOf = (list: PageBlock[], bottom: boolean) => (list.length ? (bottom ? Math.max(...list.map((b) => b.box.y + b.box.h)) : Math.min(...list.map((b) => b.box.y))) : null);
  const [headTop, footBottom] = [boxOf(doc.header, false), boxOf(doc.footer, true)];
  let sectionsUsed = 0;
  const sectPr = (p: PageLayout, kind: 'nextPage' | 'continuous', cols?: ColumnsBlock) => {
    const m = margins.get(keyOf(p)) ?? { top: 36, bottom: 36, left: 36, right: 36 };
    const size = `<w:pgSz w:w="${tw(p.width)}" w:h="${tw(p.height)}"${p.width > p.height ? ' w:orient="landscape"' : ''}/>`;
    // A little slack at the bottom keeps small differences in letter size from adding a page
    const margin = `<w:pgMar w:top="${tw(Math.max(0, m.top - 1))}" w:right="${tw(Math.max(0, m.right - 1.5))}" w:bottom="${tw(Math.max(footBottom !== null ? p.height - footBottom + 12 : 14, m.bottom - 24))}" w:left="${tw(m.left)}" w:header="${tw(headTop ?? 20)}" w:footer="${tw(footBottom !== null ? Math.max(8, p.height - footBottom) : 20)}" w:gutter="0"/>`;
    let columns = '<w:cols w:space="0"/>';
    if (cols) {
      const parts = cols.columns.map((c, i) => {
        const next = cols.columns[i + 1];
        return `<w:col w:w="${tw(c.width + 1)}"${next ? ` w:space="${tw(Math.max(0, next.x - c.x - c.width - 1))}"` : ''}/>`;
      });
      columns = `<w:cols w:num="${cols.columns.length}" w:equalWidth="0">${parts.join('')}</w:cols>`;
    }
    const refs = sectionsUsed++ === 0 ? headerRefs.join('') : '';
    return `<w:sectPr>${refs}<w:type w:val="${kind}"/>${size}${margin}${columns}${doc.plainFirst && refs ? '<w:titlePg/>' : ''}</w:sectPr>`;
  };

  let xml = '';
  let kind: 'nextPage' | 'continuous' = 'nextPage';
  let previous: PageLayout | null = null;
  for (const [n, p] of doc.pages.entries()) {
    await tick();
    const boxes: Array<Box & { density: number }> = [];
    const collect = (list: PageBlock[]) => {
      for (const b of list) {
        if (b.kind === 'picture') boxes.push({ ...b.box, density: b.density });
        else if (b.kind === 'table') b.rows.forEach((r) => r.cells.forEach((c) => collect(c.blocks)));
        else if (b.kind === 'columns') b.columns.forEach((c) => collect(c.blocks));
      }
    };
    collect(p.blocks);
    const files = p.scanned ? await cut(n, [{ x: 0, y: 0, w: p.width, h: p.height, density: 2.2 }], true) : await cut(n, [...boxes, ...p.behind]);
    const picture = (b: Box) => files[boxes.findIndex((x) => x.x === b.x && x.y === b.y && x.w === b.w && x.h === b.h)];
    const turned = previous !== null && keyOf(previous) !== keyOf(p);
    if (turned) {
      xml += spacer(1, { section: sectPr(previous!, kind) });
      kind = 'nextPage';
    }
    const m = margins.get(keyOf(p));
    let first: Extra = previous && !turned && (o.pageBreaks || p.scanned) ? { pageBreak: true } : {};
    if (p.scanned) xml += spacer(1, { ...first, ...(files[0] ? { lead: blip(main, files[0], { x: 0, y: 0, w: p.width, h: p.height }, true) } : {}) });
    else {
      const lead = p.behind.map((b, i) => (files[boxes.length + i] ? blip(main, files[boxes.length + i]!, b, true) : '')).join('');
      const boxesText = p.floats.map((f) => {
        const inner = blocks(f.blocks, main, picture, 'shape');
        return textBox(f.box, inner.endsWith('</w:tbl>') ? inner + spacer(1) : inner);
      }).join('');
      if (lead || boxesText) first = { ...first, lead: lead + boxesText };
      const list = [...p.blocks, ...p.rotated.map((t): TextBlock => ({ kind: 'text', spans: [{ text: t, style: { font: 'Arial', size: 9, color: '000000', bold: false, italic: false, underline: false, strike: false } }], align: 'left', left: 0, right: 0, first: 0, pitch: 11, size: 9, before: 4, tabs: [], box: p.area, ops: [], lines: 1 }))];
      if (list[0]) list[0].before = !previous || o.pageBreaks || turned ? Math.max(0, p.area.y - (m?.top ?? 0)) : 6;
      // Word drops the space above the first paragraph of a page, so it becomes a line of that height
      if (previous && list[0] && list[0].before > 1 && first.pageBreak) {
        xml += spacer(list[0].before, first);
        list[0].before = 0;
        first = {};
      }
      if (!list.length) xml += spacer(1, first);
      let group: PageBlock[] = [];
      const flush = () => {
        xml += blocks(group, main, picture, undefined, group.length ? first : {});
        if (group.length) first = {};
        group = [];
      };
      for (const b of list) {
        if (b.kind !== 'columns') {
          group.push(b);
          continue;
        }
        flush();
        // Newspaper columns live in a section of their own
        xml += spacer(Math.max(1, b.before), { ...first, section: sectPr(p, kind) });
        first = {};
        kind = 'continuous';
        b.columns.forEach((c, i) => {
          if (c.blocks[0]) c.blocks[0].before = i === 0 ? 0 : Math.max(0, c.blocks[0].before);
          const inner = blocks(c.blocks, main, picture);
          xml += i ? inner.replace(/<\/w:pPr>/, '</w:pPr><w:r><w:br w:type="column"/></w:r>') : inner;
        });
        xml += spacer(1, { section: sectPr(p, 'continuous', b) });
      }
      flush();
    }
    previous = p;
  }
  if (xml.endsWith('</w:tbl>') || !xml) xml += spacer(1);
  w.part(main, `${CT}.document.main+xml`, `<w:document ${NS}><w:body>${xml}${previous ? sectPr(previous, kind) : ''}</w:body></w:document>`);

  const headings = [1, 2, 3].map((n) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:outlineLvl w:val="${n - 1}"/></w:pPr></w:style>`).join('');
  w.part('word/styles.xml', `${CT}.styles+xml`, `<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:eastAsia="Arial"/><w:sz w:val="${Math.round(body * 2)}"/><w:lang w:val="es-MX"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${headings}</w:styles>`);
  w.relate(main, 'styles', 'styles.xml');
  w.part('word/settings.xml', `${CT}.settings+xml`, `<w:settings xmlns:w="${W}"><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`);
  w.relate(main, 'settings', 'settings.xml');
  if (bullets.length) {
    const list = bullets.map((b, i) => `<w:abstractNum w:abstractNumId="${i}"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="${encodeXmlAttr(b)}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:hint="default"/></w:rPr></w:lvl></w:abstractNum>`);
    w.part('word/numbering.xml', `${CT}.numbering+xml`, `<w:numbering xmlns:w="${W}">${list.join('')}${bullets.map((_, i) => `<w:num w:numId="${i + 1}"><w:abstractNumId w:val="${i}"/></w:num>`).join('')}</w:numbering>`);
    w.relate(main, 'numbering', 'numbering.xml');
  }
  w.part('docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml', `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xmlSafe(o.title)}</dc:title><dc:creator>Toolix</dc:creator></cp:coreProperties>`);
  w.relate('', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml');
  return w.build();
}
