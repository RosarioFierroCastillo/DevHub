import type { TimezoneConvertOptions } from './schema';

export interface TimezoneSample {
  id: string;
  labelKey: string;
  input: string;
  options: TimezoneConvertOptions;
}

export const TIMEZONE_SAMPLES: readonly TimezoneSample[] = [
  {
    id: 'release-window-utc',
    labelKey: 'f115.sample.releaseUtc',
    input: '2026-07-15 16:30:00',
    options: {
      inputMode: 'wall-clock',
      sourceZone: 'UTC',
      targetZones: ['America/Mexico_City', 'America/New_York', 'Europe/Madrid', 'Asia/Tokyo'],
      disambiguation: 'ask',
    },
  },
  {
    id: 'dst-ambiguous-fallback',
    labelKey: 'f115.sample.dstAmbiguous',
    input: '2026-11-01 01:30:00',
    options: {
      inputMode: 'wall-clock',
      sourceZone: 'America/New_York',
      targetZones: ['UTC', 'America/Mexico_City', 'Europe/Madrid'],
      disambiguation: 'ask',
    },
  },
  {
    id: 'dst-nonexistent-spring',
    labelKey: 'f115.sample.dstGap',
    input: '2026-03-08 02:30:00',
    options: {
      inputMode: 'wall-clock',
      sourceZone: 'America/New_York',
      targetZones: ['UTC', 'America/Mexico_City', 'Europe/Madrid'],
      disambiguation: 'ask',
    },
  },
];
