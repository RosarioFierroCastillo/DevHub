import { fail, ok, type ToolResult } from '@/core/contracts';
import { checkTextSizeLimit, formatBytes, getUtf8ByteLength } from '@/core/limits';
import {
  DEFAULT_JSON_FORMATTER_OPTIONS,
  JSON_FORMATTER_LIMITS,
  type DuplicateKeyIssue,
  type JsonErrorDetails,
  type JsonFormatterOptions,
  type JsonFormatterOutput,
  type JsonIndentOption,
  type JsonPosition,
  type LargeNumberIssue,
} from './schema';

export * from './schema';

export type JsonAstNode =
  | JsonObjectNode
  | JsonArrayNode
  | JsonStringNode
  | JsonNumberNode
  | JsonBooleanNode
  | JsonNullNode;

export interface JsonObjectEntry {
  key: JsonStringNode;
  value: JsonAstNode;
}

export interface JsonObjectNode {
  kind: 'object';
  entries: JsonObjectEntry[];
  position: JsonPosition;
}

export interface JsonArrayNode {
  kind: 'array';
  items: JsonAstNode[];
  position: JsonPosition;
}

export interface JsonStringNode {
  kind: 'string';
  value: string;
  raw: string;
  position: JsonPosition;
}

export interface JsonNumberNode {
  kind: 'number';
  raw: string;
  isUnsafe: boolean;
  unsafeReason?: 'unsafe-integer' | 'float-precision';
  position: JsonPosition;
}

export interface JsonBooleanNode {
  kind: 'boolean';
  value: boolean;
  position: JsonPosition;
}

export interface JsonNullNode {
  kind: 'null';
  position: JsonPosition;
}

class JsonParseException extends Error {
  readonly code: string;
  readonly details: JsonErrorDetails;

  constructor(code: string, message: string, details: JsonErrorDetails) {
    super(message);
    this.name = 'JsonParseException';
    this.code = code;
    this.details = details;
  }
}

const MIN_SAFE_BIGINT = BigInt(Number.MIN_SAFE_INTEGER); // -9007199254740991n
const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER); //  9007199254740991n

/**
 * Converts a finite decimal numeric literal into canonical scientific string
 * ("[-]digits*eScale" or "0") to detect exact decimal rounding loss in IEEE-754 double.
 */
function canonicalizeFiniteDecimal(numStr: string): string {
  let s = numStr;
  let negative = false;
  if (s.startsWith('-')) {
    negative = true;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    s = s.slice(1);
  }

  const expIdx = s.search(/[eE]/);
  const mantissa = expIdx >= 0 ? s.slice(0, expIdx) : s;
  const expPart = expIdx >= 0 ? s.slice(expIdx + 1) : '0';

  const dotIdx = mantissa.indexOf('.');
  const intPart = dotIdx >= 0 ? mantissa.slice(0, dotIdx) : mantissa;
  const fracPart = dotIdx >= 0 ? mantissa.slice(dotIdx + 1) : '';

  const combined = intPart + fracPart;
  const sig = combined.replace(/^0+/, '');
  if (sig.length === 0) {
    return '0';
  }

  const trimmed = sig.replace(/0+$/, '');
  const trailingZeros = sig.length - trimmed.length;
  const expValue = Number(expPart) - fracPart.length + trailingZeros;

  return `${negative ? '-' : ''}${trimmed}e${expValue}`;
}

export function inspectJsonNumberPrecision(
  raw: string
): { isUnsafe: false } | { isUnsafe: true; reason: 'unsafe-integer' | 'float-precision' } {
  if (/^-?\d+$/.test(raw)) {
    const big = BigInt(raw);
    if (big < MIN_SAFE_BIGINT || big > MAX_SAFE_BIGINT) {
      return { isUnsafe: true, reason: 'unsafe-integer' };
    }
    return { isUnsafe: false };
  }

  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return { isUnsafe: true, reason: 'float-precision' };
  }

  if (canonicalizeFiniteDecimal(raw) !== canonicalizeFiniteDecimal(parsed.toString())) {
    return { isUnsafe: true, reason: 'float-precision' };
  }

  return { isUnsafe: false };
}

function isHexDigit(code: number): boolean {
  return (
    (code >= 0x30 && code <= 0x39) || // 0-9
    (code >= 0x41 && code <= 0x46) || // A-F
    (code >= 0x61 && code <= 0x66) // a-f
  );
}

