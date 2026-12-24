import DOMPurify from 'dompurify';
import { Marked } from 'marked';
import { ok, type ToolResult } from '@/core/contracts';
import { escapeHtml } from '@/core/security';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { guardText } from '@/tools/f2-05-text-operations/engine';

const TAGS = ['a', 'b', 'blockquote', 'br', 'code', 'del', 'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'img', 'li', 'ol', 'p', 'pre', 's', 'strong', 'sub', 'sup', 'table', 'tbody', 'td', 'th', 'thead', 'tr', 'ul'];

export interface MarkdownOutput {
  /** Sanitized fragment */
  html: string;
  /** Complete page for preview and download */
  page: string;
}

export function renderMarkdown(source: string, title: string, lang: string, tr: Tr = ES): ToolResult<MarkdownOutput> {
  const bad = guardText(source, tr);
  if (bad) return bad;
  const raw = new Marked({ gfm: true, async: false }).parse(source) as string;
  const purifier = DOMPurify(window);
  let removedImages = 0;
  purifier.addHook('afterSanitizeAttributes', (node) => {
    // Remote images would contact another site as soon as the document is opened
    if (node.tagName === 'IMG' && !/^data:image\/(?:png|jpeg|gif|webp);base64,/i.test(node.getAttribute('src') ?? '')) {
      removedImages++;
      node.replaceWith(node.ownerDocument.createTextNode(`[${node.getAttribute('alt') || tr('imagen', 'image')}]`));
    }
    if (node.tagName === 'A') node.setAttribute('rel', 'noopener noreferrer');
  });
  // Task list boxes become text because form controls are not allowed
  const html = purifier.sanitize(raw.replace(/<input checked="" disabled="" type="checkbox">/g, '☑').replace(/<input disabled="" type="checkbox">/g, '☐'), {
    ALLOWED_TAGS: TAGS, ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'align', 'start'], ALLOW_DATA_ATTR: false, ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|#|data:image\/(?:png|jpeg|gif|webp);base64,)/i,
  });
  // The sanitizer also reports its own wrapper document
  const removed = purifier.removed.some((r) => !('element' in r) || !/^(?:html|head|body)$/i.test(r.element.nodeName));
  purifier.removeAllHooks();
  const page = `<!DOCTYPE html>
<html lang="${escapeHtml(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title.trim() || tr('Documento', 'Document'))}</title>
<style>
:root { color-scheme: light dark; }
body { font: 16px/1.6 system-ui, sans-serif; max-width: 48rem; margin: 2rem auto; padding: 0 1rem; }
pre { overflow-x: auto; padding: 0.75rem; border: 1px solid GrayText; border-radius: 4px; }
code { font-family: ui-monospace, monospace; font-size: 0.9em; }
table { border-collapse: collapse; } th, td { border: 1px solid GrayText; padding: 0.35rem 0.6rem; }
blockquote { margin-inline: 0; padding-inline-start: 1rem; border-inline-start: 3px solid GrayText; } img { max-width: 100%; }
</style>
</head>
<body>
${html}
</body>
</html>
`;
  return ok({ html, page }, [
    ...(removedImages ? [tr(`${removedImages} imagen(es) externa(s) reemplazada(s) por su descripción.`, `${removedImages} external image(s) replaced with their description.`)] : []),
    ...(removed ? [tr('Se quitó HTML que no está permitido.', 'HTML that is not allowed was removed.')] : []),
  ]);
}
