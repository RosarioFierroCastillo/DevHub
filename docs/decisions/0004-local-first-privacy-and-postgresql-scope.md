# ADR 0004: Privacidad Local-First y Alcance Estricto de PostgreSQL

- **Estado:** Aceptado
- **Fecha:** 2026-12-19

## Contexto
Las secciones 3.1, 9 y 10.3 de `ESPECIFICACION_PROYECTO.md` establecen que las 20 utilerías del MVP son de ejecución local (`L`), deben funcionar incluso sin disponibilidad de la base de datos y nunca deben enviar ni almacenar datos introducidos por los usuarios.

## Decisión
1. **Cero Transmisión de Entradas Locales:** Ningún módulo `F1-01`..`F1-20` importa clientes HTTP ni envía telemetría. Favoritos y recientes se guardan en `localStorage` bajo la clave versionada `platform.prefs.v1` conteniendo exclusivamente `{ themeMode, locale, favorites: string[], recents: Array<{ id: string, usedAt: string }> }`.
2. **Esquema Mínimo en PostgreSQL:** La base de datos de plataforma (`PostgreSQL 16`) gestionada con EF Core contiene únicamente dos tablas técnicas independientes de marca:
   - `app_settings` (`key` PK `varchar(120)`, `value_json` `jsonb`, `description` `varchar(500)`, `updated_at_utc` `timestamptz`)
   - `tool_metadata` (`tool_id` PK `varchar(32)`, `version` `varchar(32)`, `phase` `smallint`, `execution_mode` `varchar(16)`, `maintenance_state` `varchar(32)`, `published_at_utc` `timestamptz`, `updated_at_utc` `timestamptz`)
3. **Endpoints Controlados y Resiliencia:**
   - `GET /health/live` (proceso vivo), `GET /health/ready` (conectividad real a PostgreSQL y estado de migraciones), `GET /api/v1/tools` (catálogo operativo de metadata efectiva, restringido a fases habilitadas en servidor).
   - El frontend carga su catálogo desde los manifiestos estáticos compilados y puede consultar metadata operativa de forma no bloqueante o desacoplada sin jamás depender de PostgreSQL para ejecutar herramientas locales.

## Consecuencias
- Privacidad demostrable mediante inspección de red en navegador y pruebas E2E automatizadas.
- Superficie de ataque mínima en API y cumplimiento de principios de minimización de datos.