function isDigit(code: number): boolean {
  return code >= 0x30 && code <= 0x39;
}

function formatJsonPath(basePath: string, key: string): string {
  if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key)) {
    return `${basePath}.${key}`;
  }
  return `${basePath}[${serializeJsonString(key)}]`;
}

export function serializeJsonString(value: string): string {
  let out = '"';
  const len = value.length;
  for (let i = 0; i < len; i++) {
    const code = value.charCodeAt(i);
    if (code === 0x22) {
      out += '\\"';
    } else if (code === 0x5c) {
      out += '\\\\';
    } else if (code === 0x08) {
      out += '\\b';
    } else if (code === 0x0c) {
      out += '\\f';
    } else if (code === 0x0a) {
      out += '\\n';
    } else if (code === 0x0d) {
      out += '\\r';
    } else if (code === 0x09) {
      out += '\\t';
    } else if (code <= 0x1f) {
      out += `\\u${code.toString(16).padStart(4, '0')}`;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < len ? value.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += value.slice(i, i + 2);
        i++;
      } else {
        out += `\\u${code.toString(16).padStart(4, '0')}`;
      }
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      out += `\\u${code.toString(16).padStart(4, '0')}`;
    } else {
      out += value[i];
    }
  }
  out += '"';
  return out;
}

class Rfc8259Parser {
  private readonly src: string;
  private readonly len: number;
  private readonly options: JsonFormatterOptions;
  private pos = 0;
  private line = 1;
  private col = 1;

  readonly duplicateKeys: DuplicateKeyIssue[] = [];
  readonly largeNumbers: LargeNumberIssue[] = [];
  nodeCount = 0;
  maxDepth = 0;
  objectCount = 0;
  arrayCount = 0;

  constructor(source: string, options: JsonFormatterOptions) {
    this.src = source;
    this.len = source.length;
    this.options = options;
  }

  private currentPosition(): JsonPosition {
    return { line: this.line, column: this.col, offset: this.pos };
  }

  private syntaxError(message: string, pos: JsonPosition = this.currentPosition()): never {
    throw new JsonParseException(
      'SYNTAX_ERROR',
      `${message} (line ${pos.line}, column ${pos.column}, offset ${pos.offset})`,
      { position: pos }
    );
  }

  private advanceChar(): void {
    const code = this.src.charCodeAt(this.pos);
    this.pos++;
    if (code === 0x0a) {
      this.line++;
      this.col = 1;
    } else if (code === 0x0d) {
      if (this.pos < this.len && this.src.charCodeAt(this.pos) === 0x0a) {
        this.pos++;
      }
      this.line++;
      this.col = 1;
    } else {
      this.col++;
    }
  }

  private skipWhitespace(): void {
    while (this.pos < this.len) {
      const code = this.src.charCodeAt(this.pos);
      if (code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d) {
        this.advanceChar();
      } else {
        break;
      }
    }
  }

  parseDocument(): JsonAstNode {
    this.skipWhitespace();
    if (this.pos >= this.len) {
      throw new JsonParseException('EMPTY_INPUT', 'JSON input is empty.', {
        position: this.currentPosition(),
      });
    }

    const root = this.parseValue('$', 1);
    this.skipWhitespace();

    if (this.pos < this.len) {
      this.syntaxError('Unexpected trailing characters after root JSON value');
    }

    return root;
  }

  private parseValue(path: string, depth: number): JsonAstNode {
    if (depth > JSON_FORMATTER_LIMITS.MAX_NESTING_DEPTH) {
      const pos = this.currentPosition();
      throw new JsonParseException(
        'MAX_DEPTH_EXCEEDED',
        `Maximum JSON nesting depth (${JSON_FORMATTER_LIMITS.MAX_NESTING_DEPTH}) exceeded at line ${pos.line}, column ${pos.column}`,
        { position: pos, path }
      );
    }

    if (depth > this.maxDepth) {
      this.maxDepth = depth;
    }

    this.skipWhitespace();
    if (this.pos >= this.len) {
      this.syntaxError('Unexpected end of JSON input');
    }

    const code = this.src.charCodeAt(this.pos);

    if (code === 0x7b) {
      // '{'
      return this.parseObject(path, depth);
    }
    if (code === 0x5b) {
      // '['
      return this.parseArray(path, depth);
    }
    if (code === 0x22) {
      // '"'
      return this.parseString();
    }
    if (code === 0x2d || isDigit(code)) {
      // '-' or '0'..'9'
      return this.parseNumber(path);
    }
    if (code === 0x74) {
      // 'true'
      return this.parseLiteral('true', true);
    }
    if (code === 0x66) {
      // 'false'
      return this.parseLiteral('false', false);
    }
    if (code === 0x6e) {
      // 'null'
      return this.parseNull();
    }

    const ch = this.src[this.pos] ?? '';
    this.syntaxError(`Unexpected token '${ch}'`);
  }

