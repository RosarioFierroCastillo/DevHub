import { fail, ok, type ToolResult } from '@/core/contracts';
import { getUtf8ByteLength } from '@/core/limits';
import { escapeHtml } from '@/core/security';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { formatJson, serializeJsonString } from '@/tools/f1-07-json-formatter/engine';
import { guardText } from '@/tools/f2-05-text-operations/engine';

export type EscapeTarget = 'sql' | 'json' | 'html' | 'csharp' | 'url';

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };

export function escapeString(text: string, target: EscapeTarget, tr: Tr = ES): ToolResult<string> {
  const bad = guardText(text, tr);
  if (bad) return bad;
  if (target === 'sql') {
    if (text.includes('\0')) return fail('NUL', tr('SQL no admite el carácter nulo.', 'SQL does not allow the null character.'));
    return ok(`'${text.replace(/'/g, "''")}'`, [tr('En una aplicación usa parámetros en lugar de concatenar SQL.', 'In an application, use parameters instead of concatenating SQL.')]);
  }
  if (target === 'json') return ok(serializeJsonString(text));
  if (target === 'html') return ok(escapeHtml(text));
  if (target === 'url') {
    try {
      return ok(encodeURIComponent(text));
    } catch {
      return fail('UNICODE', tr('El texto contiene Unicode incompleto.', 'The text contains malformed Unicode.'));
    }
  }
  const simple: Record<string, string> = { '\\': '\\\\', '"': '\\"', '\n': '\\n', '\r': '\\r', '\t': '\\t', '\0': '\\0' };
  let out = '';
  // \u keeps a fixed width; C# \x is ambiguous when followed by hex digits
  for (const c of text) {
    const code = c.charCodeAt(0);
    out += simple[c] ?? (code < 0x20 || (code >= 0x7f && code < 0xa0) || code === 0x2028 || code === 0x2029 ? `\\u${code.toString(16).padStart(4, '0')}` : c);
  }
  return ok(`"${out}"`);
}

export function unescapeString(text: string, target: EscapeTarget, tr: Tr = ES): ToolResult<string> {
  const bad = guardText(text, tr);
  if (bad) return bad;
  const invalid = () => fail<string>('INVALID', tr('El texto no es una cadena válida del formato elegido.', 'The text is not a valid string in the chosen format.'));
  const src = text.trim();
  if (target === 'sql') {
    const m = /^N?'((?:[^']|'')*)'$/s.exec(src);
    return m ? ok(m[1]!.replace(/''/g, "'")) : invalid();
  }
  if (target === 'json') {
    try {
      const v: unknown = JSON.parse(src.startsWith('"') ? src : `"${src}"`);
      return typeof v === 'string' ? ok(v) : invalid();
    } catch {
      return invalid();
    }
  }
  if (target === 'html') {
    const unknown = new Set<string>();
    const out = text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z][a-z0-9]*));/gi, (all, dec?: string, hex?: string, name?: string) => {
      if (name) {
        const v = NAMED[name];
        if (v === undefined) unknown.add(all);
        return v ?? all;
      }
      const code = dec ? Number(dec) : parseInt(hex!, 16);
      return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : all;
    });
    return ok(out, unknown.size ? [tr(`Se conservaron entidades no reconocidas: ${[...unknown].slice(0, 5).join(' ')}`, `Unrecognized entities were kept: ${[...unknown].slice(0, 5).join(' ')}`)] : []);
  }
  if (target === 'url') {
    try {
      return ok(decodeURIComponent(src));
    } catch {
      return invalid();
    }
  }
  const verbatim = /^@"((?:[^"]|"")*)"$/s.exec(src);
  if (verbatim) return ok(verbatim[1]!.replace(/""/g, '"'));
  const body = /^"((?:[^"\\\r\n]|\\.)*)"$/s.exec(src)?.[1];
  if (body === undefined) return invalid();
  const map: Record<string, string> = { '\\': '\\', '"': '"', "'": "'", n: '\n', r: '\r', t: '\t', '0': '\0', a: '\x07', b: '\b', f: '\f', v: '\v' };
  let failed = false;
  const out = body.replace(/\\(?:u([0-9a-fA-F]{4})|U([0-9a-fA-F]{8})|x([0-9a-fA-F]{1,4})|(.))/gs, (_, u?: string, big?: string, x?: string, c?: string) => {
    if (c !== undefined) {
      if (map[c] === undefined) failed = true;
      return map[c] ?? '';
    }
    const code = parseInt((u ?? big ?? x)!, 16);
    if (code > 0x10ffff) {
      failed = true;
      return '';
    }
    return big ? String.fromCodePoint(code) : String.fromCharCode(code);
  });
  return failed ? invalid() : ok(out);
}

