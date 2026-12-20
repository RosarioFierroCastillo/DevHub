import { describe, expect, it } from 'vitest';
import { DEFAULT_TIMEZONE_OPTIONS, type DstAmbiguousDetails, type DstGapDetails } from './schema';
import { convertTimezone, isValidIanaTimeZone } from './engine';

describe('F1-15 UTC & IANA Timezone Converter Engine', () => {
  it('defaults explicitly to UTC and never silently assumes the browser timezone', () => {
    expect(DEFAULT_TIMEZONE_OPTIONS.sourceZone).toBe('UTC');

    const res = convertTimezone('2026-07-15 16:30:00', {
      targetZones: ['America/New_York', 'Asia/Tokyo'],
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.source.timeZone).toBe('UTC');
    expect(res.data.utcIso).toBe('2026-07-15T16:30:00Z');
    expect(res.data.targets[0]?.iso8601).toBe('2026-07-15T12:30:00-04:00');
    expect(res.data.targets[0]?.isDst).toBe(true);
    expect(res.data.targets[1]?.iso8601).toBe('2026-07-16T01:30:00+09:00');
    expect(res.data.targets[1]?.isDst).toBe(false);
  });

  it('detects and reports non-existent DST spring-forward gap times (0 valid UTC instants)', () => {
    // 2026-03-08 in America/New_York jumps from 01:59:59 EST (-05:00) to 03:00:00 EDT (-04:00)
    const res = convertTimezone('2026-03-08 02:30:00', {
      sourceZone: 'America/New_York',
      targetZones: ['UTC'],
    });

    expect(res.ok).toBe(false);
    if (res.ok) return;

    expect(res.code).toBe('DST_NONEXISTENT_TIME');
    const gap = res.details as DstGapDetails;
    expect(gap.sourceZone).toBe('America/New_York');
    expect(gap.beforeOffsetFormatted).toBe('UTC-05:00');
    expect(gap.afterOffsetFormatted).toBe('UTC-04:00');
  });

  it('detects European DST spring-forward non-existent time (Europe/Madrid)', () => {
    // Last Sunday of March 2026: 2026-03-29 02:15:00 does not exist in Europe/Madrid (+01:00 -> +02:00)
    const res = convertTimezone('2026-03-29 02:15:00', {
      sourceZone: 'Europe/Madrid',
      targetZones: ['UTC'],
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('DST_NONEXISTENT_TIME');
    }
  });

  it('detects ambiguous DST fall-back overlap times and prompts user choice when disambiguation is "ask"', () => {
    // 2026-11-01 01:30:00 in America/New_York occurs at 05:30:00Z (EDT -04:00) and 06:30:00Z (EST -05:00)
    const askRes = convertTimezone('2026-11-01 01:30:00', {
      sourceZone: 'America/New_York',
      targetZones: ['UTC'],
      disambiguation: 'ask',
    });

    expect(askRes.ok).toBe(false);
    if (askRes.ok) return;

    expect(askRes.code).toBe('DST_AMBIGUOUS_TIME');
    const details = askRes.details as DstAmbiguousDetails;
    expect(details.candidates).toHaveLength(2);
    expect(details.candidates[0].offsetFormatted).toBe('UTC-04:00');
    expect(details.candidates[0].utcIso).toBe('2026-11-01T05:30:00Z');
    expect(details.candidates[1].offsetFormatted).toBe('UTC-05:00');
    expect(details.candidates[1].utcIso).toBe('2026-11-01T06:30:00Z');
  });

  it('resolves ambiguous DST fall-back times deterministically when "earlier" or "later" is chosen', () => {
    const earlierRes = convertTimezone('2026-11-01 01:30:00', {
      sourceZone: 'America/New_York',
      targetZones: ['UTC'],
      disambiguation: 'earlier',
    });
    expect(earlierRes.ok).toBe(true);
    if (earlierRes.ok) {
      expect(earlierRes.data.utcIso).toBe('2026-11-01T05:30:00Z');
      expect(earlierRes.data.source.iso8601).toBe('2026-11-01T01:30:00-04:00');
      expect(earlierRes.data.appliedDisambiguation).toBe('earlier');
      expect(earlierRes.warnings).toContain('DST_RESOLVED_EARLIER:UTC-04:00');
    }

    const laterRes = convertTimezone('2026-11-01 01:30:00', {
      sourceZone: 'America/New_York',
      targetZones: ['UTC'],
      disambiguation: 'later',
    });
    expect(laterRes.ok).toBe(true);
    if (laterRes.ok) {
      expect(laterRes.data.utcIso).toBe('2026-11-01T06:30:00Z');
      expect(laterRes.data.source.iso8601).toBe('2026-11-01T01:30:00-05:00');
      expect(laterRes.data.appliedDisambiguation).toBe('later');
      expect(laterRes.warnings).toContain('DST_RESOLVED_LATER:UTC-05:00');
    }
  });

  it('handles half-hour and 45-minute IANA offsets and SQL literals accurately', () => {
    const res = convertTimezone('2026-05-10T00:00:00', {
      sourceZone: 'UTC',
      targetZones: ['Asia/Kolkata', 'Asia/Kathmandu'],
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const kolkata = res.data.targets[0]!;
    const kathmandu = res.data.targets[1]!;

    expect(kolkata.offsetFormatted).toBe('UTC+05:30');
    expect(kolkata.iso8601).toBe('2026-05-10T05:30:00+05:30');
    expect(kolkata.sqlPostgres).toBe("TIMESTAMP WITH TIME ZONE '2026-05-10 05:30:00+05:30'");
    expect(kolkata.sqlServer).toBe("CAST('2026-05-10T05:30:00+05:30' AS DATETIMEOFFSET)");

    expect(kathmandu.offsetFormatted).toBe('UTC+05:45');
    expect(kathmandu.iso8601).toBe('2026-05-10T05:45:00+05:45');
  });

  it('supports Unix seconds and Unix milliseconds input modes', () => {
    const resSec = convertTimezone('1784133000', {
      inputMode: 'unix-seconds',
      sourceZone: 'UTC',
      targetZones: ['UTC'],
    });
    expect(resSec.ok).toBe(true);
    if (resSec.ok) {
      expect(resSec.data.utcIso).toBe('2026-07-15T16:30:00Z');
      expect(resSec.data.epochMs).toBe(1_784_133_000_000);
    }

    const resMs = convertTimezone('1784133000250', {
      inputMode: 'unix-ms',
      sourceZone: 'UTC',
      targetZones: ['UTC'],
    });
    expect(resMs.ok).toBe(true);
    if (resMs.ok) {
      expect(resMs.data.utcIso).toBe('2026-07-15T16:30:00.250Z');
    }
  });

  it('validates calendar dates, empty input, and invalid IANA timezone names', () => {
    expect(isValidIanaTimeZone('America/Mexico_City')).toBe(true);
    expect(isValidIanaTimeZone('Invalid/NoSuchZone')).toBe(false);

    const badFeb = convertTimezone('2026-02-29 12:00:00', {
      sourceZone: 'UTC',
      targetZones: ['UTC'],
    });
    expect(badFeb.ok).toBe(false);
    if (!badFeb.ok) expect(badFeb.code).toBe('INVALID_DATETIME');

    const badZone = convertTimezone('2026-07-15 12:00:00', {
      sourceZone: 'Mars/Olympus_Mons',
      targetZones: ['UTC'],
    });
    expect(badZone.ok).toBe(false);
    if (!badZone.ok) expect(badZone.code).toBe('INVALID_SOURCE_ZONE');

    const emptyRes = convertTimezone('   ');
    expect(emptyRes.ok).toBe(false);
    if (!emptyRes.ok) expect(emptyRes.code).toBe('EMPTY_INPUT');
  });
});
