import type { SupportedLocale } from '@/core/contracts';

export const f115Messages: Record<SupportedLocale, Record<string, string>> = {
  'es-MX': {
    'f115.title': 'Conversor UTC y Zonas Horarias (IANA / DST)',
    'f115.description':
      'Convierte fechas e instantes entre UTC y zonas horarias IANA con detección determinista de horario de verano (DST), horas inexistentes, horas ambiguas y literales ISO 8601 / SQL.',
    'f115.notice.noImplicitZone':
      'Zona origen explícita ({zone}). Nunca se asume la zona del navegador sin tu confirmación.',
    'f115.notice.browserApplied':
      'Zona detectada del navegador aplicada explícitamente: {zone}',
    'f115.notice.capturedNow':
      'Referencia capturada explícitamente en UTC: {utc}',
    'f115.btn.useBrowserZone': 'Usar zona detectada del navegador ({zone})',
    'f115.btn.captureNowUtc': 'Capturar ahora (UTC)',
    'f115.opt.inputMode': 'Modo de entrada',
    'f115.opt.inputMode.wall': 'Fecha y hora local en zona origen (YYYY-MM-DD HH:mm:ss)',
    'f115.opt.inputMode.unixSec': 'Timestamp Unix en segundos',
    'f115.opt.inputMode.unixMs': 'Timestamp Unix en milisegundos',
    'f115.opt.sourceZone': 'Zona horaria origen (IANA)',
    'f115.opt.disambiguation': 'Política ante hora ambigua (DST)',
    'f115.opt.disambiguation.ask': 'Preguntar y mostrar ambas ocurrencias',
    'f115.opt.disambiguation.earlier': 'Elegir primera ocurrencia (antes de atrasar reloj)',
    'f115.opt.disambiguation.later': 'Elegir segunda ocurrencia (después de atrasar reloj)',
    'f115.opt.targetZones': 'Zonas destino IANA para comparación',
    'f115.opt.addZonePlaceholder': 'Ej. America/Bogota o seleccionar de lista…',
    'f115.opt.addZoneBtn': 'Agregar zona',
    'f115.opt.removeZoneAria': 'Quitar zona {zone}',
    'f115.input.label': 'Fecha/hora o timestamp de entrada',
    'f115.input.placeholderWall': '2026-07-15 16:30:00',
    'f115.input.placeholderUnix': '1784133000',
    'f115.ambiguous.title': 'Hora local ambigua por cambio de horario (DST Fall-Back)',
    'f115.ambiguous.prompt':
      'La hora "{wall}" ocurre dos veces en {zone}. Elige cuál instante exacto deseas convertir:',
    'f115.ambiguous.chooseEarlier': '1ª ocurrencia ({offset}) · {utc}',
    'f115.ambiguous.chooseLater': '2ª ocurrencia ({offset}) · {utc}',
    'f115.summary.instantTitle': 'Instante universal resuelto',
    'f115.summary.utcIso': 'UTC ISO 8601',
    'f115.summary.unixSec': 'Unix (segundos)',
    'f115.summary.unixMs': 'Unix (milisegundos)',
    'f115.table.title': 'Proyección por zona horaria IANA',
    'f115.table.zone': 'Zona IANA',
    'f115.table.local': 'Hora local',
    'f115.table.offset': 'Offset / DST',
    'f115.table.iso': 'ISO 8601',
    'f115.table.sql': 'Literales SQL con zona',
    'f115.badge.dstActive': 'DST activo',
    'f115.badge.standardTime': 'Estándar',
    'f115.badge.noDst': 'Sin DST',
    'f115.badge.sourceTag': 'Origen',
    'f115.output.reportLabel': 'Reporte consolidado ISO / SQL',
    'f115.sample.releaseUtc': 'Ejemplo: Ventana de despliegue desde UTC',
    'f115.sample.dstAmbiguous': 'Ejemplo: Hora ambigua DST (otoño)',
    'f115.sample.dstGap': 'Ejemplo: Hora inexistente DST (primavera)',
    'f115.warn.explicitOffsetUsed':
      'La entrada incluye un offset explícito (Z o ±HH:MM); se utilizó ese instante exacto directamente.',
    'f115.warn.resolvedEarlier':
      'Hora ambigua resuelta con la primera ocurrencia ({offset}).',
    'f115.warn.resolvedLater':
      'Hora ambigua resuelta con la segunda ocurrencia ({offset}).',
    'f115.err.emptyInput': 'Introduce una fecha/hora (YYYY-MM-DD HH:mm:ss) o carga un ejemplo.',
    'f115.err.invalidDateTime':
      'Formato de fecha/hora inválido o fecha inexistente en el calendario. Usa YYYY-MM-DD HH:mm:ss o YYYY-MM-DDTHH:mm:ss.',
    'f115.err.invalidEpoch': 'El timestamp Unix debe ser un número finito válido.',
    'f115.err.invalidSourceZone': 'La zona horaria origen "{zone}" no es un identificador IANA válido.',
    'f115.err.invalidTargetZone': 'La zona horaria destino "{zone}" no es un identificador IANA válido.',
    'f115.err.noTargetZones': 'Agrega al menos una zona horaria destino IANA.',
    'f115.err.dstGap':
      'Hora local inexistente: "{wall}" no existe en {zone} debido al adelanto de reloj por horario de verano ({before} → {after}).',
    'f115.err.dstAmbiguous':
      'Hora local ambigua: "{wall}" ocurre dos veces en {zone} al atrasarse el reloj. Selecciona la ocurrencia deseada abajo.',
  },
  en: {
    'f115.title': 'UTC & Timezone Converter (IANA / DST)',
    'f115.description':
      'Convert timestamps across UTC and IANA timezones with deterministic Daylight Saving Time (DST) handling, non-existent gap detection, ambiguous overlap prompts, and ISO 8601 / SQL literals.',
    'f115.notice.noImplicitZone':
      'Explicit source zone ({zone}). Browser timezone is never assumed silently.',
    'f115.notice.browserApplied':
      'Detected browser timezone explicitly applied: {zone}',
    'f115.notice.capturedNow':
      'Explicitly captured UTC reference instant: {utc}',
    'f115.btn.useBrowserZone': 'Use detected browser zone ({zone})',
    'f115.btn.captureNowUtc': 'Capture now (UTC)',
    'f115.opt.inputMode': 'Input mode',
    'f115.opt.inputMode.wall': 'Local wall-clock in source zone (YYYY-MM-DD HH:mm:ss)',
    'f115.opt.inputMode.unixSec': 'Unix timestamp (seconds)',
    'f115.opt.inputMode.unixMs': 'Unix timestamp (milliseconds)',
    'f115.opt.sourceZone': 'Source timezone (IANA)',
    'f115.opt.disambiguation': 'Ambiguous DST time policy',
    'f115.opt.disambiguation.ask': 'Prompt to choose between both occurrences',
    'f115.opt.disambiguation.earlier': 'Choose earlier occurrence (before fall-back)',
    'f115.opt.disambiguation.later': 'Choose later occurrence (after fall-back)',
    'f115.opt.targetZones': 'Target IANA comparison zones',
    'f115.opt.addZonePlaceholder': 'e.g. America/Bogota or pick from list…',
    'f115.opt.addZoneBtn': 'Add zone',
    'f115.opt.removeZoneAria': 'Remove zone {zone}',
    'f115.input.label': 'Date/time or timestamp input',
    'f115.input.placeholderWall': '2026-07-15 16:30:00',
    'f115.input.placeholderUnix': '1784133000',
    'f115.ambiguous.title': 'Ambiguous Local Time (DST Fall-Back Overlap)',
    'f115.ambiguous.prompt':
      'Wall-clock time "{wall}" occurs twice in {zone}. Choose which exact instant to convert:',
    'f115.ambiguous.chooseEarlier': '1st occurrence ({offset}) · {utc}',
    'f115.ambiguous.chooseLater': '2nd occurrence ({offset}) · {utc}',
    'f115.summary.instantTitle': 'Resolved universal instant',
    'f115.summary.utcIso': 'UTC ISO 8601',
    'f115.summary.unixSec': 'Unix (seconds)',
    'f115.summary.unixMs': 'Unix (milliseconds)',
    'f115.table.title': 'Projection by IANA timezone',
    'f115.table.zone': 'IANA Zone',
    'f115.table.local': 'Local time',
    'f115.table.offset': 'Offset / DST',
    'f115.table.iso': 'ISO 8601',
    'f115.table.sql': 'Timezone-aware SQL literals',
    'f115.badge.dstActive': 'DST active',
    'f115.badge.standardTime': 'Standard',
    'f115.badge.noDst': 'No DST',
    'f115.badge.sourceTag': 'Source',
    'f115.output.reportLabel': 'Consolidated ISO / SQL report',
    'f115.sample.releaseUtc': 'Sample: Deployment window from UTC',
    'f115.sample.dstAmbiguous': 'Sample: Ambiguous DST fall-back time',
    'f115.sample.dstGap': 'Sample: Non-existent DST spring-forward time',
    'f115.warn.explicitOffsetUsed':
      'Input contains an explicit offset (Z or ±HH:MM); that exact instant was used directly.',
    'f115.warn.resolvedEarlier':
      'Ambiguous DST time resolved to the earlier occurrence ({offset}).',
    'f115.warn.resolvedLater':
      'Ambiguous DST time resolved to the later occurrence ({offset}).',
    'f115.err.emptyInput': 'Enter a date/time (YYYY-MM-DD HH:mm:ss) or load a sample.',
    'f115.err.invalidDateTime':
      'Invalid date/time format or non-existent calendar date. Use YYYY-MM-DD HH:mm:ss or YYYY-MM-DDTHH:mm:ss.',
    'f115.err.invalidEpoch': 'Unix timestamp must be a valid finite number.',
    'f115.err.invalidSourceZone': 'Source timezone "{zone}" is not a valid IANA identifier.',
    'f115.err.invalidTargetZone': 'Target timezone "{zone}" is not a valid IANA identifier.',
    'f115.err.noTargetZones': 'Add at least one target IANA timezone.',
    'f115.err.dstGap':
      'Non-existent local time: "{wall}" does not exist in {zone} due to a Daylight Saving Time spring-forward transition ({before} → {after}).',
    'f115.err.dstAmbiguous':
      'Ambiguous local time: "{wall}" occurs twice in {zone} during clock fall-back. Choose the intended occurrence below.',
  },
};