  private parseObject(path: string, depth: number): JsonObjectNode {
    const startPos = this.currentPosition();
    this.nodeCount++;
    this.objectCount++;
    this.advanceChar(); // consume '{'
    this.skipWhitespace();

    const entries: JsonObjectEntry[] = [];
    const seenKeys = new Map<string, JsonPosition>();

    if (this.pos < this.len && this.src.charCodeAt(this.pos) === 0x7d) {
      this.advanceChar(); // consume '}'
      return { kind: 'object', entries, position: startPos };
    }

    while (true) {
      this.skipWhitespace();
      if (this.pos >= this.len) {
        this.syntaxError('Unterminated JSON object; expected property key or "}"');
      }

      if (this.src.charCodeAt(this.pos) !== 0x22) {
        this.syntaxError('Expected double-quoted property name in JSON object');
      }

      const keyNode = this.parseString(false);
      const childPath = formatJsonPath(path, keyNode.value);

      const previousPos = seenKeys.get(keyNode.value);
      if (previousPos !== undefined) {
        const dupIssue: DuplicateKeyIssue = {
          path: childPath,
          key: keyNode.value,
          line: keyNode.position.line,
          column: keyNode.position.column,
          offset: keyNode.position.offset,
          firstLine: previousPos.line,
          firstColumn: previousPos.column,
        };
        this.duplicateKeys.push(dupIssue);

        if (this.options.duplicateKeyPolicy === 'reject') {
          throw new JsonParseException(
            'DUPLICATE_KEY',
            `Duplicate key "${keyNode.value}" at ${childPath} (line ${keyNode.position.line}, column ${keyNode.position.column}; first seen at line ${previousPos.line}, column ${previousPos.column})`,
            {
              position: keyNode.position,
              path: childPath,
              key: keyNode.value,
              firstPosition: { line: previousPos.line, column: previousPos.column },
            }
          );
        }
      } else {
        seenKeys.set(keyNode.value, keyNode.position);
      }

      this.skipWhitespace();
      if (this.pos >= this.len || this.src.charCodeAt(this.pos) !== 0x3a) {
        this.syntaxError('Expected ":" after property name in JSON object');
      }
      this.advanceChar(); // consume ':'

      const valueNode = this.parseValue(childPath, depth + 1);
      entries.push({ key: keyNode, value: valueNode });

      this.skipWhitespace();
      if (this.pos >= this.len) {
        this.syntaxError('Unterminated JSON object; expected "," or "}"');
      }

      const nextCode = this.src.charCodeAt(this.pos);
      if (nextCode === 0x7d) {
        this.advanceChar(); // consume '}'
        break;
      }
      if (nextCode === 0x2c) {
        const commaPos = this.currentPosition();
        this.advanceChar(); // consume ','
        this.skipWhitespace();
        if (this.pos < this.len && this.src.charCodeAt(this.pos) === 0x7d) {
          this.syntaxError('Trailing comma is not allowed in JSON object', commaPos);
        }
        continue;
      }

      this.syntaxError('Expected "," or "}" in JSON object');
    }

    return { kind: 'object', entries, position: startPos };
  }

