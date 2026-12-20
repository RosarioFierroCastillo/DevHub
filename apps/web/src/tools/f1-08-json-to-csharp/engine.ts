import { fail, ok, type ToolResult } from '@/core/contracts';
import { checkTextSizeLimit, formatBytes } from '@/core/limits';
import {
  DEFAULT_JSON_TO_CSHARP_OPTIONS,
  JSON_TO_CSHARP_LIMITS,
  type CSharpSerializer,
  type GeneratedCSharpProperty,
  type GeneratedCSharpType,
  type JsonToCSharpOptions,
  type JsonToCSharpOutput,
} from './schema';

const CSHARP_RESERVED_KEYWORDS = new Set<string>([
  'abstract',
  'as',
  'base',
  'bool',
  'break',
  'byte',
  'case',
  'catch',
  'char',
  'checked',
  'class',
  'const',
  'continue',
  'decimal',
  'default',
  'delegate',
  'do',
  'double',
  'else',
  'enum',
  'event',
  'explicit',
  'extern',
  'false',
  'finally',
  'fixed',
  'float',
  'for',
  'foreach',
  'goto',
  'if',
  'implicit',
  'in',
  'int',
  'interface',
  'internal',
  'is',
  'lock',
  'long',
  'namespace',
  'new',
  'null',
  'object',
  'operator',
  'out',
  'override',
  'params',
  'private',
  'protected',
  'public',
  'readonly',
  'ref',
  'return',
  'sbyte',
  'sealed',
  'short',
  'sizeof',
  'stackalloc',
  'static',
  'string',
  'struct',
  'switch',
  'this',
  'throw',
  'true',
  'try',
  'typeof',
  'uint',
  'ulong',
  'unchecked',
  'unsafe',
  'ushort',
  'using',
  'virtual',
  'void',
  'volatile',
  'while',
  // Object virtual/system members commonly collided in POCOs
  'Equals',
  'GetHashCode',
  'GetType',
  'ToString',
  'MemberwiseClone',
  'ReferenceEquals',
]);

type SchemaNode =
  | { kind: 'null' }
  | { kind: 'bool'; nullable: boolean }
  | { kind: 'number'; hasFloat: boolean; fitsInt32: boolean; nullable: boolean }
  | { kind: 'string'; allDateTimeOffset: boolean; allGuid: boolean; nullable: boolean }
  | { kind: 'array'; element: SchemaNode | null; isMixed: boolean; nullable: boolean }
  | {
      kind: 'object';
      fields: Map<string, { schema: SchemaNode; presentCount: number }>;
      instanceCount: number;
      nullable: boolean;
    }
  | { kind: 'mixed'; observedKinds: string[]; nullable: boolean };

const ISO_DATE_OFFSET_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?(?:Z|[+-]\d{2}:\d{2})$/;
const GUID_RE =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

