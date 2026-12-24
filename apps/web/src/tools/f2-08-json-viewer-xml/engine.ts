import { fail, ok, type ToolResult } from '@/core/contracts';
import { isJsonObject, parseJsonInput, type JsonValue } from '@/core/jsonInput';
import { ES, type Tr, type TreeNode } from '@/core/schema/schemaTool';
import { parseStrictXml, serializeXmlAst, XmlParseError, type XmlElementNode, type XmlNode } from '@/core/xml/strictXml';

export const MAX_TREE_NODES = 20_000;

export function buildJsonTree(text: string, tr: Tr = ES): ToolResult<TreeNode> {
  const parsed = parseJsonInput(text, false);
  if (!parsed.ok) return parsed;
  let count = 0;
  const walk = (label: string, v: JsonValue): TreeNode => {
    if (++count > MAX_TREE_NODES) throw new RangeError('nodes');
    if (Array.isArray(v)) return { label, type: 'array', children: v.map((x, i) => walk(`[${i}]`, x)) };
    if (isJsonObject(v)) return { label, type: 'object', children: Object.entries(v).map(([k, x]) => walk(k, x)) };
    return { label, type: v === null ? 'null' : typeof v, value: JSON.stringify(v) };
  };
  try {
    return ok(walk('$', parsed.data), parsed.warnings);
  } catch (err) {
    if (err instanceof RangeError) return fail('LIMIT', tr(`El árbol admite hasta ${MAX_TREE_NODES} elementos.`, `The tree supports up to ${MAX_TREE_NODES} nodes.`));
    throw err;
  }
}

const XML_NAME = /^[A-Za-z_][A-Za-z0-9_.-]*$/;
/** XML 1.0 forbids most control characters even when escaped */
// eslint-disable-next-line no-control-regex
const XML_FORBIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/;

export function jsonToXml(text: string, rootName: string, tr: Tr = ES): ToolResult<string> {
  if (!XML_NAME.test(rootName)) return fail('ROOT', tr('El nombre del elemento raíz no es válido.', 'The root element name is not valid.'));
  const parsed = parseJsonInput(text, false);
  if (!parsed.ok) return parsed;
  const notes = new Set<string>();
  class Invalid extends Error {}
  const scalar = (v: JsonValue): string => {
    if (v !== null && typeof v !== 'string') notes.add(tr('Números y booleanos se escriben como texto; el tipo no se conserva.', 'Numbers and booleans are written as text; their type is lost.'));
    const s = v === null ? '' : String(v);
    if (XML_FORBIDDEN.test(s)) throw new Invalid(tr('Hay caracteres de control que XML no admite.', 'There are control characters XML does not allow.'));
    return s;
  };
  const element = (name: string, v: JsonValue): XmlElementNode => {
    if (!XML_NAME.test(name)) throw new Invalid(tr(`La clave '${name}' no es un nombre XML válido.`, `Key '${name}' is not a valid XML name.`));
    const el: XmlElementNode = { kind: 'element', name, attributes: [], children: [] };
    if (Array.isArray(v)) {
      notes.add(tr('Los arreglos dentro de arreglos se representan con elementos <item>.', 'Arrays inside arrays are represented with <item> elements.'));
      el.children = v.map((x) => element('item', x));
    } else if (isJsonObject(v)) {
      for (const [k, x] of Object.entries(v)) {
        if (k.startsWith('@')) {
          const attr = k.slice(1);
          if (!XML_NAME.test(attr) || (typeof x === 'object' && x !== null)) throw new Invalid(tr(`Atributo no válido: '${k}'.`, `Invalid attribute: '${k}'.`));
          el.attributes.push({ name: attr, value: scalar(x) });
        } else if (k === '#text') {
          if (typeof x === 'object' && x !== null) throw new Invalid(tr("'#text' debe ser un valor simple.", "'#text' must be a simple value."));
          el.children.push({ kind: 'text', value: scalar(x) });
        } else if (Array.isArray(x)) {
          if (x.length === 0) notes.add(tr(`El arreglo vacío '${k}' no se representa en XML.`, `Empty array '${k}' has no XML representation.`));
          if (x.length === 1) notes.add(tr(`El arreglo '${k}' de un elemento volverá como valor simple.`, `One-item array '${k}' will read back as a single value.`));
          el.children.push(...x.map((y) => element(k, y)));
        } else el.children.push(element(k, x));
      }
    } else {
      if (v === null) notes.add(tr('null se escribe como elemento vacío.', 'null is written as an empty element.'));
      const s = scalar(v);
      if (s) el.children.push({ kind: 'text', value: s });
    }
    return el;
  };
  try {
    const xml = serializeXmlAst(
      { declaration: { kind: 'pi', target: 'xml', content: 'version="1.0" encoding="UTF-8"' }, leadingNodes: [], root: element(rootName, parsed.data), trailingNodes: [] },
      { mode: 'pretty', indentUnit: '  ' }
    );
    return ok(xml, [...parsed.warnings, ...notes]);
  } catch (err) {
    if (err instanceof Invalid) return fail('REPRESENT', err.message);
    throw err;
  }
}

export function xmlToJson(text: string, tr: Tr = ES): ToolResult<string> {
  if (!text.trim()) return fail('EMPTY', tr('Introduce un XML.', 'Enter XML.'));
  if (text.length > 2 * 1024 * 1024) return fail('SIZE', tr('El texto supera 2 MiB.', 'Text exceeds 2 MiB.'));
  const notes = new Set<string>();
  const convert = (el: XmlElementNode): JsonValue => {
    const entries = new Map<string, JsonValue>();
    for (const a of el.attributes) entries.set(`@${a.name}`, a.value);
    const isText = (n: XmlNode) => n.kind === 'text' || n.kind === 'cdata';
    const textValue = el.children.map((n) => (isText(n) ? (n as { value: string }).value : '')).join('');
    const kids = el.children.filter((n): n is XmlElementNode => n.kind === 'element');
    if (el.children.some((n) => n.kind === 'comment' || n.kind === 'pi')) notes.add(tr('Se omiten comentarios e instrucciones de proceso.', 'Comments and processing instructions are dropped.'));
    if (kids.length === 0 && el.attributes.length === 0) return textValue;
    if (kids.length > 0 && textValue.trim()) notes.add(tr('Hay texto mezclado con elementos; se une en #text y pierde su posición.', 'Text mixed with elements is merged into #text and loses its position.'));
    const repeated = new Set<string>();
    for (const k of kids) {
      const v = convert(k);
      const prev = entries.get(k.name);
      if (prev === undefined) entries.set(k.name, v);
      else if (repeated.has(k.name)) (prev as JsonValue[]).push(v);
      else {
        repeated.add(k.name);
        entries.set(k.name, [prev, v]);
      }
    }
    if (kids.length > 0 ? textValue.trim() : textValue) entries.set('#text', kids.length > 0 ? textValue.trim() : textValue);
    return Object.fromEntries(entries);
  };
  try {
    const { root } = parseStrictXml(text);
    const json = JSON.stringify(Object.fromEntries([[root.name, convert(root)]]), null, 2);
    return ok(json, [
      tr('Atributos con prefijo @, elementos repetidos como arreglo y todos los valores como texto.', 'Attributes use the @ prefix, repeated elements become arrays and every value is text.'),
      ...notes,
    ]);
  } catch (err) {
    if (err instanceof XmlParseError) return fail(err.code, err.message);
    throw err;
  }
}
