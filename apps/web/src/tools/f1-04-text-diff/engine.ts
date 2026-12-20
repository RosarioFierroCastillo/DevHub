import {
  createTwoFilesPatch,
  diffChars,
  diffLines,
  diffWordsWithSpace,
  type Change,
} from 'diff';
import { fail, ok, type ToolResult } from '@/core/contracts';
import { checkTextSizeLimit, formatBytes, LIMITS } from '@/core/limits';
import { escapeHtml } from '@/core/security';

export type DiffGranularity = 'line' | 'word' | 'char';

export interface TextDiffOptions {
  granularity: DiffGranularity;
  normalizeLineEndings: boolean;
  ignoreLineEdgeWhitespace: boolean;
  ignoreCase: boolean;
}

export interface DiffSegment {
  kind: 'added' | 'removed' | 'unchanged';
  value: string;
  escapedHtmlValue: string;
  count: number;
}

export interface TextDiffOutput {
  identical: boolean;
  segments: DiffSegment[];
  unifiedPatch: string;
  stats: {
    addedSegments: number;
    removedSegments: number;
    unchangedSegments: number;
    addedUnits: number;
    removedUnits: number;
    totalChanges: number;
  };
}

export const DEFAULT_TEXT_DIFF_OPTIONS: TextDiffOptions = {
  granularity: 'line',
  normalizeLineEndings: true,
  ignoreLineEdgeWhitespace: false,
  ignoreCase: false,
};

function preprocessText(raw: string, opts: TextDiffOptions): string {
  let out = raw;
  if (opts.normalizeLineEndings) {
    out = out.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  }
  if (opts.ignoreLineEdgeWhitespace) {
    out = out
      .split('\n')
      .map((line) => line.trim())
      .join('\n');
  }
  return out;
}

export function compareTexts(
  textA: string,
  textB: string,
  partialOptions?: Partial<TextDiffOptions>
): ToolResult<TextDiffOutput> {
  const options: TextDiffOptions = { ...DEFAULT_TEXT_DIFF_OPTIONS, ...partialOptions };

  const sizeA = checkTextSizeLimit(textA, LIMITS.MAX_TEXT_BYTES);
  if (!sizeA.allowed) {
    return fail(
      'TEXT_A_TOO_LARGE',
      `El texto A excede el límite permitido de ${formatBytes(sizeA.maxBytes)}.`
    );
  }
  const sizeB = checkTextSizeLimit(textB, LIMITS.MAX_TEXT_BYTES);
  if (!sizeB.allowed) {
    return fail(
      'TEXT_B_TOO_LARGE',
      `El texto B excede el límite permitido de ${formatBytes(sizeB.maxBytes)}.`
    );
  }

  const warnings: string[] = [];
  if (options.granularity === 'char' && textA.length + textB.length > 100_000) {
    return fail(
      'CHAR_DIFF_TOO_LARGE',
      'La comparación por carácter está limitada a 100,000 caracteres combinados; utiliza modo palabra o línea.'
    );
  }

  const normA = preprocessText(textA, options);
  const normB = preprocessText(textB, options);

  const cmpA = options.ignoreCase ? normA.toLowerCase() : normA;
  const cmpB = options.ignoreCase ? normB.toLowerCase() : normB;

  let rawChanges: Change[];
  if (options.granularity === 'line') {
    rawChanges = diffLines(cmpA, cmpB);
  } else if (options.granularity === 'word') {
    rawChanges = diffWordsWithSpace(cmpA, cmpB);
  } else {
    rawChanges = diffChars(cmpA, cmpB);
  }

  let addedSegments = 0;
  let removedSegments = 0;
  let unchangedSegments = 0;
  let addedUnits = 0;
  let removedUnits = 0;

  const segments: DiffSegment[] = rawChanges.map((change) => {
    const kind: DiffSegment['kind'] = change.added
      ? 'added'
      : change.removed
        ? 'removed'
        : 'unchanged';
    const count = change.count ?? change.value.length;

    if (kind === 'added') {
      addedSegments++;
      addedUnits += count;
    } else if (kind === 'removed') {
      removedSegments++;
      removedUnits += count;
    } else {
      unchangedSegments++;
    }

    return {
      kind,
      value: change.value,
      escapedHtmlValue: escapeHtml(change.value),
      count,
    };
  });

  const totalChanges = addedSegments + removedSegments;
  const identical = totalChanges === 0;

  const unifiedPatch = identical
    ? ''
    : createTwoFilesPatch('texto-original.txt', 'texto-modificado.txt', normA, normB, '', '', {
        context: 3,
      });

  if (options.ignoreLineEdgeWhitespace && textA !== textB && identical) {
    warnings.push(
      'Los textos solo difieren en espacios iniciales/finales o saltos de línea ignorados por las opciones activas.'
    );
  }

  return ok(
    {
      identical,
      segments,
      unifiedPatch,
      stats: {
        addedSegments,
        removedSegments,
        unchangedSegments,
        addedUnits,
        removedUnits,
        totalChanges,
      },
    },
    warnings
  );
}