function stripDiacritics(raw: string): string {
  return raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Converts an arbitrary string into a valid PascalCase C# identifier without `@` verbatim escapes.
 * Leading digits are prefixed with `Prop` (for properties) or `Model` (for classes).
 */
export function toPascalCaseIdentifier(
  raw: string,
  fallbackPrefix: 'Prop' | 'Model' = 'Prop'
): string {
  const normalized = stripDiacritics(raw);
  // Split into alphanumeric tokens, also splitting camelCase boundaries (e.g. userId -> user, Id)
  const rawParts = normalized
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter((t) => t.length > 0);

  if (rawParts.length === 0) {
    return fallbackPrefix === 'Model' ? 'GeneratedModel' : 'EmptyKeyProperty';
  }

  let identifier = rawParts
    .map((part) => {
      const first = part[0] ?? '';
      const rest = part.slice(1);
      // Preserve short all-caps acronyms (ID -> Id, URL -> Url) in clean .NET PascalCase
      if (/^[A-Z0-9]+$/.test(part) && part.length > 1) {
        return first.toUpperCase() + rest.toLowerCase();
      }
      return first.toUpperCase() + rest;
    })
    .join('');

  if (/^[0-9]/.test(identifier)) {
    identifier = `${fallbackPrefix}${identifier}`;
  }

  if (
    CSHARP_RESERVED_KEYWORDS.has(identifier) ||
    CSHARP_RESERVED_KEYWORDS.has(identifier.toLowerCase())
  ) {
    identifier = fallbackPrefix === 'Model' ? `${identifier}Model` : `${identifier}Value`;
  }

  return identifier;
}

export function sanitizeNamespaceName(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return '';
  const segments = trimmed
    .split('.')
    .map((seg) => seg.trim())
    .filter((seg) => seg.length > 0)
    .map((seg) => toPascalCaseIdentifier(seg, 'Model'));
  return segments.join('.');
}

function escapeCSharpStringLiteral(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; i++) {
    const ch = value[i] ?? '';
    const code = value.charCodeAt(i);
    if (ch === '\\') out += '\\\\';
    else if (ch === '"') out += '\\"';
    else if (ch === '\n') out += '\\n';
    else if (ch === '\r') out += '\\r';
    else if (ch === '\t') out += '\\t';
    else if (code < 0x20) {
      out += `\\u${code.toString(16).padStart(4, '0')}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function singularizeName(plural: string): string {
  if (plural.length <= 3) return plural;
  if (plural.endsWith('ies') && plural.length > 4) {
    return `${plural.slice(0, -3)}y`;
  }
  if (
    (plural.endsWith('ses') || plural.endsWith('xes') || plural.endsWith('zes')) &&
    plural.length > 4
  ) {
    return plural.slice(0, -2);
  }
  if (plural.endsWith('s') && !plural.endsWith('ss') && !plural.endsWith('us')) {
    return plural.slice(0, -1);
  }
  return `${plural}Item`;
}

function inferFromValue(val: unknown, depth: number): SchemaNode {
  if (depth > JSON_TO_CSHARP_LIMITS.MAX_DEPTH) {
    throw new Error('MAX_JSON_DEPTH_EXCEEDED');
  }

  if (val === null) {
    return { kind: 'null' };
  }

  if (typeof val === 'boolean') {
    return { kind: 'bool', nullable: false };
  }

  if (typeof val === 'number') {
    const isInt = Number.isInteger(val);
    const fitsInt32 = isInt && val >= -2147483648 && val <= 2147483647;
    return {
      kind: 'number',
      hasFloat: !isInt,
      fitsInt32,
      nullable: false,
    };
  }

  if (typeof val === 'string') {
    const isDate = val.length >= 20 && ISO_DATE_OFFSET_RE.test(val);
    const isGuid = val.length === 36 && GUID_RE.test(val);
    return {
      kind: 'string',
      allDateTimeOffset: isDate,
      allGuid: isGuid,
      nullable: false,
    };
  }

  if (Array.isArray(val)) {
    if (val.length === 0) {
      return { kind: 'array', element: null, isMixed: false, nullable: false };
    }
    let mergedElem: SchemaNode | null = null;
    for (const item of val) {
      const itemSchema = inferFromValue(item, depth + 1);
      mergedElem = mergedElem === null ? itemSchema : mergeSchemas(mergedElem, itemSchema);
    }
    return {
      kind: 'array',
      element: mergedElem,
      isMixed: mergedElem?.kind === 'mixed',
      nullable: false,
    };
  }

  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    const fields = new Map<string, { schema: SchemaNode; presentCount: number }>();
    for (const key of Object.keys(obj)) {
      fields.set(key, {
        schema: inferFromValue(obj[key], depth + 1),
        presentCount: 1,
      });
    }
    return {
      kind: 'object',
      fields,
      instanceCount: 1,
      nullable: false,
    };
  }

  return { kind: 'mixed', observedKinds: [typeof val], nullable: true };
}

function withNullable(node: SchemaNode, nullable: boolean): SchemaNode {
  if (!nullable) return node;
  if (node.kind === 'null') return node;
  return { ...node, nullable: true };
}

function mergeSchemas(a: SchemaNode, b: SchemaNode): SchemaNode {
  if (a.kind === 'null' && b.kind === 'null') {
    return { kind: 'null' };
  }
  if (a.kind === 'null') {
    return withNullable(b, true);
  }
  if (b.kind === 'null') {
    return withNullable(a, true);
  }

  const nullable = a.nullable || b.nullable;

  if (a.kind === 'bool' && b.kind === 'bool') {
    return { kind: 'bool', nullable };
  }

  if (a.kind === 'number' && b.kind === 'number') {
    return {
      kind: 'number',
      hasFloat: a.hasFloat || b.hasFloat,
      fitsInt32: a.fitsInt32 && b.fitsInt32,
      nullable,
    };
  }

  if (a.kind === 'string' && b.kind === 'string') {
    return {
      kind: 'string',
      allDateTimeOffset: a.allDateTimeOffset && b.allDateTimeOffset,
      allGuid: a.allGuid && b.allGuid,
      nullable,
    };
  }

  if (a.kind === 'array' && b.kind === 'array') {
    let elem: SchemaNode | null = null;
    if (a.element && b.element) {
      elem = mergeSchemas(a.element, b.element);
    } else {
      elem = a.element ?? b.element;
    }
    return {
      kind: 'array',
      element: elem,
      isMixed: a.isMixed || b.isMixed || elem?.kind === 'mixed',
      nullable,
    };
  }

  if (a.kind === 'object' && b.kind === 'object') {
    const mergedFields = new Map<string, { schema: SchemaNode; presentCount: number }>();
    const allKeys = new Set<string>([...a.fields.keys(), ...b.fields.keys()]);
    for (const key of allKeys) {
      const fa = a.fields.get(key);
      const fb = b.fields.get(key);
      if (fa && fb) {
        mergedFields.set(key, {
          schema: mergeSchemas(fa.schema, fb.schema),
          presentCount: fa.presentCount + fb.presentCount,
        });
      } else if (fa) {
        mergedFields.set(key, {
          schema: fa.schema,
          presentCount: fa.presentCount,
        });
      } else if (fb) {
        mergedFields.set(key, {
          schema: fb.schema,
          presentCount: fb.presentCount,
        });
      }
    }
    return {
      kind: 'object',
      fields: mergedFields,
      instanceCount: a.instanceCount + b.instanceCount,
      nullable,
    };
  }

  const kinds = new Set<string>();
  if (a.kind === 'mixed') a.observedKinds.forEach((k) => kinds.add(k));
  else kinds.add(a.kind);
  if (b.kind === 'mixed') b.observedKinds.forEach((k) => kinds.add(k));
  else kinds.add(b.kind);

  return {
    kind: 'mixed',
    observedKinds: [...kinds].sort(),
    nullable: true,
  };
}

function computeLineAndColumn(src: string, offset: number): { line: number; column: number } {
  let line = 1;
  let column = 1;
  const limit = Math.min(Math.max(0, offset), src.length);
  for (let i = 0; i < limit; i++) {
    if (src[i] === '\n') {
      line++;
      column = 1;
    } else {
      column++;
    }
  }
  return { line, column };
}

function extractJsonSyntaxPosition(src: string, errMessage: string): string {
  const posMatch = /position\s+(\d+)/i.exec(errMessage);
  if (posMatch && posMatch[1]) {
    const offset = Number.parseInt(posMatch[1], 10);
    if (!Number.isNaN(offset)) {
      const { line, column } = computeLineAndColumn(src, offset);
      return `${errMessage} (línea ${line}, columna ${column})`;
    }
  }
  return errMessage;
}

function buildMappingAttribute(serializer: CSharpSerializer, jsonKey: string): string | null {
  if (serializer === 'none') return null;
  const escaped = escapeCSharpStringLiteral(jsonKey);
  if (serializer === 'System.Text.Json') {
    return `[JsonPropertyName("${escaped}")]`;
  }
  return `[JsonProperty("${escaped}")]`;
}

export function convertJsonToCSharp(
  input: string,
  partialOptions?: Partial<JsonToCSharpOptions>
): ToolResult<JsonToCSharpOutput> {
  const options: JsonToCSharpOptions = {
    ...DEFAULT_JSON_TO_CSHARP_OPTIONS,
    ...partialOptions,
  };

  const sizeCheck = checkTextSizeLimit(input, JSON_TO_CSHARP_LIMITS.MAX_BYTES);
  if (!sizeCheck.allowed) {
    return fail(
      'INPUT_TOO_LARGE',
      `El JSON excede el límite máximo de ${formatBytes(sizeCheck.maxBytes)} (${formatBytes(sizeCheck.bytes)}).`,
      { bytes: sizeCheck.bytes, maxBytes: sizeCheck.maxBytes }
    );
  }

  const trimmed = input.trim();
  if (trimmed.length === 0) {
    return fail('EMPTY_INPUT', 'Proporciona un objeto JSON o un arreglo de objetos JSON.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    return fail(
      'INVALID_JSON',
      `JSON inválido: ${extractJsonSyntaxPosition(trimmed, rawMsg)}`
    );
  }

  if (parsed === null || typeof parsed !== 'object') {
    return fail(
      'UNSUPPORTED_ROOT_TYPE',
      'La raíz del JSON debe ser un objeto ({...}) o un arreglo de objetos ([{...}]).'
    );
  }

  let rootSchema: SchemaNode;
  try {
    rootSchema = inferFromValue(parsed, 0);
  } catch (err) {
    if (err instanceof Error && err.message === 'MAX_JSON_DEPTH_EXCEEDED') {
      return fail(
        'MAX_DEPTH_EXCEEDED',
        `El JSON excede la profundidad máxima soportada (${JSON_TO_CSHARP_LIMITS.MAX_DEPTH} niveles).`
      );
    }
    return fail('SCHEMA_INFERENCE_ERROR', 'No se pudo inferir el esquema del JSON.');
  }

  let rootObjectSchema: Extract<SchemaNode, { kind: 'object' }> | null = null;
  let isRootCollection = false;
  const warnings: string[] = [];

  if (rootSchema.kind === 'object') {
    rootObjectSchema = rootSchema;
  } else if (rootSchema.kind === 'array') {
    isRootCollection = true;
    if (rootSchema.element === null) {
      return fail(
        'EMPTY_ROOT_ARRAY',
        'El arreglo raíz está vacío ([]). Incluye al menos un objeto de muestra para inferir las propiedades C#.'
      );
    }
    if (rootSchema.element.kind !== 'object') {
      return fail(
        'UNSUPPORTED_ROOT_ARRAY_ITEMS',
        'Cuando la raíz es un arreglo JSON, sus elementos deben ser objetos homogéneos o compatibles ([{...}]).'
      );
    }
    rootObjectSchema = rootSchema.element;
    if (rootSchema.element.nullable) {
      warnings.push(
        'El arreglo raíz contiene elementos null mezclados con objetos; se infirió el modelo a partir de los objetos no nulos.'
      );
    }
  } else {
    return fail(
      'UNSUPPORTED_ROOT_TYPE',
      'La raíz del JSON debe ser un objeto ({...}) o un arreglo de objetos ([{...}]).'
    );
  }

  const usedClassNames = new Set<string>();
  const generatedTypes: GeneratedCSharpType[] = [];

  function allocateClassName(desiredRaw: string): string {
    const base = toPascalCaseIdentifier(desiredRaw, 'Model');
    if (!usedClassNames.has(base)) {
      usedClassNames.add(base);
      return base;
    }
    let counter = 2;
    while (usedClassNames.has(`${base}${counter}`)) {
      counter++;
    }
    const candidate = `${base}${counter}`;
    usedClassNames.add(candidate);
    return candidate;
  }

  const nrt = options.useNullableReferenceTypes;
  const objectFallbackType = nrt ? 'object?' : 'object';

  function resolveCSharpType(
    node: SchemaNode,
    suggestedNestedName: string,
    jsonPath: string,
    forceNullable: boolean
  ): { csharpType: string; isNullable: boolean; isValueType: boolean } {
    if (node.kind === 'null') {
      warnings.push(
        `Propiedad "${jsonPath}" solo contiene null; se tipó como ${objectFallbackType} por inferencia ambigua.`
      );
      return {
        csharpType: objectFallbackType,
        isNullable: true,
        isValueType: false,
      };
    }

    const effectiveNullable = forceNullable || node.nullable;

    if (node.kind === 'mixed') {
      warnings.push(
        `Ruta "${jsonPath}" contiene tipos heterogéneos (${node.observedKinds.join(', ')}); se tipó como ${objectFallbackType}.`
      );
      return {
        csharpType: objectFallbackType,
        isNullable: true,
        isValueType: false,
      };
    }

    if (node.kind === 'bool') {
      return {
        csharpType: effectiveNullable ? 'bool?' : 'bool',
        isNullable: effectiveNullable,
        isValueType: true,
      };
    }

    if (node.kind === 'number') {
      let baseNum: string;
      if (node.hasFloat) {
        baseNum = options.numberDecimalAsDecimal ? 'decimal' : 'double';
      } else {
        baseNum = node.fitsInt32 ? 'int' : 'long';
      }
      return {
        csharpType: effectiveNullable ? `${baseNum}?` : baseNum,
        isNullable: effectiveNullable,
        isValueType: true,
      };
    }

    if (node.kind === 'string') {
      if (node.allDateTimeOffset) {
        return {
          csharpType: effectiveNullable ? 'DateTimeOffset?' : 'DateTimeOffset',
          isNullable: effectiveNullable,
          isValueType: true,
        };
      }
      if (node.allGuid) {
        return {
          csharpType: effectiveNullable ? 'Guid?' : 'Guid',
          isNullable: effectiveNullable,
          isValueType: true,
        };
      }
      const strType = effectiveNullable && nrt ? 'string?' : 'string';
      return {
        csharpType: strType,
        isNullable: effectiveNullable,
        isValueType: false,
      };
    }

    if (node.kind === 'array') {
      let elemType: string;
      if (node.element === null) {
        elemType = objectFallbackType;
        warnings.push(
          `Arreglo vacío en "${jsonPath}" ([]); se tipó como List<${elemType}> por falta de elementos de muestra.`
        );
      } else if (node.element.kind === 'mixed') {
        elemType = objectFallbackType;
        warnings.push(
          `Arreglo heterogéneo en "${jsonPath}" (${node.element.observedKinds.join(', ')}); se tipó como List<${elemType}>.`
        );
      } else {
        const itemClassName = singularizeName(suggestedNestedName);
        const inner = resolveCSharpType(node.element, itemClassName, `${jsonPath}[]`, false);
        elemType = inner.csharpType;
      }
      const listBase = `List<${elemType}>`;
      return {
        csharpType: effectiveNullable && nrt ? `${listBase}?` : listBase,
        isNullable: effectiveNullable,
        isValueType: false,
      };
    }

    // node.kind === 'object'
    const nestedClassName = buildObjectModel(node, suggestedNestedName, jsonPath);
    return {
      csharpType: effectiveNullable && nrt ? `${nestedClassName}?` : nestedClassName,
      isNullable: effectiveNullable,
      isValueType: false,
    };
  }

  function buildObjectModel(
    objNode: Extract<SchemaNode, { kind: 'object' }>,
    desiredClassName: string,
    jsonPath: string
  ): string {
    const className = allocateClassName(desiredClassName);
    const usedPropNames = new Set<string>();
    const properties: GeneratedCSharpProperty[] = [];

    if (objNode.fields.size === 0) {
      warnings.push(
        `El objeto en "${jsonPath}" no tiene propiedades ({}); la clase ${className} se generó vacía.`
      );
    }

    for (const [jsonKey, fieldInfo] of objNode.fields.entries()) {
      const missingInSomeElements = fieldInfo.presentCount < objNode.instanceCount;
      if (missingInSomeElements) {
        warnings.push(
          `Propiedad "${jsonPath}.${jsonKey}" está ausente en ${objNode.instanceCount - fieldInfo.presentCount} de ${objNode.instanceCount} elementos; se marcó como anulable.`
        );
      }

      let basePropName = toPascalCaseIdentifier(jsonKey, 'Prop');

      // CS0542 protection: member names cannot be the same as their enclosing type!
      if (basePropName === className) {
        basePropName = `${basePropName}Value`;
      }

      let finalPropName = basePropName;
      if (usedPropNames.has(finalPropName)) {
        let idx = 2;
        while (usedPropNames.has(`${basePropName}${idx}`) || `${basePropName}${idx}` === className) {
          idx++;
        }
        finalPropName = `${basePropName}${idx}`;
        warnings.push(
          `Colisión de identificador C# en ${className}: la clave "${jsonKey}" se renombró a "${finalPropName}" conservando su mapeo JSON original.`
        );
      }
      usedPropNames.add(finalPropName);

      const nestedHint = `${finalPropName}`;
      const fieldPath = jsonPath === '$' ? `$.${jsonKey || '(vacía)'}` : `${jsonPath}.${jsonKey || '(vacía)'}`;
      const resolved = resolveCSharpType(
        fieldInfo.schema,
        nestedHint,
        fieldPath,
        missingInSomeElements
      );

      if (options.serializer === 'none' && finalPropName !== jsonKey) {
        warnings.push(
          `Sin atributos de serialización ("none"), la propiedad "${finalPropName}" difiere de la clave JSON "${jsonKey}".`
        );
      }

      properties.push({
        csharpName: finalPropName,
        jsonKey,
        csharpType: resolved.csharpType,
        requiresMappingAttribute: options.serializer !== 'none',
        isNullable: resolved.isNullable,
      });
    }

    generatedTypes.push({
      className,
      jsonPath,
      properties,
    });

    return className;
  }

  const requestedRoot = options.rootClassName.trim() || DEFAULT_JSON_TO_CSHARP_OPTIONS.rootClassName;
  const rootClassName = buildObjectModel(rootObjectSchema, requestedRoot, '$');

  // Reorder so root class comes first, followed by nested types in discovery order
  const rootIdx = generatedTypes.findIndex((t) => t.className === rootClassName);
  if (rootIdx > 0) {
    const [rootType] = generatedTypes.splice(rootIdx, 1);
    if (rootType) {
      generatedTypes.unshift(rootType);
    }
  }

  // Emit C# 12 / .NET 8 source code
  const lines: string[] = [];
  if (nrt) {
    lines.push('#nullable enable');
    lines.push('');
  }

  const usings = new Set<string>();
  const needsCollections =
    isRootCollection ||
    generatedTypes.some((t) => t.properties.some((p) => p.csharpType.startsWith('List<')));
  const needsSystem = generatedTypes.some((t) =>
    t.properties.some(
      (p) => p.csharpType.startsWith('DateTimeOffset') || p.csharpType.startsWith('Guid')
    )
  );

  if (needsSystem) {
    usings.add('using System;');
  }
  if (needsCollections) {
    usings.add('using System.Collections.Generic;');
  }
  if (options.serializer === 'System.Text.Json') {
    usings.add('using System.Text.Json.Serialization;');
  } else if (options.serializer === 'Newtonsoft.Json') {
    usings.add('using Newtonsoft.Json;');
  }

  if (usings.size > 0) {
    for (const u of [...usings].sort()) {
      lines.push(u);
    }
    lines.push('');
  }

  const cleanNamespace = sanitizeNamespaceName(options.namespaceName);
  if (cleanNamespace.length > 0) {
    lines.push(`namespace ${cleanNamespace};`);
    lines.push('');
  }

  if (isRootCollection) {
    lines.push(`// Colección raíz JSON: deserializar como List<${rootClassName}>`);
  }

  const sealedKeyword = options.sealClasses ? 'sealed ' : '';
  const typeKeyword = options.useRecords ? 'record' : 'class';

  generatedTypes.forEach((genType, typeIndex) => {
    lines.push(`public ${sealedKeyword}${typeKeyword} ${genType.className}`);
    lines.push('{');

    if (genType.properties.length === 0) {
      lines.push('}');
    } else {
      genType.properties.forEach((prop, propIndex) => {
        const attr = buildMappingAttribute(options.serializer, prop.jsonKey);
        if (attr) {
          lines.push(`    ${attr}`);
        }

        // Determine if non-nullable reference property needs default initializer under #nullable enable
        const isNonNullableRef =
          nrt &&
          !prop.isNullable &&
          !prop.csharpType.endsWith('?') &&
          !['bool', 'int', 'long', 'double', 'decimal', 'DateTimeOffset', 'Guid'].includes(
            prop.csharpType
          );

        let initializer = '';
        if (isNonNullableRef) {
          if (prop.csharpType === 'string') {
            initializer = ' = string.Empty;';
          } else if (prop.csharpType.startsWith('List<')) {
            initializer = ' = new();';
          } else {
            initializer = ' = null!;';
          }
        }

        const accessor = options.useRecords ? '{ get; init; }' : '{ get; set; }';
        lines.push(`    public ${prop.csharpType} ${prop.csharpName} ${accessor}${initializer}`);

        if (propIndex < genType.properties.length - 1) {
          lines.push('');
        }
      });
      lines.push('}');
    }

    if (typeIndex < generatedTypes.length - 1) {
      lines.push('');
    }
  });

  const totalProperties = generatedTypes.reduce((acc, t) => acc + t.properties.length, 0);

  return ok(
    {
      code: lines.join('\n'),
      rootTypeName: isRootCollection ? `List<${rootClassName}>` : rootClassName,
      isRootCollection,
      generatedTypes,
      classCount: generatedTypes.length,
      propertyCount: totalProperties,
    },
    warnings
  );
}
