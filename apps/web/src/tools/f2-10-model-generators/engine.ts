import { fail, ok, type ToolResult } from '@/core/contracts';
import { parseJsonInput, type JsonValue } from '@/core/jsonInput';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { parseTabularText, type InferredColumnType } from '@/core/tabular/tabularImporter';
import { convertName } from '@/tools/f2-07-naming-sequences/engine';

export type ModelLanguage = 'java' | 'typescript' | 'csharp';
export type Scalar = 'string' | 'integer' | 'long' | 'decimal' | 'boolean' | 'date' | 'timestamp' | 'uuid';

export interface Shape {
  /** 'unknown' covers empty arrays and always-null fields; 'mixed' covers incompatible samples */
  kind: Scalar | 'unknown' | 'mixed' | 'array' | 'object';
  nullable: boolean;
  item?: Shape;
  props?: Map<string, { shape: Shape; optional: boolean }>;
}

export function inferShape(v: JsonValue): Shape {
  if (v === null) return { kind: 'unknown', nullable: true };
  if (typeof v === 'string') return { kind: 'string', nullable: false };
  if (typeof v === 'boolean') return { kind: 'boolean', nullable: false };
  if (typeof v === 'number') {
    const kind = !Number.isInteger(v) ? 'decimal' : Math.abs(v) > 2_147_483_647 ? 'long' : 'integer';
    return { kind, nullable: false };
  }
  if (Array.isArray(v)) {
    return { kind: 'array', nullable: false, item: v.map(inferShape).reduce<Shape>(mergeShapes, { kind: 'unknown', nullable: false }) };
  }
  return { kind: 'object', nullable: false, props: new Map(Object.entries(v).map(([k, x]) => [k, { shape: inferShape(x), optional: false }])) };
}

const NUMERIC = ['integer', 'long', 'decimal'];

export function mergeShapes(a: Shape, b: Shape): Shape {
  const nullable = a.nullable || b.nullable;
  if (a.kind === 'unknown') return { ...b, nullable };
  if (b.kind === 'unknown') return { ...a, nullable };
  if (NUMERIC.includes(a.kind) && NUMERIC.includes(b.kind)) {
    return { kind: NUMERIC[Math.max(NUMERIC.indexOf(a.kind), NUMERIC.indexOf(b.kind))] as Scalar, nullable };
  }
  if (a.kind !== b.kind) return { kind: 'mixed', nullable };
  if (a.kind === 'array') return { kind: 'array', nullable, item: mergeShapes(a.item!, b.item!) };
  if (a.kind === 'object') {
    const props = new Map(a.props);
    for (const [k, p] of b.props!) {
      const prev = props.get(k);
      props.set(k, prev ? { shape: mergeShapes(prev.shape, p.shape), optional: prev.optional || p.optional } : { ...p, optional: true });
    }
    for (const [k, p] of a.props!) if (!b.props!.has(k)) props.set(k, { ...p, optional: true });
    return { kind: 'object', nullable, props };
  }
  return { kind: a.kind, nullable };
}

const words = (s: string) => new Set(s.split(' '));
const RESERVED: Record<ModelLanguage, Set<string>> = {
  java: words('abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null record var yield hashCode toString getClass notify notifyAll wait clone finalize'),
  typescript: words('string number boolean any unknown never object undefined null void symbol bigint Array Record Date'),
  csharp: words('abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null object operator out override params private protected public readonly ref return sbyte sealed short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using virtual void volatile while'),
};
/** Names already taken by the imports of each generated file */
const TAKEN_TYPES = 'List Object String Integer Long Boolean BigDecimal LocalDate OffsetDateTime UUID JsonProperty Double Override Record Guid DateOnly DateTimeOffset JsonPropertyName'.split(' ');

export function safeIdentifier(raw: string, style: 'camel' | 'pascal', lang: ModelLanguage): string {
  let id = convertName(raw, style, true).replace(/[^A-Za-z0-9_]/g, '');
  if (!id) id = style === 'pascal' ? 'Field' : 'field';
  if (/^\d/.test(id)) id = `_${id}`;
  return RESERVED[lang].has(id) ? `${id}_` : id;
}