  private parseArray(path: string, depth: number): JsonArrayNode {
    const startPos = this.currentPosition();
    this.nodeCount++;
    this.arrayCount++;
    this.advanceChar(); // consume '['
    this.skipWhitespace();

    const items: JsonAstNode[] = [];

    if (this.pos < this.len && this.src.charCodeAt(this.pos) === 0x5d) {
      this.advanceChar(); // consume ']'
      return { kind: 'array', items, position: startPos };
    }

    let index = 0;
    while (true) {
      const itemPath = `${path}[${index}]`;
      const item = this.parseValue(itemPath, depth + 1);
      items.push(item);
      index++;

      this.skipWhitespace();
      if (this.pos >= this.len) {
        this.syntaxError('Unterminated JSON array; expected "," or "]"');
      }

      const nextCode = this.src.charCodeAt(this.pos);
      if (nextCode === 0x5d) {
        this.advanceChar(); // consume ']'
        break;
      }
      if (nextCode === 0x2c) {
        const commaPos = this.currentPosition();
        this.advanceChar(); // consume ','
        this.skipWhitespace();
        if (this.pos < this.len && this.src.charCodeAt(this.pos) === 0x5d) {
          this.syntaxError('Trailing comma is not allowed in JSON array', commaPos);
        }
        continue;
      }

      this.syntaxError('Expected "," or "]" in JSON array');
    }

    return { kind: 'array', items, position: startPos };
  }

  private parseString(countAsValueNode: boolean = true): JsonStringNode {
    const startPos = this.currentPosition();
    const rawStart = this.pos;
    if (countAsValueNode) {
      this.nodeCount++;
    }

    this.advanceChar(); // consume opening '"'
    let decoded = '';

    while (this.pos < this.len) {
      const code = this.src.charCodeAt(this.pos);

      if (code === 0x22) {
        this.advanceChar(); // consume closing '"'
        return {
          kind: 'string',
          value: decoded,
          raw: this.src.slice(rawStart, this.pos),
          position: startPos,
        };
      }

      if (code <= 0x1f) {
        this.syntaxError(
          `Unescaped control character (0x${code.toString(16).padStart(2, '0')}) inside JSON string`
        );
      }

      if (code === 0x5c) {
        // '\'
        const escPos = this.currentPosition();
        this.advanceChar();
        if (this.pos >= this.len) {
          this.syntaxError('Unterminated escape sequence in JSON string', escPos);
        }

        const escCode = this.src.charCodeAt(this.pos);
        switch (escCode) {
          case 0x22:
            decoded += '"';
            this.advanceChar();
            break;
          case 0x5c:
            decoded += '\\';
            this.advanceChar();
            break;
          case 0x2f:
            decoded += '/';
            this.advanceChar();
            break;
          case 0x62:
            decoded += '\b';
            this.advanceChar();
            break;
          case 0x66:
            decoded += '\f';
            this.advanceChar();
            break;
          case 0x6e:
            decoded += '\n';
            this.advanceChar();
            break;
          case 0x72:
            decoded += '\r';
            this.advanceChar();
            break;
          case 0x74:
            decoded += '\t';
            this.advanceChar();
            break;
          case 0x75: {
            // \uXXXX
            this.advanceChar(); // consume 'u'
            if (this.pos + 4 > this.len) {
              this.syntaxError('Incomplete Unicode escape sequence (expected 4 hex digits)', escPos);
            }
            for (let k = 0; k < 4; k++) {
              if (!isHexDigit(this.src.charCodeAt(this.pos + k))) {
                this.syntaxError(
                  'Invalid hexadecimal digit in Unicode escape sequence \\uXXXX',
                  escPos
                );
              }
            }
            const hex = this.src.slice(this.pos, this.pos + 4);
            decoded += String.fromCharCode(parseInt(hex, 16));
            this.pos += 4;
            this.col += 4;
            break;
          }
          default:
            this.syntaxError(
              `Invalid escape character "\\${this.src[this.pos] ?? ''}" in JSON string`,
              escPos
            );
        }
      } else {
        decoded += this.src[this.pos];
        this.pos++;
        this.col++;
      }
    }

    this.syntaxError('Unterminated JSON string literal', startPos);
  }

