export type XmlNode =
  | XmlElementNode
  | XmlTextNode
  | XmlCdataNode
  | XmlCommentNode
  | XmlProcessingInstructionNode;

export interface XmlAttribute {
  name: string;
  value: string;
}

export interface XmlElementNode {
  kind: 'element';
  name: string;
  attributes: XmlAttribute[];
  children: XmlNode[];
}

export interface XmlTextNode {
  kind: 'text';
  value: string;
}

export interface XmlCdataNode {
  kind: 'cdata';
  value: string;
}

export interface XmlCommentNode {
  kind: 'comment';
  value: string;
}

export interface XmlProcessingInstructionNode {
  kind: 'pi';
  target: string;
  content: string;
}

export interface XmlDocumentAst {
  declaration: XmlProcessingInstructionNode | null;
  leadingNodes: XmlNode[];
  root: XmlElementNode;
  trailingNodes: XmlNode[];
}

export class XmlParseError extends Error {
  public readonly code: string;
  public readonly line: number;
  public readonly column: number;

  constructor(code: string, message: string, line: number, column: number) {
    super(`${message} (línea ${line}, columna ${column})`);
    this.name = 'XmlParseError';
    this.code = code;
    this.line = line;
    this.column = column;
  }
}

const NAME_START_RE = /^[A-Za-z_:]$/;
const NAME_CHAR_RE = /^[A-Za-z0-9._\-:]$/;

export function decodeXmlEntities(raw: string, line: number, col: number): string {
  let result = '';
  let i = 0;
  while (i < raw.length) {
    const ch = raw[i];
    if (ch !== '&') {
      result += ch;
      i++;
      continue;
    }
    const semi = raw.indexOf(';', i + 1);
    if (semi === -1) {
      throw new XmlParseError(
        'XML_INVALID_ENTITY',
        "Referencia de entidad '&' sin ';' de cierre",
        line,
        col + i
      );
    }
    const entity = raw.slice(i + 1, semi);
    if (entity === 'amp') result += '&';
    else if (entity === 'lt') result += '<';
    else if (entity === 'gt') result += '>';
    else if (entity === 'quot') result += '"';
    else if (entity === 'apos') result += "'";
    else if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const hex = entity.slice(2);
      if (!/^[0-9a-fA-F]+$/.test(hex)) {
        throw new XmlParseError('XML_INVALID_CHAR_REF', `Referencia hexadecimal inválida &${entity};`, line, col + i);
      }
      const cp = Number.parseInt(hex, 16);
      if (cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) {
        throw new XmlParseError('XML_INVALID_CODEPOINT', `Punto de código XML inválido &${entity};`, line, col + i);
      }
      result += String.fromCodePoint(cp);
    } else if (entity.startsWith('#')) {
      const dec = entity.slice(1);
      if (!/^[0-9]+$/.test(dec)) {
        throw new XmlParseError('XML_INVALID_CHAR_REF', `Referencia decimal inválida &${entity};`, line, col + i);
      }
      const cp = Number.parseInt(dec, 10);
      if (cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) {
        throw new XmlParseError('XML_INVALID_CODEPOINT', `Punto de código XML inválido &${entity};`, line, col + i);
      }
      result += String.fromCodePoint(cp);
    } else {
      throw new XmlParseError(
        'XML_EXTERNAL_OR_UNKNOWN_ENTITY',
        `Entidad no estándar o externa rechazada (&${entity};)`,
        line,
        col + i
      );
    }
    i = semi + 1;
  }
  return result;
}

