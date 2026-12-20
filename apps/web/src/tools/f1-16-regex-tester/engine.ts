import { fail, ok, type ToolResult } from '@/core/contracts';
import { checkTextSizeLimit, formatBytes, LIMITS } from '@/core/limits';

export interface RegexTesterInput {
  pattern: string;
  flags: string;
  text: string;
  enableReplacement: boolean;
  replacementTemplate: string;
}

export interface RegexCaptureGroup {
  index: number;
  name: string | null;
  value: string | null;
}

export interface RegexMatchEntry {
  matchNumber: number;
  index: number;
  endIndex: number;
  length: number;
  fullMatch: string;
  groups: RegexCaptureGroup[];
  namedGroups: Record<string, string>;
}

export interface RegexTesterOutput {
  dialect: 'ECMAScript (RegExp)';
  normalizedFlags: string;
  matchCount: number;
  truncatedMatches: boolean;
  matches: RegexMatchEntry[];
  replacedText: string | null;
}

const ALLOWED_FLAGS = ['g', 'i', 'm', 's', 'u', 'y', 'd'] as const;
const MAX_MATCHES_CAP = 5_000;

export function normalizeAndValidateFlags(rawFlags: string): ToolResult<string> {
  const seen = new Set<string>();
  for (const ch of rawFlags.trim()) {
    if (!(ALLOWED_FLAGS as readonly string[]).includes(ch)) {
      return fail(
        'INVALID_REGEX_FLAG',
        `Bandera '${ch}' no válida en dialecto ECMAScript. Permitidas: g, i, m, s, u, y, d.`
      );
    }
    if (seen.has(ch)) {
      return fail('DUPLICATE_REGEX_FLAG', `La bandera '${ch}' está duplicada.`);
    }
    seen.add(ch);
  }
  return ok(Array.from(seen).join(''));
}

export function evaluateRegexSync(input: RegexTesterInput): ToolResult<RegexTesterOutput> {
  if (input.pattern.length === 0) {
    return fail('EMPTY_PATTERN', 'Introduce una expresión regular para evaluar.');
  }
  if (input.pattern.length > 10_000) {
    return fail('PATTERN_TOO_LONG', 'El patrón excede la longitud máxima permitida (10,000 caracteres).');
  }

  const sizeCheck = checkTextSizeLimit(input.text, LIMITS.MAX_TEXT_BYTES);
  if (!sizeCheck.allowed) {
    return fail(
      'TEXT_TOO_LARGE',
      `El texto de prueba excede el límite de ${formatBytes(sizeCheck.maxBytes)}.`
    );
  }

  const flagsRes = normalizeAndValidateFlags(input.flags);
  if (!flagsRes.ok) return flagsRes;
  const normalizedFlags = flagsRes.data;

  let compiled: RegExp;
  try {
    compiled = new RegExp(input.pattern, normalizedFlags);
  } catch (err) {
    return fail(
      'INVALID_REGEX_SYNTAX',
      `Sintaxis ECMAScript RegExp inválida: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const warnings: string[] = [];
  const matches: RegexMatchEntry[] = [];
  let truncatedMatches = false;

  if (compiled.global || compiled.sticky) {
    compiled.lastIndex = 0;
    let execRes: RegExpExecArray | null;
    while ((execRes = compiled.exec(input.text)) !== null) {
      if (matches.length >= MAX_MATCHES_CAP) {
        truncatedMatches = true;
        warnings.push(
          `Se alcanzó el límite de visualización de ${MAX_MATCHES_CAP} coincidencias; refina el patrón o reduce la entrada.`
        );
        break;
      }

      const fullMatch = execRes[0] ?? '';
      const namedGroups: Record<string, string> = {};
      if (execRes.groups) {
        for (const [k, v] of Object.entries(execRes.groups)) {
          if (typeof v === 'string') namedGroups[k] = v;
        }
      }

      const groups: RegexCaptureGroup[] = [];
      for (let g = 1; g < execRes.length; g++) {
        groups.push({
          index: g,
          name: null,
          value: execRes[g] ?? null,
        });
      }

      matches.push({
        matchNumber: matches.length + 1,
        index: execRes.index,
        endIndex: execRes.index + fullMatch.length,
        length: fullMatch.length,
        fullMatch,
        groups,
        namedGroups,
      });

      // Prevent infinite loop on zero-length matches (e.g. /^/gm or /a*/g)
      if (fullMatch.length === 0) {
        if (compiled.lastIndex >= input.text.length) {
          break;
        }
        const cp = input.text.codePointAt(compiled.lastIndex) ?? 0;
        compiled.lastIndex += cp > 0xffff ? 2 : 1;
      }
    }
  } else {
    const execRes = compiled.exec(input.text);
    if (execRes) {
      const fullMatch = execRes[0] ?? '';
      const namedGroups: Record<string, string> = {};
      if (execRes.groups) {
        for (const [k, v] of Object.entries(execRes.groups)) {
          if (typeof v === 'string') namedGroups[k] = v;
        }
      }
      const groups: RegexCaptureGroup[] = [];
      for (let g = 1; g < execRes.length; g++) {
        groups.push({
          index: g,
          name: null,
          value: execRes[g] ?? null,
        });
      }
      matches.push({
        matchNumber: 1,
        index: execRes.index,
        endIndex: execRes.index + fullMatch.length,
        length: fullMatch.length,
        fullMatch,
        groups,
        namedGroups,
      });
    }
  }

  let replacedText: string | null = null;
  if (input.enableReplacement) {
    // Pure string replacement template ($1, $<name>, $$) - NEVER passes a function callback!
    const replaceRe = new RegExp(input.pattern, normalizedFlags);
    replacedText = input.text.replace(replaceRe, String(input.replacementTemplate));
  }

  return ok(
    {
      dialect: 'ECMAScript (RegExp)',
      normalizedFlags,
      matchCount: matches.length,
      truncatedMatches,
      matches,
      replacedText,
    },
    warnings
  );
}