  private parseNumber(path: string): JsonNumberNode {
    const startPos = this.currentPosition();
    const rawStart = this.pos;
    this.nodeCount++;

    if (this.src.charCodeAt(this.pos) === 0x2d) {
      this.pos++;
      this.col++;
    }

    if (this.pos >= this.len || !isDigit(this.src.charCodeAt(this.pos))) {
      this.syntaxError('Invalid JSON number: expected digit after "-"', startPos);
    }

    const firstDigit = this.src.charCodeAt(this.pos);
    this.pos++;
    this.col++;

    if (firstDigit === 0x30) {
      // Leading zero cannot be followed immediately by another digit per RFC 8259
      if (this.pos < this.len && isDigit(this.src.charCodeAt(this.pos))) {
        this.syntaxError('Invalid JSON number: leading zeros are not permitted');
      }
    } else {
      while (this.pos < this.len && isDigit(this.src.charCodeAt(this.pos))) {
        this.pos++;
        this.col++;
      }
    }

    // Optional fractional part
    if (this.pos < this.len && this.src.charCodeAt(this.pos) === 0x2e) {
      this.pos++;
      this.col++;
      if (this.pos >= this.len || !isDigit(this.src.charCodeAt(this.pos))) {
        this.syntaxError('Invalid JSON number: expected at least one digit after decimal point');
      }
      while (this.pos < this.len && isDigit(this.src.charCodeAt(this.pos))) {
        this.pos++;
        this.col++;
      }
    }

    // Optional exponent part
    if (this.pos < this.len) {
      const expChar = this.src.charCodeAt(this.pos);
      if (expChar === 0x65 || expChar === 0x45) {
        this.pos++;
        this.col++;
        if (this.pos < this.len) {
          const sign = this.src.charCodeAt(this.pos);
          if (sign === 0x2b || sign === 0x2d) {
            this.pos++;
            this.col++;
          }
        }
        if (this.pos >= this.len || !isDigit(this.src.charCodeAt(this.pos))) {
          this.syntaxError('Invalid JSON number: expected exponent digits');
        }
        while (this.pos < this.len && isDigit(this.src.charCodeAt(this.pos))) {
          this.pos++;
          this.col++;
        }
      }
    }

    const raw = this.src.slice(rawStart, this.pos);
    const precision = inspectJsonNumberPrecision(raw);

    if (precision.isUnsafe) {
      const issue: LargeNumberIssue = {
        path,
        raw,
        line: startPos.line,
        column: startPos.column,
        offset: startPos.offset,
        reason: precision.reason,
      };
      this.largeNumbers.push(issue);

      if (this.options.largeNumberPolicy === 'reject') {
        throw new JsonParseException(
          'UNSAFE_NUMBER',
          `Numeric literal ${raw} at ${path} (line ${startPos.line}, column ${startPos.column}) exceeds IEEE-754 safe precision`,
          {
            position: startPos,
            path,
            raw,
          }
        );
      }

      return {
        kind: 'number',
        raw,
        isUnsafe: true,
        unsafeReason: precision.reason,
        position: startPos,
      };
    }

    return {
      kind: 'number',
      raw,
      isUnsafe: false,
      position: startPos,
    };
  }

  private parseLiteral(expected: 'true' | 'false', value: boolean): JsonBooleanNode {
    const startPos = this.currentPosition();
    this.nodeCount++;
    if (this.src.slice(this.pos, this.pos + expected.length) !== expected) {
      this.syntaxError(`Invalid literal; expected "${expected}"`, startPos);
    }
    this.pos += expected.length;
    this.col += expected.length;
    return { kind: 'boolean', value, position: startPos };
  }

  private parseNull(): JsonNullNode {
    const startPos = this.currentPosition();
    this.nodeCount++;
    if (this.src.slice(this.pos, this.pos + 4) !== 'null') {
      this.syntaxError('Invalid literal; expected "null"', startPos);
    }
    this.pos += 4;
    this.col += 4;
    return { kind: 'null', position: startPos };
  }
}

function resolveIndentUnit(indent: JsonIndentOption): string {
  if (indent === 'tab') return '\t';
  if (indent === 4) return '    ';
  return '  ';
}

export function serializeJsonAst(node: JsonAstNode, options: JsonFormatterOptions): string {
  const pretty = options.mode === 'pretty';
  const indentUnit = pretty ? resolveIndentUnit(options.indent) : '';

  function render(current: JsonAstNode, level: number): string {
    switch (current.kind) {
      case 'null':
        return 'null';
      case 'boolean':
        return current.value ? 'true' : 'false';
      case 'number':
        // Output exact raw numeric lexeme untouched (zero precision loss!)
        return current.raw;
      case 'string':
        return serializeJsonString(current.value);
      case 'array': {
        if (current.items.length === 0) {
          return '[]';
        }
        if (!pretty) {
          return `[${current.items.map((item) => render(item, level + 1)).join(',')}]`;
        }
        const childPad = indentUnit.repeat(level + 1);
        const closePad = indentUnit.repeat(level);
        const lines = current.items.map((item) => `${childPad}${render(item, level + 1)}`);
        return `[\n${lines.join(',\n')}\n${closePad}]`;
      }
      case 'object': {
        if (current.entries.length === 0) {
          return '{}';
        }
        const entries = options.sortKeys
          ? [...current.entries].sort((a, b) =>
              a.key.value < b.key.value ? -1 : a.key.value > b.key.value ? 1 : 0
            )
          : current.entries;

        if (!pretty) {
          return `{${entries
            .map((entry) => `${serializeJsonString(entry.key.value)}:${render(entry.value, level + 1)}`)
            .join(',')}}`;
        }

        const childPad = indentUnit.repeat(level + 1);
        const closePad = indentUnit.repeat(level);
        const lines = entries.map(
          (entry) =>
            `${childPad}${serializeJsonString(entry.key.value)}: ${render(entry.value, level + 1)}`
        );
        return `{\n${lines.join(',\n')}\n${closePad}}`;
      }
    }
  }

  return render(node, 0);
}

