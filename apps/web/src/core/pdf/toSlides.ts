import { encodeXmlAttr } from '@/core/xml/strictXml';
import { fontInfo } from '@/core/office/fonts';
import { PackageWriter } from '@/core/office/package';
import type { Box } from '@/core/office/shapes';
import type { PageBlock, PageLayout, TextBlock } from './layout';
import { sameStyle, type Span } from './lines';
import { xmlSafe, type PictureFile } from './toWord';

const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const CT = 'application/vnd.openxmlformats-officedocument.presentationml';
const NS = `xmlns:a="${A}" xmlns:r="${R}" xmlns:p="${P}"`;
const emu = (pt: number) => Math.round(pt * 12_700);

/** Paragraphs that follow each other and look alike share a text box */
function textGroups(blocks: PageBlock[]): TextBlock[][] {
  const out: TextBlock[][] = [];
  const walk = (list: PageBlock[]) => {
    let joined = false;
    for (const b of list) {
      if (b.kind === 'text') {
        const group = out[out.length - 1];
        const prev = joined ? group?.[group.length - 1] : undefined;
        if (group && prev && !b.tabs.some((t) => t.align === 'right') && b.before < b.pitch * 1.6 && prev.size / b.size < 1.2 && b.size / prev.size < 1.2 && prev.align === b.align && prev.back === b.back) group.push(b);
        else out.push([b]);
        joined = true;
        continue;
      }
      joined = false;
      if (b.kind === 'table') b.rows.forEach((r) => r.cells.forEach((c) => walk(c.blocks)));
      else if (b.kind === 'columns') b.columns.forEach((c) => walk(c.blocks));
    }
  };
  walk(blocks);
  return out;
}