const SCALARS: Record<ModelLanguage, Record<Scalar, string>> = {
  java: { string: 'String', integer: 'Integer', long: 'Long', decimal: 'BigDecimal', boolean: 'Boolean', date: 'LocalDate', timestamp: 'OffsetDateTime', uuid: 'UUID' },
  typescript: { string: 'string', integer: 'number', long: 'number', decimal: 'number', boolean: 'boolean', date: 'string', timestamp: 'string', uuid: 'string' },
  csharp: { string: 'string', integer: 'int', long: 'long', decimal: 'decimal', boolean: 'bool', date: 'DateOnly', timestamp: 'DateTimeOffset', uuid: 'Guid' },
};

const quote = (s: string) => JSON.stringify(s).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

interface Prop {
  key: string;
  name: string;
  type: string;
  optional: boolean;
  nullable: boolean;
}

export interface ModelOptions {
  language: ModelLanguage;
  rootName: string;
  packageName: string;
}

export function generateModels(root: Shape, o: ModelOptions, tr: Tr = ES): ToolResult<string> {
  const lang = o.language;
  if (o.packageName && !/^[A-Za-z_]\w*(\.[A-Za-z_]\w*)*$/.test(o.packageName)) {
    return fail('PACKAGE', tr('El paquete o espacio de nombres no es válido.', 'The package or namespace is not valid.'));
  }
  const usedTypes = new Set(TAKEN_TYPES.map((n) => n.toLowerCase()));
  const types: Array<{ name: string; props: Prop[] }> = [];
  const warnings = new Set<string>();
  const unique = (base: string, used: Set<string>): string => {
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base}${n}`;
    used.add(name.toLowerCase());
    return name;
  };
  const singular = (s: string) => (/[^s]s$/i.test(s) ? s.slice(0, -1) : `${s}Item`);
  const any = lang === 'java' ? 'Object' : lang === 'csharp' ? 'object' : 'unknown';

  const typeOf = (s: Shape, hint: string): string => {
    if (s.kind === 'unknown' || s.kind === 'mixed') {
      warnings.add(tr(`'${hint}' no tiene un tipo único en el ejemplo; se usó ${any}.`, `'${hint}' has no single type in the sample; ${any} was used.`));
      return any;
    }
    if (s.kind === 'array') {
      const inner = typeOf(s.item!, singular(hint));
      if (lang === 'typescript') return s.item!.nullable && inner !== 'unknown' ? `(${inner} | null)[]` : `${inner}[]`;
      return `List<${inner}${lang === 'csharp' && s.item!.nullable ? '?' : ''}>`;
    }
    if (s.kind !== 'object') return SCALARS[lang][s.kind];
    const name = unique(safeIdentifier(hint, 'pascal', lang), usedTypes);
    const entry = { name, props: [] as Prop[] };
    types.push(entry);
    const used = new Set<string>();
    // C# forbids a member named like its enclosing type
    if (lang === 'csharp') used.add(name.toLowerCase());
    for (const [key, p] of s.props!) {
      const id = lang === 'typescript' ? key : unique(safeIdentifier(key, lang === 'java' ? 'camel' : 'pascal', lang), used);
      entry.props.push({ key, name: id, type: typeOf(p.shape, key), optional: p.optional, nullable: p.shape.nullable });
    }
    return name;
  };

  const rootType = typeOf(root, o.rootName.trim() || 'Root');
  if (types.length === 0) return fail('SHAPE', tr('El JSON debe contener al menos un objeto.', 'The JSON must contain at least one object.'));
  if (rootType !== types[0]!.name) warnings.add(tr(`La raíz es ${rootType}.`, `The root is ${rootType}.`));

  let code: string;
  if (lang === 'typescript') {
    code = types
      .map((t) => `export interface ${t.name} {\n${t.props.map((p) => `  ${/^[A-Za-z_$][\w$]*$/.test(p.key) ? p.key : quote(p.key)}${p.optional ? '?' : ''}: ${p.type}${p.nullable && p.type !== 'unknown' ? ' | null' : ''};`).join('\n')}\n}`)
      .join('\n\n');
  } else if (lang === 'java') {
    const all = types.flatMap((t) => t.props);
    const uses = (n: string) => all.some((p) => new RegExp(`\\b${n}\\b`).test(p.type));
    const imports = [
      ...(all.some((p) => p.key !== p.name) ? ['com.fasterxml.jackson.annotation.JsonProperty'] : []),
      ...(uses('BigDecimal') ? ['java.math.BigDecimal'] : []),
      ...(uses('LocalDate') ? ['java.time.LocalDate'] : []),
      ...(uses('OffsetDateTime') ? ['java.time.OffsetDateTime'] : []),
      ...(uses('List') ? ['java.util.List'] : []),
      ...(uses('UUID') ? ['java.util.UUID'] : []),
    ];
    const record = (t: (typeof types)[number], pad: string, body = '') =>
      `${pad}public record ${t.name}(${t.props.length ? '\n' : ''}${t.props.map((p) => `${pad}    ${p.key !== p.name ? `@JsonProperty(${quote(p.key)}) ` : ''}${p.type} ${p.name}`).join(',\n')}${t.props.length ? `\n${pad}` : ''}) {${body ? `\n${body}\n${pad}` : ''}}`;
    code = [
      ...(o.packageName ? [`package ${o.packageName};\n`] : []),
      ...(imports.length ? [`${imports.map((i) => `import ${i};`).join('\n')}\n`] : []),
      record(types[0]!, '', types.slice(1).map((t) => record(t, '    ')).join('\n\n')),
    ].join('\n');
    warnings.add(tr('Usa records (Java 16 o posterior). Las propiedades opcionales pueden llegar como null.', 'Uses records (Java 16 or later). Optional properties may arrive as null.'));
  } else {
    const body = types
      .map((t) => `public class ${t.name}\n{\n${t.props
        .map((p) => {
          const nullable = p.optional || p.nullable;
          const init = nullable ? '' : p.type === 'string' ? ' = string.Empty;' : /^(List<|object$)|^[A-Z]/.test(p.type) && !['DateOnly', 'DateTimeOffset', 'Guid'].includes(p.type) ? ' = new();' : '';
          return `    [JsonPropertyName(${quote(p.key)})]\n    public ${p.type}${nullable ? '?' : ''} ${p.name} { get; set; }${init}`;
        })
        .join('\n\n')}\n}`)
      .join('\n\n');
    code = `#nullable enable\nusing System;\nusing System.Collections.Generic;\nusing System.Text.Json.Serialization;\n\n${o.packageName ? `namespace ${o.packageName};\n\n` : ''}${body}`;
  }
  return ok(code, [...warnings]);
}