export function encodeXmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function encodeXmlAttr(text: string): string {
  return encodeXmlText(text).replace(/"/g, '&quot;');
}

export function parseStrictXml(input: string): XmlDocumentAst {
  const src = input.startsWith('\uFEFF') ? input.slice(1) : input;
  let pos = 0;
  let line = 1;
  let col = 1;
  const maxDepth = 256;

  function advance(count: number = 1): void {
    for (let k = 0; k < count && pos < src.length; k++) {
      if (src[pos] === '\n') {
        line++;
        col = 1;
      } else {
        col++;
      }
      pos++;
    }
  }

  function skipWhitespace(): void {
    while (pos < src.length) {
      const c = src[pos];
      if (c === ' ' || c === '\t' || c === '\r' || c === '\n') {
        advance(1);
      } else {
        break;
      }
    }
  }

  function startsWith(prefix: string): boolean {
    return src.startsWith(prefix, pos);
  }

  function readName(): string {
    const startPos = pos;
    const first = src[pos];
    if (!first || (!NAME_START_RE.test(first) && first.charCodeAt(0) < 0xc0)) {
      throw new XmlParseError('XML_INVALID_NAME', 'Nombre XML inválido o vacío', line, col);
    }
    advance(1);
    while (pos < src.length) {
      const ch = src[pos];
      if (ch && (NAME_CHAR_RE.test(ch) || ch.charCodeAt(0) >= 0xc0)) {
        advance(1);
      } else {
        break;
      }
    }
    return src.slice(startPos, pos);
  }

  function parseComment(): XmlCommentNode {
    const startLine = line;
    const startCol = col;
    advance(4); // <!--
    const endIdx = src.indexOf('-->', pos);
    if (endIdx === -1) {
      throw new XmlParseError('XML_UNCLOSED_COMMENT', 'Comentario XML sin cierre -->', startLine, startCol);
    }
    const content = src.slice(pos, endIdx);
    if (content.includes('--')) {
      throw new XmlParseError('XML_INVALID_COMMENT', "Comentario XML no puede contener '--' interno", startLine, startCol);
    }
    advance(endIdx - pos + 3);
    return { kind: 'comment', value: content };
  }

  function parseProcessingInstruction(): XmlProcessingInstructionNode {
    const startLine = line;
    const startCol = col;
    advance(2); // <?
    const target = readName();
    const endIdx = src.indexOf('?>', pos);
    if (endIdx === -1) {
      throw new XmlParseError('XML_UNCLOSED_PI', 'Instrucción de procesamiento sin cierre ?>', startLine, startCol);
    }
    const content = src.slice(pos, endIdx).trim();
    advance(endIdx - pos + 2);
    return { kind: 'pi', target, content };
  }

  function parseCdata(): XmlCdataNode {
    const startLine = line;
    const startCol = col;
    advance(9); // <![CDATA[
    const endIdx = src.indexOf(']]>', pos);
    if (endIdx === -1) {
      throw new XmlParseError('XML_UNCLOSED_CDATA', 'Sección CDATA sin cierre ]]>', startLine, startCol);
    }
    const value = src.slice(pos, endIdx);
    advance(endIdx - pos + 3);
    return { kind: 'cdata', value };
  }

  function rejectDtdOrEntity(): never {
    throw new XmlParseError(
      'XML_DTD_FORBIDDEN',
      'Declaraciones DOCTYPE, DTD y entidades externas (XXE) están prohibidas por seguridad',
      line,
      col
    );
  }

  function parseElement(depth: number): XmlElementNode {
    if (depth > maxDepth) {
      throw new XmlParseError('XML_MAX_DEPTH', `Profundidad máxima XML excedida (${maxDepth})`, line, col);
    }
    const openLine = line;
    const openCol = col;
    advance(1); // <
    const tagName = readName();
    const attributes: XmlAttribute[] = [];
    const seenAttrs = new Set<string>();

    while (pos < src.length) {
      const beforeWs = pos;
      skipWhitespace();
      if (startsWith('/>')) {
        advance(2);
        return { kind: 'element', name: tagName, attributes, children: [] };
      }
      if (src[pos] === '>') {
        advance(1);
        break;
      }
      if (pos === beforeWs) {
        throw new XmlParseError(
          'XML_EXPECTED_WHITESPACE',
          `Se esperaba espacio entre atributos en <${tagName}>`,
          line,
          col
        );
      }
      const attrLine = line;
      const attrCol = col;
      const attrName = readName();
      if (seenAttrs.has(attrName)) {
        throw new XmlParseError(
          'XML_DUPLICATE_ATTR',
          `Atributo duplicado '${attrName}' en <${tagName}>`,
          attrLine,
          attrCol
        );
      }
      seenAttrs.add(attrName);
      skipWhitespace();
      if (src[pos] !== '=') {
        throw new XmlParseError('XML_EXPECTED_EQUALS', `Se esperaba '=' después del atributo '${attrName}'`, line, col);
      }
      advance(1);
      skipWhitespace();
      const quote = src[pos];
      if (quote !== '"' && quote !== "'") {
        throw new XmlParseError('XML_EXPECTED_QUOTE', `Valor del atributo '${attrName}' debe ir entre comillas`, line, col);
      }
      advance(1);
      const valLine = line;
      const valCol = col;
      const closeQuoteIdx = src.indexOf(quote, pos);
      if (closeQuoteIdx === -1) {
        throw new XmlParseError('XML_UNCLOSED_ATTR', `Comilla sin cerrar en atributo '${attrName}'`, valLine, valCol);
      }
      const rawVal = src.slice(pos, closeQuoteIdx);
      if (rawVal.includes('<')) {
        throw new XmlParseError('XML_LT_IN_ATTR', `Carácter '<' no permitido en atributo '${attrName}'`, valLine, valCol);
      }
      const decodedVal = decodeXmlEntities(rawVal, valLine, valCol);
      advance(closeQuoteIdx - pos + 1);
      attributes.push({ name: attrName, value: decodedVal });
    }

    const children: XmlNode[] = [];
    while (pos < src.length) {
      if (startsWith('</')) {
        const closeLine = line;
        const closeCol = col;
        advance(2);
        const closeName = readName();
        skipWhitespace();
        if (src[pos] !== '>') {
          throw new XmlParseError('XML_MALFORMED_CLOSE', `Etiqueta de cierre </${closeName}> mal formada`, closeLine, closeCol);
        }
        advance(1);
        if (closeName !== tagName) {
          throw new XmlParseError(
            'XML_MISMATCHED_TAG',
            `Etiqueta de cierre </${closeName}> no coincide con <${tagName}> abierta en línea ${openLine}`,
            closeLine,
            closeCol
          );
        }
        return { kind: 'element', name: tagName, attributes, children };
      }

      if (startsWith('<!--')) {
        children.push(parseComment());
      } else if (startsWith('<![CDATA[')) {
        children.push(parseCdata());
      } else if (startsWith('<!')) {
        rejectDtdOrEntity();
      } else if (startsWith('<?')) {
        const pi = parseProcessingInstruction();
        if (pi.target.toLowerCase() === 'xml') {
          throw new XmlParseError('XML_MISPLACED_DECL', 'Declaración <?xml?> solo puede aparecer al inicio', line, col);
        }
        children.push(pi);
      } else if (src[pos] === '<') {
        children.push(parseElement(depth + 1));
      } else {
        const txtLine = line;
        const txtCol = col;
        const nextLt = src.indexOf('<', pos);
        const rawText = nextLt === -1 ? src.slice(pos) : src.slice(pos, nextLt);
        if (rawText.includes(']]>')) {
          throw new XmlParseError('XML_INVALID_TEXT', "Secuencia ']]>' no permitida en texto plano", txtLine, txtCol);
        }
        const decoded = decodeXmlEntities(rawText, txtLine, txtCol);
        advance(rawText.length);
        if (decoded.length > 0) {
          children.push({ kind: 'text', value: decoded });
        }
      }
    }

    throw new XmlParseError(
      'XML_UNCLOSED_TAG',
      `Elemento <${tagName}> abierto en línea ${openLine} no fue cerrado`,
      openLine,
      openCol
    );
  }

  skipWhitespace();
  if (pos >= src.length) {
    throw new XmlParseError('XML_EMPTY', 'El documento XML está vacío', 1, 1);
  }

  let declaration: XmlProcessingInstructionNode | null = null;
  if (startsWith('<?xml') && (src[pos + 5] === ' ' || src[pos + 5] === '\t' || src[pos + 5] === '?')) {
    declaration = parseProcessingInstruction();
  }

  const leadingNodes: XmlNode[] = [];
  let root: XmlElementNode | null = null;
  const trailingNodes: XmlNode[] = [];

  while (pos < src.length) {
    skipWhitespace();
    if (pos >= src.length) break;

    if (startsWith('<!--')) {
      const c = parseComment();
      if (!root) leadingNodes.push(c);
      else trailingNodes.push(c);
    } else if (startsWith('<!')) {
      rejectDtdOrEntity();
    } else if (startsWith('<?')) {
      const pi = parseProcessingInstruction();
      if (pi.target.toLowerCase() === 'xml') {
        throw new XmlParseError('XML_MISPLACED_DECL', 'Declaración <?xml?> duplicada o fuera del inicio', line, col);
      }
      if (!root) leadingNodes.push(pi);
      else trailingNodes.push(pi);
    } else if (startsWith('</')) {
      throw new XmlParseError('XML_UNEXPECTED_CLOSE', 'Etiqueta de cierre sin elemento abierto', line, col);
    } else if (src[pos] === '<') {
      if (root !== null) {
        throw new XmlParseError('XML_MULTIPLE_ROOTS', 'Un documento XML solo puede tener un elemento raíz', line, col);
      }
      root = parseElement(1);
    } else {
      throw new XmlParseError('XML_TEXT_OUTSIDE_ROOT', 'Texto fuera del elemento raíz XML', line, col);
    }
  }

  if (!root) {
    throw new XmlParseError('XML_NO_ROOT', 'El documento XML no contiene elemento raíz', line, col);
  }

  return { declaration, leadingNodes, root, trailingNodes };
}

export interface XmlFormatOptions {
  mode: 'pretty' | 'minify';
  indentUnit: string;
  selfCloseEmpty?: boolean;
}

function hasXmlSpacePreserve(el: XmlElementNode): boolean {
  const attr = el.attributes.find((a) => a.name === 'xml:space');
  return attr?.value === 'preserve';
}

export function serializeXmlAst(doc: XmlDocumentAst, options: XmlFormatOptions): string {
  const { mode, indentUnit, selfCloseEmpty = true } = options;
  const nl = mode === 'pretty' ? '\n' : '';

  function serializeAttrs(attrs: XmlAttribute[]): string {
    if (attrs.length === 0) return '';
    return ' ' + attrs.map((a) => `${a.name}="${encodeXmlAttr(a.value)}"`).join(' ');
  }

  function serializeNode(node: XmlNode, depth: number, preserveSpace: boolean): string {
    const pad = mode === 'pretty' && !preserveSpace ? indentUnit.repeat(depth) : '';

    if (node.kind === 'comment') {
      return `${pad}<!--${node.value}-->`;
    }
    if (node.kind === 'pi') {
      const body = node.content.length > 0 ? ` ${node.content}` : '';
      return `${pad}<?${node.target}${body}?>`;
    }
    if (node.kind === 'cdata') {
      return `${pad}<![CDATA[${node.value}]]>`;
    }
    if (node.kind === 'text') {
      return encodeXmlText(node.value);
    }

    const effectivePreserve = preserveSpace || hasXmlSpacePreserve(node);
    const attrsStr = serializeAttrs(node.attributes);

    if (node.children.length === 0) {
      return selfCloseEmpty
        ? `${pad}<${node.name}${attrsStr}/>`
        : `${pad}<${node.name}${attrsStr}></${node.name}>`;
    }

    const hasElementOrCommentChild = node.children.some(
      (c) => c.kind === 'element' || c.kind === 'comment' || c.kind === 'pi'
    );
    const hasNonWhitespaceText = node.children.some(
      (c) => (c.kind === 'text' && c.value.trim().length > 0) || c.kind === 'cdata'
    );

    // Mixed content (<p>Hello <b>world</b>!</p>) or xml:space="preserve" or pure text leaf:
    // preserve exact inline children without destructive indentation!
    if (effectivePreserve || !hasElementOrCommentChild || (hasElementOrCommentChild && hasNonWhitespaceText)) {
      const inner = node.children
        .map((child) => serializeNode(child, 0, true))
        .join('');
      return `${pad}<${node.name}${attrsStr}>${inner}</${node.name}>`;
    }

    // Pure element container (only element/comment/PI children + ignorable formatting whitespace)
    const structuralChildren = node.children.filter(
      (c) => !(c.kind === 'text' && c.value.trim().length === 0)
    );

    if (structuralChildren.length === 0) {
      // Whitespace-only text inside leaf element (significant whitespace!) -> preserve exact text!
      const rawWs = node.children
        .map((c) => (c.kind === 'text' ? encodeXmlText(c.value) : ''))
        .join('');
      return `${pad}<${node.name}${attrsStr}>${rawWs}</${node.name}>`;
    }

    const innerFormatted = structuralChildren
      .map((child) => serializeNode(child, depth + 1, false))
      .join(nl);

    return `${pad}<${node.name}${attrsStr}>${nl}${innerFormatted}${nl}${pad}</${node.name}>`;
  }

  const parts: string[] = [];
  if (doc.declaration) {
    const body = doc.declaration.content.length > 0 ? ` ${doc.declaration.content}` : '';
    parts.push(`<?${doc.declaration.target}${body}?>`);
  }
  for (const n of doc.leadingNodes) {
    parts.push(serializeNode(n, 0, false));
  }
  parts.push(serializeNode(doc.root, 0, false));
  for (const n of doc.trailingNodes) {
    parts.push(serializeNode(n, 0, false));
  }

  return parts.join(nl);
}

export function localXmlName(qualifiedName: string): string {
  const colon = qualifiedName.indexOf(':');
  return colon >= 0 ? qualifiedName.slice(colon + 1) : qualifiedName;
}

export function getXmlAttr(el: XmlElementNode, attrLocalOrFull: string): string | undefined {
  const found = el.attributes.find(
    (a) => a.name === attrLocalOrFull || localXmlName(a.name) === attrLocalOrFull
  );
  return found?.value;
}

export function findXmlDescendants(root: XmlElementNode, targetLocalName: string): XmlElementNode[] {
  const matches: XmlElementNode[] = [];
  function walk(node: XmlElementNode): void {
    if (localXmlName(node.name) === targetLocalName) {
      matches.push(node);
    }
    for (const child of node.children) {
      if (child.kind === 'element') {
        walk(child);
      }
    }
  }
  walk(root);
  return matches;
}

export function extractXmlTextContent(node: XmlElementNode): string {
  let out = '';
  for (const child of node.children) {
    if (child.kind === 'text' || child.kind === 'cdata') {
      out += child.value;
    } else if (child.kind === 'element') {
      out += extractXmlTextContent(child);
    }
  }
  return out;
}
