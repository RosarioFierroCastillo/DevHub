export type TimeInputMode = 'wall-clock' | 'unix-seconds' | 'unix-ms';

export type DstDisambiguation = 'ask' | 'earlier' | 'later';

export interface TimezoneConvertOptions {
  inputMode: TimeInputMode;
  /** Explicit IANA source timezone. Defaults strictly to 'UTC' (never browser implicit). */
  sourceZone: string;
  /** One or more IANA target timezones to project the resolved instant into. */
  targetZones: string[];
  /** Policy when input wall-clock falls inside a DST fall-back overlap (2 valid instants). */
  disambiguation: DstDisambiguation;
}

export interface AmbiguousInstantCandidate {
  choice: 'earlier' | 'later';
  epochMs: number;
  utcIso: string;
  offsetMinutes: number;
  offsetFormatted: string;
  isoOffsetSuffix: string;
  zoneAbbreviation: string;
  isDst: boolean;
}

export interface DstGapDetails {
  inputWallClock: string;
  sourceZone: string;
  beforeOffsetFormatted: string;
  afterOffsetFormatted: string;
}

export interface DstAmbiguousDetails {
  inputWallClock: string;
  sourceZone: string;
  candidates: [AmbiguousInstantCandidate, AmbiguousInstantCandidate];
}

export interface ZoneConversionRow {
  timeZone: string;
  localDateTime: string;
  iso8601: string;
  offsetMinutes: number;
  offsetFormatted: string;
  isoOffsetSuffix: string;
  zoneAbbreviation: string;
  isDst: boolean;
  observesDst: boolean;
  sqlPostgres: string;
  sqlServer: string;
}

export interface TimezoneConversionOutput {
  epochMs: number;
  unixSeconds: number;
  utcIso: string;
  source: ZoneConversionRow;
  targets: ZoneConversionRow[];
  formattedReport: string;
  appliedDisambiguation: 'none' | 'earlier' | 'later';
}

export const COMMON_IANA_ZONES: readonly string[] = [
  'UTC',
  'America/Mexico_City',
  'America/Monterrey',
  'America/Tijuana',
  'America/Cancun',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Bogota',
  'America/Lima',
  'America/Santiago',
  'America/Argentina/Buenos_Aires',
  'America/Sao_Paulo',
  'Europe/Madrid',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Tokyo',
  'Asia/Shanghai',
  'Asia/Singapore',
  'Asia/Kolkata',
  'Australia/Sydney',
  'Pacific/Auckland',
];

export const DEFAULT_TIMEZONE_OPTIONS: TimezoneConvertOptions = {
  inputMode: 'wall-clock',
  sourceZone: 'UTC',
  targetZones: ['America/Mexico_City', 'America/New_York', 'Europe/Madrid', 'Asia/Tokyo'],
  disambiguation: 'ask',
};