export type MinifyLanguage = 'json' | 'css' | 'js' | 'html';

async function minifyCss(text: string, tr: Tr): Promise<ToolResult<string>> {
  const [{ parse }, { minify }] = await Promise.all([import('css-tree'), import('csso')]);
  let problem = '';
  parse(text, {
    positions: true,
    onParseError: (e) => {
      problem ||= `${e.message} (${tr('línea', 'line')} ${(e as unknown as { line?: number }).line ?? '?'})`;
    },
  });
  if (problem) return fail('CSS', `CSS: ${problem}`);
  // restructure merges and reorders rules; disabled to preserve the cascade exactly
  return ok(minify(text, { restructure: false, comments: 'exclamation' }).css);
}

async function minifyHtml(text: string, tr: Tr): Promise<ToolResult<string>> {
  const { parse, parseFragment, serialize, defaultTreeAdapter: ad } = await import('parse5');
  const errors: string[] = [];
  const onParseError = (e: { code: string; startLine: number }) => {
    if (e.code !== 'missing-doctype') errors.push(`${e.code} (${tr('línea', 'line')} ${e.startLine})`);
  };
  const isDocument = /^\s*(<!--[\s\S]*?-->\s*)*(<!doctype|<html[\s>])/i.test(text);
  const root = isDocument ? parse(text, { onParseError }) : parseFragment(text, { onParseError });
  if (errors.length) return fail('HTML', `HTML: ${errors.slice(0, 5).join('; ')}`);
  const KEEP = new Set(['pre', 'textarea', 'script', 'style', 'plaintext', 'xmp']);
  type Parent = Parameters<typeof ad.getChildNodes>[0];
  const walk = (node: Parent) => {
    for (const child of [...ad.getChildNodes(node)]) {
      if (ad.isCommentNode(child)) {
        // Conditional comments still carry meaning for legacy email clients
        if (!/^\[if\s|<!\[endif\]$/i.test(ad.getCommentNodeContent(child))) ad.detachNode(child);
      } else if (ad.isTextNode(child)) child.value = child.value.replace(/[ \t\r\n\f]+/g, ' ');
      else if (ad.isElementNode(child)) {
        if (!KEEP.has(ad.getTagName(child))) walk('content' in child ? (child.content as Parent) : child);
      }
    }
  };
  walk(root);
  return ok(serialize(root), [tr('Los espacios se reducen a uno, sin eliminarlos del todo. Revisa el resultado si usas CSS white-space: pre fuera de <pre>.', 'Whitespace is reduced to one space, not removed. Review the result if you use CSS white-space: pre outside <pre>.')]);
}

export async function minifySource(text: string, lang: MinifyLanguage, tr: Tr = ES): Promise<ToolResult<{ code: string; before: number; after: number }>> {
  const bad = guardText(text, tr);
  if (bad) return bad;
  let res: ToolResult<string>;
  if (lang === 'json') {
    const r = formatJson(text, { mode: 'minify', indent: 2, sortKeys: false, duplicateKeyPolicy: 'reject', largeNumberPolicy: 'preserve-warn' });
    res = r.ok ? ok(r.data.formatted, r.warnings) : r;
  } else if (lang === 'css') res = await minifyCss(text, tr);
  else if (lang === 'html') res = await minifyHtml(text, tr);
  else {
    const { minify } = await import('terser');
    try {
      const module = /^\s*(import|export)\b/m.test(text);
      const out = await minify(text, { module, compress: { passes: 1, toplevel: false }, mangle: { toplevel: false }, format: { comments: /^!|@license|@preserve/i } });
      res = ok(out.code ?? '');
    } catch (err) {
      const e = err as { message?: string; line?: number; col?: number };
      return fail('JS', `JavaScript: ${e.message ?? ''} (${tr('línea', 'line')} ${e.line ?? '?'}, ${tr('columna', 'column')} ${e.col ?? '?'})`);
    }
  }
  if (!res.ok) return res;
  return ok({ code: res.data, before: getUtf8ByteLength(text), after: getUtf8ByteLength(res.data) }, res.warnings);
}
