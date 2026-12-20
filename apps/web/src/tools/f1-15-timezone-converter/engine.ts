import { fail, ok, type ToolResult } from '@/core/contracts';
import {
  DEFAULT_TIMEZONE_OPTIONS,
  type AmbiguousInstantCandidate,
  type DstAmbiguousDetails,
  type DstGapDetails,
  type TimezoneConversionOutput,
  type TimezoneConvertOptions,
  type ZoneConversionRow,
} from './schema';

interface WallClockTuple {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  millisecond: number;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();
const shortTzFormatterCache = new Map<string, Intl.DateTimeFormat>();

function getPartsFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = formatterCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    formatterCache.set(timeZone, fmt);
  }
  return fmt;
}

function getShortTzFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = shortTzFormatterCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'short',
    });
    shortTzFormatterCache.set(timeZone, fmt);
  }
  return fmt;
}

export function isValidIanaTimeZone(tz: string): boolean {
  const trimmed = tz.trim();
  if (trimmed.length === 0) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function pad3(n: number): string {
  return String(n).padStart(3, '0');
}

function pad4(n: number): string {
  return String(n).padStart(4, '0');
}

/**
 * Formats an offset in milliseconds into ISO suffix (`±HH:MM` or `±HH:MM:SS`)
 * and display badge (`UTC±HH:MM`).
 */
export function formatOffsetFromMs(offsetMs: number): {
  offsetMinutes: number;
  isoOffsetSuffix: string;
  offsetFormatted: string;
} {
  const totalSeconds = Math.round(offsetMs / 1000);
  const sign = totalSeconds >= 0 ? '+' : '-';
  const absSeconds = Math.abs(totalSeconds);
  const hours = Math.floor(absSeconds / 3600);
  const minutes = Math.floor((absSeconds % 3600) / 60);
  const seconds = absSeconds % 60;

  const suffix =
    seconds === 0
      ? `${sign}${pad2(hours)}:${pad2(minutes)}`
      : `${sign}${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;

  return {
    offsetMinutes: Math.round(offsetMs / 60_000),
    isoOffsetSuffix: suffix,
    offsetFormatted: `UTC${suffix}`,
  };
}

/**
 * Extracts exact local wall-clock fields and exact offset (in ms) for `epochMs` in `timeZone`.
 */
export function inspectInstantInZone(
  epochMs: number,
  timeZone: string
): {
  wall: WallClockTuple;
  offsetMs: number;
  zoneAbbreviation: string;
} {
  const parts = getPartsFormatter(timeZone).formatToParts(new Date(epochMs));
  let year = 1970;
  let month = 1;
  let day = 1;
  let hour = 0;
  let minute = 0;
  let second = 0;

  for (const part of parts) {
    switch (part.type) {
      case 'year':
        year = Number(part.value);
        break;
      case 'month':
        month = Number(part.value);
        break;
      case 'day':
        day = Number(part.value);
        break;
      case 'hour':
        hour = Number(part.value) % 24;
        break;
      case 'minute':
        minute = Number(part.value);
        break;
      case 'second':
        second = Number(part.value);
        break;
    }
  }

  const millisecond = ((epochMs % 1000) + 1000) % 1000;
  const wallAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second, millisecond);
  const offsetMs = wallAsUtcMs - epochMs;

  const tzParts = getShortTzFormatter(timeZone).formatToParts(new Date(epochMs));
  const tzName = tzParts.find((p) => p.type === 'timeZoneName')?.value ?? timeZone;

  return {
    wall: { year, month, day, hour, minute, second, millisecond },
    offsetMs,
    zoneAbbreviation: tzName,
  };
}

function getDstStatusForYear(
  year: number,
  currentOffsetMs: number,
  timeZone: string
): { observesDst: boolean; isDst: boolean } {
  const sampleMonths = [0, 3, 6, 9];
  let minOffset = currentOffsetMs;
  let maxOffset = currentOffsetMs;

  for (const m of sampleMonths) {
    const sampleEpoch = Date.UTC(year, m, 15, 12, 0, 0, 0);
    const { offsetMs } = inspectInstantInZone(sampleEpoch, timeZone);
    if (offsetMs < minOffset) minOffset = offsetMs;
    if (offsetMs > maxOffset) maxOffset = offsetMs;
  }

  const observesDst = minOffset !== maxOffset;
  return {
    observesDst,
    isDst: observesDst && currentOffsetMs > minOffset,
  };
}

function formatWallClock(wall: WallClockTuple, separator: ' ' | 'T'): string {
  const base =
    `${pad4(wall.year)}-${pad2(wall.month)}-${pad2(wall.day)}` +
    `${separator}${pad2(wall.hour)}:${pad2(wall.minute)}:${pad2(wall.second)}`;
  if (wall.millisecond > 0) {
    return `${base}.${pad3(wall.millisecond)}`;
  }
  return base;
}

export function formatUtcIso(epochMs: number): string {
  const d = new Date(epochMs);
  const ms = d.getUTCMilliseconds();
  const base =
    `${pad4(d.getUTCFullYear())}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}` +
    `T${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}`;
  return ms > 0 ? `${base}.${pad3(ms)}Z` : `${base}Z`;
}

function buildZoneRow(epochMs: number, timeZone: string): ZoneConversionRow {
  const { wall, offsetMs, zoneAbbreviation } = inspectInstantInZone(epochMs, timeZone);
  const { offsetMinutes, isoOffsetSuffix, offsetFormatted } = formatOffsetFromMs(offsetMs);
  const { observesDst, isDst } = getDstStatusForYear(wall.year, offsetMs, timeZone);

  const localDateTime = formatWallClock(wall, ' ');
  const localIsoNoOffset = formatWallClock(wall, 'T');
  const iso8601 = `${localIsoNoOffset}${isoOffsetSuffix}`;

  return {
    timeZone,
    localDateTime,
    iso8601,
    offsetMinutes,
    offsetFormatted,
    isoOffsetSuffix,
    zoneAbbreviation,
    isDst,
    observesDst,
    sqlPostgres: `TIMESTAMP WITH TIME ZONE '${localDateTime}${isoOffsetSuffix}'`,
    sqlServer: `CAST('${iso8601}' AS DATETIMEOFFSET)`,
  };
}

const WALL_CLOCK_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:?\d{2})?$/i;

const DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseWallClockInput(raw: string):
  | { kind: 'wall'; wall: WallClockTuple }
  | { kind: 'explicit-instant'; epochMs: number }
  | { kind: 'invalid'; reason: string } {
  const trimmed = raw.trim();

  const dateOnlyMatch = DATE_ONLY_REGEX.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return { kind: 'invalid', reason: 'Invalid calendar date.' };
    }
    return {
      kind: 'wall',
      wall: { year, month, day, hour: 0, minute: 0, second: 0, millisecond: 0 },
    };
  }

  const m = WALL_CLOCK_REGEX.exec(trimmed);
  if (!m) {
    return {
      kind: 'invalid',
      reason: 'Expected format YYYY-MM-DD HH:mm:ss or ISO 8601 YYYY-MM-DDTHH:mm:ss.',
    };
  }

  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = m[6] !== undefined ? Number(m[6]) : 0;
  const millisecond = m[7] !== undefined ? Number(m[7].padEnd(3, '0')) : 0;
  const offsetToken = m[8];

  if (year < 100 || year > 9999) {
    return { kind: 'invalid', reason: 'Year must be between 0100 and 9999.' };
  }
  if (!isValidCalendarDate(year, month, day)) {
    return { kind: 'invalid', reason: 'Non-existent calendar date.' };
  }
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
    return { kind: 'invalid', reason: 'Time fields out of valid 24-hour range.' };
  }

  if (offsetToken !== undefined && offsetToken.length > 0) {
    const upperToken = offsetToken.toUpperCase();
    let explicitOffsetMinutes = 0;
    if (upperToken !== 'Z') {
      const sign = upperToken.startsWith('-') ? -1 : 1;
      const digits = upperToken.slice(1).replace(':', '');
      const offH = Number(digits.slice(0, 2));
      const offM = Number(digits.slice(2, 4));
      if (offH > 14 || offM > 59) {
        return { kind: 'invalid', reason: 'UTC offset out of valid range.' };
      }
      explicitOffsetMinutes = sign * (offH * 60 + offM);
    }
    const utcMs =
      Date.UTC(year, month - 1, day, hour, minute, second, millisecond) -
      explicitOffsetMinutes * 60_000;
    return { kind: 'explicit-instant', epochMs: utcMs };
  }

  return {
    kind: 'wall',
    wall: { year, month, day, hour, minute, second, millisecond },
  };
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const probe = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  probe.setUTCFullYear(year);
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() + 1 === month &&
    probe.getUTCDate() === day
  );
}

function wallsEqual(a: WallClockTuple, b: WallClockTuple): boolean {
  return (
    a.year === b.year &&
    a.month === b.month &&
    a.day === b.day &&
    a.hour === b.hour &&
    a.minute === b.minute &&
    a.second === b.second &&
    a.millisecond === b.millisecond
  );
}

/**
 * Deterministic wall-clock to UTC solver across [-16h, +16h] around naive UTC.
 * Discovers 0 matches (DST spring-forward gap), 1 match (unambiguous), or 2 matches (DST fall-back overlap).
 */
function solveWallClockInZone(
  targetWall: WallClockTuple,
  sourceZone: string
): {
  matches: number[];
  beforeOffsetMs: number;
  afterOffsetMs: number;
} {
  const naiveUtcMs = Date.UTC(
    targetWall.year,
    targetWall.month - 1,
    targetWall.day,
    targetWall.hour,
    targetWall.minute,
    targetWall.second,
    targetWall.millisecond
  );

  const observedOffsets: number[] = [];
  const seenOffsets = new Set<number>();

  for (let deltaHours = -16; deltaHours <= 16; deltaHours++) {
    const probeEpoch = naiveUtcMs + deltaHours * 3_600_000;
    const { offsetMs } = inspectInstantInZone(probeEpoch, sourceZone);
    if (!seenOffsets.has(offsetMs)) {
      seenOffsets.add(offsetMs);
      observedOffsets.push(offsetMs);
    }
  }

  const matchedEpochs = new Set<number>();
  for (const candOffsetMs of observedOffsets) {
    const candidateEpoch = naiveUtcMs - candOffsetMs;
    const actual = inspectInstantInZone(candidateEpoch, sourceZone);
    if (wallsEqual(actual.wall, targetWall)) {
      matchedEpochs.add(candidateEpoch);
    }
  }

  const sortedMatches = Array.from(matchedEpochs).sort((a, b) => a - b);
  const beforeProbe = inspectInstantInZone(naiveUtcMs - 6 * 3_600_000, sourceZone);
  const afterProbe = inspectInstantInZone(naiveUtcMs + 6 * 3_600_000, sourceZone);

  return {
    matches: sortedMatches,
    beforeOffsetMs: beforeProbe.offsetMs,
    afterOffsetMs: afterProbe.offsetMs,
  };
}

function buildAmbiguousCandidate(
  epochMs: number,
  choice: 'earlier' | 'later',
  sourceZone: string
): AmbiguousInstantCandidate {
  const { wall, offsetMs, zoneAbbreviation } = inspectInstantInZone(epochMs, sourceZone);
  const { offsetMinutes, isoOffsetSuffix, offsetFormatted } = formatOffsetFromMs(offsetMs);
  const { isDst } = getDstStatusForYear(wall.year, offsetMs, sourceZone);

  return {
    choice,
    epochMs,
    utcIso: formatUtcIso(epochMs),
    offsetMinutes,
    offsetFormatted,
    isoOffsetSuffix,
    zoneAbbreviation,
    isDst,
  };
}

function formatSummaryReport(
  utcIso: string,
  epochMs: number,
  unixSeconds: number,
  source: ZoneConversionRow,
  targets: ZoneConversionRow[]
): string {
  const lines: string[] = [
    `UTC ISO 8601 : ${utcIso}`,
    `Unix (s)     : ${unixSeconds}`,
    `Unix (ms)    : ${epochMs}`,
    `Source       : [${source.timeZone}] ${source.iso8601} (${source.offsetFormatted}${source.isDst ? ', DST' : ''})`,
    '---',
  ];

  for (const row of targets) {
    lines.push(
      `[${row.timeZone}]`,
      `  Local      : ${row.localDateTime} (${row.offsetFormatted}${row.isDst ? ', DST' : ''})`,
      `  ISO 8601   : ${row.iso8601}`,
      `  PostgreSQL : ${row.sqlPostgres}`,
      `  SQL Server : ${row.sqlServer}`
    );
  }

  return lines.join('\n');
}

export function convertTimezone(
  rawInput: string,
  partialOptions: Partial<TimezoneConvertOptions> = {}
): ToolResult<TimezoneConversionOutput> {
  const trimmedInput = rawInput.trim();
  if (trimmedInput.length === 0) {
    return fail('EMPTY_INPUT', 'Date/time input cannot be empty.');
  }

  const options: TimezoneConvertOptions = {
    ...DEFAULT_TIMEZONE_OPTIONS,
    ...partialOptions,
  };

  const sourceZone = options.sourceZone.trim();
  if (!isValidIanaTimeZone(sourceZone)) {
    return fail('INVALID_SOURCE_ZONE', `Invalid IANA source timezone: "${options.sourceZone}".`, {
      zone: options.sourceZone,
    });
  }

  const cleanedTargets = Array.from(
    new Set(options.targetZones.map((z) => z.trim()).filter((z) => z.length > 0))
  );
  if (cleanedTargets.length === 0) {
    return fail('NO_TARGET_ZONES', 'At least one IANA target timezone is required.');
  }

  for (const tz of cleanedTargets) {
    if (!isValidIanaTimeZone(tz)) {
      return fail('INVALID_TARGET_ZONE', `Invalid IANA target timezone: "${tz}".`, {
        zone: tz,
      });
    }
  }

  const warnings: string[] = [];
  let resolvedEpochMs: number;
  let appliedDisambiguation: 'none' | 'earlier' | 'later' = 'none';

  if (options.inputMode === 'unix-seconds' || options.inputMode === 'unix-ms') {
    if (!/^[+-]?\d+(\.\d+)?$/.test(trimmedInput)) {
      return fail('INVALID_EPOCH', 'Epoch timestamp must be a valid numeric value.');
    }
    const num = Number(trimmedInput);
    if (!Number.isFinite(num)) {
      return fail('INVALID_EPOCH', 'Epoch timestamp is out of finite range.');
    }
    resolvedEpochMs =
      options.inputMode === 'unix-seconds' ? Math.round(num * 1000) : Math.round(num);

    // Date valid bounds in ECMAScript: ±8.64e15 ms, keep reasonable ±270,000 years
    if (Math.abs(resolvedEpochMs) > 8_640_000_000_000_000) {
      return fail('INVALID_EPOCH', 'Epoch timestamp exceeds supported Date range.');
    }
  } else {
    const parsed = parseWallClockInput(trimmedInput);
    if (parsed.kind === 'invalid') {
      return fail('INVALID_DATETIME', parsed.reason);
    }

    if (parsed.kind === 'explicit-instant') {
      resolvedEpochMs = parsed.epochMs;
      warnings.push('INPUT_EXPLICIT_OFFSET_USED');
    } else {
      const solved = solveWallClockInZone(parsed.wall, sourceZone);
      const wallLabel = formatWallClock(parsed.wall, ' ');

      if (solved.matches.length === 0) {
        const beforeFmt = formatOffsetFromMs(solved.beforeOffsetMs).offsetFormatted;
        const afterFmt = formatOffsetFromMs(solved.afterOffsetMs).offsetFormatted;
        const gapDetails: DstGapDetails = {
          inputWallClock: wallLabel,
          sourceZone,
          beforeOffsetFormatted: beforeFmt,
          afterOffsetFormatted: afterFmt,
        };
        return fail(
          'DST_NONEXISTENT_TIME',
          `Local time "${wallLabel}" does not exist in "${sourceZone}" due to a Daylight Saving Time spring-forward transition (${beforeFmt} → ${afterFmt}).`,
          gapDetails
        );
      }

      if (solved.matches.length >= 2) {
        const earlierMs = solved.matches[0]!;
        const laterMs = solved.matches[solved.matches.length - 1]!;
        const candEarlier = buildAmbiguousCandidate(earlierMs, 'earlier', sourceZone);
        const candLater = buildAmbiguousCandidate(laterMs, 'later', sourceZone);

        if (options.disambiguation === 'ask') {
          const ambDetails: DstAmbiguousDetails = {
            inputWallClock: wallLabel,
            sourceZone,
            candidates: [candEarlier, candLater],
          };
          return fail(
            'DST_AMBIGUOUS_TIME',
            `Local time "${wallLabel}" is ambiguous in "${sourceZone}" because clocks fall back (${candEarlier.offsetFormatted} → ${candLater.offsetFormatted}). Choose the earlier or later occurrence.`,
            ambDetails
          );
        }

        if (options.disambiguation === 'earlier') {
          resolvedEpochMs = earlierMs;
          appliedDisambiguation = 'earlier';
          warnings.push(`DST_RESOLVED_EARLIER:${candEarlier.offsetFormatted}`);
        } else {
          resolvedEpochMs = laterMs;
          appliedDisambiguation = 'later';
          warnings.push(`DST_RESOLVED_LATER:${candLater.offsetFormatted}`);
        }
      } else {
        resolvedEpochMs = solved.matches[0]!;
      }
    }
  }

  const utcIso = formatUtcIso(resolvedEpochMs);
  const unixSeconds = Math.floor(resolvedEpochMs / 1000);
  const sourceRow = buildZoneRow(resolvedEpochMs, sourceZone);
  const targetRows = cleanedTargets.map((tz) => buildZoneRow(resolvedEpochMs, tz));

  return ok(
    {
      epochMs: resolvedEpochMs,
      unixSeconds,
      utcIso,
      source: sourceRow,
      targets: targetRows,
      formattedReport: formatSummaryReport(
        utcIso,
        resolvedEpochMs,
        unixSeconds,
        sourceRow,
        targetRows
      ),
      appliedDisambiguation,
    },
    warnings
  );
}