export function jsonToModels(text: string, o: ModelOptions, tr: Tr = ES): ToolResult<string> {
  const parsed = parseJsonInput(text, false);
  if (!parsed.ok) return parsed;
  const res = generateModels(inferShape(parsed.data), o, tr);
  return res.ok ? ok(res.data, [...parsed.warnings, ...res.warnings]) : res;
}

export function tableToModels(text: string, o: ModelOptions, tr: Tr = ES): ToolResult<string> {
  const parsed = parseTabularText(text, { hasHeader: true });
  if (!parsed.ok) return parsed;
  const kinds: Record<InferredColumnType, Scalar> = { text: 'string', integer: 'integer', decimal: 'decimal', boolean: 'boolean', date: 'date', timestamp: 'timestamp', uuid: 'uuid' };
  const props = new Map<string, { shape: Shape; optional: boolean }>();
  for (const c of parsed.data.columns) {
    const values = parsed.data.rows.map((r) => (r[c.index] ?? '').trim());
    const nullable = values.some((v) => v === '' || /^null$/i.test(v));
    let kind = kinds[c.inferredType];
    if (kind === 'integer' && values.some((v) => Math.abs(Number(v)) > 2_147_483_647)) kind = 'long';
    props.set(c.name, { shape: { kind, nullable }, optional: false });
  }
  const res = generateModels({ kind: 'object', nullable: false, props }, o, tr);
  return res.ok ? ok(res.data, [...parsed.warnings, ...res.warnings]) : res;
}