/** Each page becomes a slide: what is not text as a background picture, and the text in editable boxes */
export async function writePptx(pages: PageLayout[], background: (page: number) => Promise<PictureFile | null>, title: string, tick: () => Promise<void>): Promise<Uint8Array> {
  const w = new PackageWriter();
  const main = 'ppt/presentation.xml';
  w.relate('', 'officeDocument', main);
  const first = pages[0]!;
  // PowerPoint accepts from 1 to 56 inches
  const zoom = Math.min(1, 4032 / Math.max(first.width, first.height)) * Math.max(1, 72 / Math.min(first.width, first.height));
  const [width, height] = [first.width * zoom, first.height * zoom];
  const slides: string[] = [];
  let media = 0;
  for (const [n, p] of pages.entries()) {
    await tick();
    const path = `ppt/slides/slide${n + 1}.xml`;
    const k = Math.min(width / p.width, height / p.height);
    const [dx, dy] = [(width - p.width * k) / 2, (height - p.height * k) / 2];
    const frame = (b: Box) => `<a:off x="${emu(dx + b.x * k)}" y="${emu(dy + b.y * k)}"/><a:ext cx="${emu(b.w * k)}" cy="${emu(b.h * k)}"/>`;
    let shapes = '';
    let id = 1;
    const file = await background(n);
    if (file) {
      const name = `image${++media}.${file.mime === 'image/png' ? 'png' : 'jpg'}`;
      w.media(`ppt/media/${name}`, file.bytes);
      shapes += `<p:pic><p:nvPicPr><p:cNvPr id="${++id}" name="${name}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${w.relate(path, 'image', `../media/${name}`)}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm>${frame({ x: 0, y: 0, w: p.width, h: p.height })}</a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
    }
    const size = (v: number) => Math.min(400_000, Math.max(100, Math.round(v * k * 100)));
    const run = (s: Span) =>
      `<a:rPr lang="es-MX" sz="${size(s.style.size)}" b="${s.style.bold ? 1 : 0}" i="${s.style.italic ? 1 : 0}"${s.style.underline ? ' u="sng"' : ''}${s.style.strike ? ' strike="sngStrike"' : ''}${s.style.shift ? ` baseline="${s.style.shift === 'super' ? 30_000 : -25_000}"` : ''}><a:solidFill><a:srgbClr val="${s.style.color.toUpperCase()}"/></a:solidFill><a:latin typeface="${encodeXmlAttr(s.style.font)}"/><a:cs typeface="${encodeXmlAttr(s.style.font)}"/></a:rPr>`;
    for (const g of [...textGroups(p.blocks), ...p.floats.flatMap((f) => textGroups(f.blocks))]) {
      const [x0, x1] = [Math.min(...g.map((b) => b.box.x)), Math.max(...g.map((b) => b.box.x + b.box.w))];
      const head = g[0]!;
      const last = g[g.length - 1]!;
      const f = fontInfo(head.spans[0]!.style.font);
      const ratioOf = (b: TextBlock) => {
        const i = fontInfo(b.spans[0]!.style.font);
        return Math.min(3, Math.max(0.6, b.pitch / (b.size * (i.ascent + i.descent))));
      };
      // From the baseline of the first line to the top of the box
      const y = head.box.y + head.size * 0.78 - f.ascent * head.size * ratioOf(head);
      const slack = head.size * 0.4;
      const single = g.every((b) => b.lines === 1);
      const grow = head.align === 'center' ? [slack, slack] : head.align === 'right' ? [slack * 2, 0] : [0, slack * 2];
      const box: Box = { x: x0 - grow[0]!, y, w: x1 - x0 + grow[0]! + grow[1]!, h: last.box.y + last.box.h - y };
      const paragraphs = g.map((b, i) => {
        const hang = b.first < 0 ? -b.first : 0;
        const left = b.align === 'left' || b.align === 'justify' ? Math.max(0, b.box.x - x0) + hang : 0;
        const shift = b.first < 0 ? -hang : b.align === 'left' || b.align === 'justify' ? Math.max(0, Math.min(b.first, b.box.w)) : 0;
        const own = b.first > 0 ? Math.max(0, b.box.x - x0) : left;
        // Tab stops were measured from the edge of the region; here they count from the box
        const origin = b.box.x - (b.left + b.first);
        const tabs = b.tabs.length && hang === 0 ? `<a:tabLst>${b.tabs.map((t) => `<a:tab pos="${emu(Math.max(0, origin + t.at - x0) * k)}" algn="${t.align === 'right' ? 'r' : 'l'}"/>`).join('')}</a:tabLst>` : '';
        const spans = b.spans.reduce<Span[]>((list, s) => {
          const p0 = list[list.length - 1];
          if (p0 && sameStyle(p0.style, s.style)) p0.text += s.text;
          else list.push({ ...s });
          return list;
        }, []);
        const runs = spans.map((s) => `<a:r>${run(s)}<a:t>${xmlSafe(s.text)}</a:t></a:r>`).join('');
        return `<a:p><a:pPr marL="${emu(own * k)}" indent="${emu((b.tabs.length && hang === 0 ? 0 : shift) * k)}" algn="${{ left: 'l', center: 'ctr', right: 'r', justify: 'just' }[b.align]}"><a:lnSpc><a:spcPct val="${Math.round(ratioOf(b) * 100_000)}"/></a:lnSpc><a:spcBef><a:spcPts val="${i ? Math.round(b.before * k * 100) : 0}"/></a:spcBef><a:spcAft><a:spcPts val="0"/></a:spcAft>${b.bullet ? `<a:buFont typeface="Arial"/><a:buChar char="${encodeXmlAttr(b.bullet)}"/>` : '<a:buNone/>'}${tabs}</a:pPr>${runs}</a:p>`;
      });
      shapes += `<p:sp><p:nvSpPr><p:cNvPr id="${++id}" name="Texto ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm>${frame(box)}</a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="${single && !g.some((b) => b.tabs.length) ? 'none' : 'square'}" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t"><a:noAutofit/></a:bodyPr><a:lstStyle/>${paragraphs.join('')}</p:txBody></p:sp>`;
    }
    w.part(path, `${CT}.slide+xml`, `<p:sld ${NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${shapes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`);
    w.relate(path, 'slideLayout', '../slideLayouts/slideLayout1.xml');
    slides.push(`<p:sldId id="${256 + n}" r:id="${w.relate(main, 'slide', `slides/slide${n + 1}.xml`)}"/>`);
  }
  const empty = '<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>';
  const master = 'ppt/slideMasters/slideMaster1.xml';
  w.part('ppt/slideLayouts/slideLayout1.xml', `${CT}.slideLayout+xml`, `<p:sldLayout ${NS} type="blank">${empty}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`);
  w.relate('ppt/slideLayouts/slideLayout1.xml', 'slideMaster', '../slideMasters/slideMaster1.xml');
  w.part(master, `${CT}.slideMaster+xml`, `<p:sldMaster ${NS}>${empty.replace('<p:cSld>', '<p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>')}<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="${w.relate(master, 'slideLayout', '../slideLayouts/slideLayout1.xml')}"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`);
  w.relate(master, 'theme', '../theme/theme1.xml');
  const colors = ['dk1:000000', 'lt1:FFFFFF', 'dk2:44546A', 'lt2:E7E6E6', 'accent1:4472C4', 'accent2:ED7D31', 'accent3:A5A5A5', 'accent4:FFC000', 'accent5:5B9BD5', 'accent6:70AD47', 'hlink:0563C1', 'folHlink:954F72'].map((c) => c.split(':')).map(([n, v]) => `<a:${n}><a:srgbClr val="${v}"/></a:${n}>`).join('');
  const face = '<a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/>';
  const solid = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  w.part('ppt/theme/theme1.xml', 'application/vnd.openxmlformats-officedocument.theme+xml', `<a:theme xmlns:a="${A}" name="Toolix"><a:themeElements><a:clrScheme name="Toolix">${colors}</a:clrScheme><a:fontScheme name="Toolix"><a:majorFont>${face}</a:majorFont><a:minorFont>${face}</a:minorFont></a:fontScheme><a:fmtScheme name="Toolix"><a:fillStyleLst>${solid.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${`<a:ln w="6350">${solid}</a:ln>`.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${solid.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`);
  w.relate(main, 'theme', 'theme/theme1.xml');
  w.part(main, `${CT}.presentation.main+xml`, `<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="${w.relate(main, 'slideMaster', 'slideMasters/slideMaster1.xml')}"/></p:sldMasterIdLst><p:sldIdLst>${slides.join('')}</p:sldIdLst><p:sldSz cx="${emu(width)}" cy="${emu(height)}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`);
  w.part('docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml', `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xmlSafe(title)}</dc:title><dc:creator>Toolix</dc:creator></cp:coreProperties>`);
  w.relate('', 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', 'docProps/core.xml');
  return w.build();
}
