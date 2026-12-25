import { bodySize, headingLevel, type PdfDocumentLayout } from './document';
import { blockTexts, readingOrder as whole, type PageBlock, type TableBlock, type TextBlock } from './layout';

const plain = (b: TextBlock) => b.spans.map((s) => s.text).join('');
const cellText = (blocks: PageBlock[], line: string) => blockTexts(blocks).map((b) => (b.bullet ? `${b.bullet} ` : '') + plain(b).replace(/\t/g, ' ').trim()).filter(Boolean).join(line);

/** A paragraph cut by a change of column or page goes on in the next one */
function joinParts(parts: string[][]): string[] {
  const out: string[] = [];
  for (const list of parts) {
    const last = out[out.length - 1];
    if (last && list[0] && /[\p{L}\d,-]$/u.test(last) && /^\p{Ll}/u.test(list[0]) && !/^[#|-]/.test(last)) {
      out[out.length - 1] = /\p{L}-$/u.test(last) ? last.slice(0, -1) + list[0] : `${last} ${list[0]}`;
      out.push(...list.slice(1));
    } else out.push(...list);
  }
  return out;
}
/** Pages one after the other, or each one under its own mark */
function joinPages(pages: string[][], separator: (page: number) => string, gap: string): string {
  if (!separator(0)) return `${joinParts(pages).join(gap).trim()}\n`;
  return `${pages.map((p, i) => separator(i) + p.join(gap)).join('\n\n').trim()}\n`;
}

/** A table as a full rectangle of texts; merged cells appear once */
function rectangle(t: TableBlock, text: (blocks: PageBlock[]) => string): string[][] {
  const out = t.rows.map(() => Array<string>(t.columns.length).fill(''));
  t.rows.forEach((r, i) => r.cells.forEach((c) => (out[i]![c.col] = text(c.blocks))));
  return out;
}

export function toPlainText(doc: PdfDocumentLayout, separator: (page: number) => string): string {
  const write = (blocks: PageBlock[]): string[] =>
    blocks.flatMap((b): string[] => {
      if (b.kind === 'text') return [(b.bullet ? `${b.bullet} ` : '') + plain(b)];
      if (b.kind === 'picture') return [];
      if (b.kind === 'columns') return joinParts(b.columns.map((c) => write(c.blocks)));
      if (b.layout) return b.rows.flatMap((r) => r.cells.flatMap((c) => write(c.blocks)));
      return [rectangle(b, (x) => cellText(x, ' ')).map((r) => r.join('\t')).join('\n')];
    });
  return joinPages(doc.pages.map((p) => [...write(whole(p)), ...p.rotated]), separator, '\n');
}

const mdEscape = (s: string) => s.replace(/([\\`*_[\]<>|])/g, '\\$1');
const spans = (b: TextBlock, mark: (text: string, style: TextBlock['spans'][number]['style']) => string) =>
  b.spans.map((s) => {
    // The marks must touch the words, not the spaces around them
    const [, before, text, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(s.text)!;
    return text ? before + mark(text, s.style) + after : s.text;
  }).join('');

export function toMarkdown(doc: PdfDocumentLayout, separator: (page: number) => string): string {
  const body = bodySize(doc.pages);
  const inline = (b: TextBlock, heading: boolean) => spans(b, (t, s) => {
    const x = mdEscape(t);
    if (s.shift) return `<${s.shift === 'super' ? 'sup' : 'sub'}>${x}</${s.shift === 'super' ? 'sup' : 'sub'}>`;
    const strong = s.bold && !heading ? '**' : '';
    const em = s.italic ? '*' : '';
    const strike = s.strike ? '~~' : '';
    return strike + strong + em + x + em + strong + strike;
  }).replace(/\t/g, ' ').trim();
  const write = (blocks: PageBlock[]): string[] => {
    const out: string[] = [];
    let list = false;
    for (const b of blocks) {
      if (b.kind !== 'text') {
        list = false;
        if (b.kind === 'columns') out.push(...joinParts(b.columns.map((c) => write(c.blocks))));
        else if (b.kind === 'table' && b.layout) out.push(...b.rows.flatMap((r) => r.cells.flatMap((c) => write(c.blocks))));
        else if (b.kind === 'table') {
          const rows = rectangle(b, (x) => blockTexts(x).map((t) => inline(t, false)).filter(Boolean).join('<br>'));
          const line = (r: string[]) => `| ${r.join(' | ')} |`;
          out.push([line(rows[0]!), line(rows[0]!.map(() => '---')), ...rows.slice(1).map(line)].join('\n'));
        }
        continue;
      }
      const level = headingLevel(b, body);
      const number = /^(\d+)[.)]\t([\s\S]*)$/.exec(plain(b));
      if (level) out.push(`${'#'.repeat(level)} ${inline(b, true)}`);
      else if (b.bullet || number) {
        const text = b.bullet ? `- ${inline(b, false)}` : `${inline(b, false)}`;
        if (list) out[out.length - 1] += `\n${text}`;
        else out.push(text);
        list = true;
        continue;
      } else {
        const text = inline(b, false);
        // A paragraph that starts like a mark of the format is not one
        if (text) out.push(text.replace(/^(#|\+|-|\d+[.)])(?=\s)/, '\\$1'));
      }
      list = false;
    }
    return out;
  };
  return joinPages(doc.pages.map((p) => [...write(whole(p)), ...p.rotated.map(mdEscape)]), separator, '\n\n');
}

const htmlEscape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function toHtml(doc: PdfDocumentLayout, title: string, lang: string): string {
  const body = bodySize(doc.pages);
  const inline = (b: TextBlock, heading: boolean) => spans(b, (t, s) => {
    let x = htmlEscape(t);
    if (s.shift) x = s.shift === 'super' ? `<sup>${x}</sup>` : `<sub>${x}</sub>`;
    if (s.strike) x = `<s>${x}</s>`;
    if (s.underline) x = `<u>${x}</u>`;
    if (s.italic) x = `<em>${x}</em>`;
    return s.bold && !heading ? `<strong>${x}</strong>` : x;
  }).replace(/\t/g, ' ').trim();
  const write = (blocks: PageBlock[]): string => {
    let out = '';
    let list = false;
    const close = () => {
      if (list) out += '</ul>\n';
      list = false;
    };
    for (const b of blocks) {
      if (b.kind === 'text' && b.bullet) {
        if (!list) out += '<ul>\n';
        list = true;
        out += `<li>${inline(b, false)}</li>\n`;
        continue;
      }
      close();
      if (b.kind === 'text') {
        const level = headingLevel(b, body);
        out += level ? `<h${level}>${inline(b, true)}</h${level}>\n` : `<p${b.align === 'left' || b.align === 'justify' ? '' : ` style="text-align:${b.align}"`}>${inline(b, false)}</p>\n`;
      } else if (b.kind === 'columns') out += b.columns.map((c) => write(c.blocks)).join('');
      else if (b.kind === 'table' && b.layout) out += b.rows.map((r) => r.cells.map((c) => write(c.blocks)).join('')).join('');
      else if (b.kind === 'table') {
        out += `<table>\n${b.rows.map((r) => `<tr>${r.cells.map((c) => {
          const texts = blockTexts(c.blocks);
          const align = texts[0]?.align;
          return `<td${c.span > 1 ? ` colspan="${c.span}"` : ''}${c.rows > 1 ? ` rowspan="${c.rows}"` : ''}${align === 'right' || align === 'center' ? ` style="text-align:${align}"` : ''}>${texts.map((t) => inline(t, false)).join('<br>')}</td>`;
        }).join('')}</tr>`).join('\n')}\n</table>\n`;
      }
    }
    close();
    return out;
  };
  const css = 'body{font-family:system-ui,sans-serif;line-height:1.5;max-width:50rem;margin:2rem auto;padding:0 1rem}table{border-collapse:collapse;margin:1rem 0}td{border:1px solid;padding:.25rem .5rem;vertical-align:top}';
  return `<!DOCTYPE html>\n<html lang="${lang}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${htmlEscape(title)}</title>\n<style>${css}</style>\n</head>\n<body>\n${doc.pages.map((p) => `<section>\n${write(whole(p))}${p.rotated.map((t) => `<p>${htmlEscape(t)}</p>\n`).join('')}</section>`).join('\n')}\n</body>\n</html>\n`;
}