export function formatJson(
  input: string,
  partialOptions?: Partial<JsonFormatterOptions>
): ToolResult<JsonFormatterOutput> {
  if (typeof input !== 'string') {
    return fail('INVALID_INPUT', 'Input must be a JSON string.');
  }

  const sizeCheck = checkTextSizeLimit(input, JSON_FORMATTER_LIMITS.MAX_INPUT_BYTES);
  if (!sizeCheck.allowed) {
    return fail(
      'INPUT_TOO_LARGE',
      `Input size (${formatBytes(sizeCheck.bytes)}) exceeds the ${formatBytes(sizeCheck.maxBytes)} limit.`,
      { bytes: sizeCheck.bytes, maxBytes: sizeCheck.maxBytes } satisfies JsonErrorDetails
    );
  }

  const options: JsonFormatterOptions = {
    ...DEFAULT_JSON_FORMATTER_OPTIONS,
    ...partialOptions,
  };

  let normalizedSource = input;
  const warnings: string[] = [];

  if (normalizedSource.charCodeAt(0) === 0xfeff) {
    normalizedSource = normalizedSource.slice(1);
    warnings.push('UTF-8 BOM detected at start of input and stripped per RFC 8259.');
  }

  if (normalizedSource.trim().length === 0) {
    return fail('EMPTY_INPUT', 'JSON input cannot be empty.');
  }

  const parser = new Rfc8259Parser(normalizedSource, options);

  try {
    const ast = parser.parseDocument();
    const formatted = serializeJsonAst(ast, options);

    if (parser.duplicateKeys.length > 0) {
      const preview = parser.duplicateKeys
        .slice(0, 5)
        .map((d) => `${d.path} (line ${d.line}:${d.column})`)
        .join(', ');
      const suffix =
        parser.duplicateKeys.length > 5 ? ` (+${parser.duplicateKeys.length - 5} more)` : '';
      warnings.push(
        `Preserved ${parser.duplicateKeys.length} duplicate key(s) in order without data loss: ${preview}${suffix}.`
      );
    }

    if (parser.largeNumbers.length > 0) {
      const preview = parser.largeNumbers
        .slice(0, 5)
        .map((n) => `${n.path} = ${n.raw}`)
        .join(', ');
      const suffix =
        parser.largeNumbers.length > 5 ? ` (+${parser.largeNumbers.length - 5} more)` : '';
      warnings.push(
        `Preserved ${parser.largeNumbers.length} high-precision/64-bit numeric literal(s) verbatim (exceeding IEEE-754 Number precision): ${preview}${suffix}.`
      );
    }

    const outputBytes = getUtf8ByteLength(formatted);

    return ok(
      {
        formatted,
        stats: {
          inputBytes: sizeCheck.bytes,
          outputBytes,
          nodeCount: parser.nodeCount,
          maxDepth: parser.maxDepth,
          objectCount: parser.objectCount,
          arrayCount: parser.arrayCount,
          duplicateKeysCount: parser.duplicateKeys.length,
          largeNumbersCount: parser.largeNumbers.length,
        },
        duplicateKeys: parser.duplicateKeys,
        largeNumbers: parser.largeNumbers,
      },
      warnings
    );
  } catch (err) {
    if (err instanceof JsonParseException) {
      return fail(err.code, err.message, err.details);
    }
    return fail('UNEXPECTED_PARSE_ERROR', 'Unexpected error while parsing JSON.');
  }
}

export const executeJsonFormatter = formatJson;
