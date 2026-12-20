import { fail, ok, type ToolResult } from '@/core/contracts';
import { checkTextSizeLimit, formatBytes, LIMITS } from '@/core/limits';
import {
  parseStrictXml,
  serializeXmlAst,
  XmlParseError,
  type XmlElementNode,
} from '@/core/xml/strictXml';

export interface XmlFormatterOptions {
  mode: 'pretty' | 'minify';
  indent: 2 | 4 | 'tab';
  selfCloseEmpty: boolean;
}

export interface XmlFormatterOutput {
  formattedXml: string;
  rootTag: string;
  elementCount: number;
  attributeCount: number;
  maxDepth: number;
}

export const DEFAULT_XML_FORMATTER_OPTIONS: XmlFormatterOptions = {
  mode: 'pretty',
  indent: 2,
  selfCloseEmpty: true,
};

function computeStats(root: XmlElementNode): {
  elementCount: number;
  attributeCount: number;
  maxDepth: number;
} {
  let elementCount = 0;
  let attributeCount = 0;
  let maxDepth = 0;

  function walk(el: XmlElementNode, depth: number): void {
    elementCount++;
    attributeCount += el.attributes.length;
    if (depth > maxDepth) maxDepth = depth;
    for (const c of el.children) {
      if (c.kind === 'element') walk(c, depth + 1);
    }
  }
  walk(root, 1);
  return { elementCount, attributeCount, maxDepth };
}

export function formatXmlDocument(
  input: string,
  partial?: Partial<XmlFormatterOptions>
): ToolResult<XmlFormatterOutput> {
  const options: XmlFormatterOptions = { ...DEFAULT_XML_FORMATTER_OPTIONS, ...partial };
  const sizeCheck = checkTextSizeLimit(input, LIMITS.MAX_TEXT_BYTES);
  if (!sizeCheck.allowed) {
    return fail(
      'XML_TOO_LARGE',
      `El documento XML excede el límite de ${formatBytes(sizeCheck.maxBytes)}.`
    );
  }

  try {
    const ast = parseStrictXml(input);
    const indentUnit = options.indent === 'tab' ? '\t' : ' '.repeat(options.indent);
    const formattedXml = serializeXmlAst(ast, {
      mode: options.mode,
      indentUnit,
      selfCloseEmpty: options.selfCloseEmpty,
    });
    const stats = computeStats(ast.root);
    return ok({
      formattedXml,
      rootTag: ast.root.name,
      ...stats,
    });
  } catch (err) {
    if (err instanceof XmlParseError) {
      return fail(err.code, err.message, { line: err.line, column: err.column });
    }
    return fail('XML_PARSE_ERROR', err instanceof Error ? err.message : 'Error al validar XML.');
  }
}
