# Progreso del Proyecto — Plataforma de Utilerías TI (Fase 1 MVP)

> Matriz maestra detallada y evidencia completa en [`docs/PROGRESO.md`](docs/PROGRESO.md) · Plan arquitectónico en [`docs/architecture/PLAN_FASE_1.md`](docs/architecture/PLAN_FASE_1.md).

## Estado General de Fase 1 (MVP)

- **Pre-Implementación y Gobernanza Multi-Agente:** Completado (`AGENTS.md`, `docs/governance/MULTI_AGENT_CHARTER.md`, `.agents/skills/*`, ADRs `0001`–`0005`, `docs/architecture/PLAN_FASE_1.md`).
- **Bloque F1-A (Plataforma, Marca Runtime, API .NET 8, PostgreSQL, Docker y Caddy):** Completado (`npm audit`: `0` vulnerabilidades; `dotnet test -c Release`: `7/7` pruebas aprobadas; migración Npgsql `InitialPlatformSchema`; `compose.yml`, `infra/compose.prod.yml`, `infra/Caddyfile`, scripts de despliegue/respaldo/restauración y CI).
- **Bloque F1-B (11 utilerías locales `F1-01`..`F1-04`, `F1-07`, `F1-11`..`F1-16`):** Completado y probado.
- **Bloque F1-C (Importador tabular/XLSX/XML seguro + 9 utilerías `F1-05`, `F1-06`, `F1-08`..`F1-10`, `F1-17`..`F1-20`):** Completado y probado.
- **Evidencia Automatizada Acumulada:**
  - `eslint`: `0` errores, `0` advertencias.
  - `vue-tsc -b --noEmit`: `0` errores de tipos en modo estricto.
  - `vitest run`: `22/22` suites aprobadas (`110/110` pruebas unitarias).
  - `playwright test` (E2E Chromium): `4/4` suites aprobadas (catálogo 20 utilerías + búsqueda + `Ctrl+K` + i18n `es-MX`/`en` + temas; hot-swap de `brand.json` sin recompilar; verificación de `0` transmisiones de red y `0` fugas en `localStorage`; recorrido completo de las 20 rutas `/herramientas/:slug` con carga de ejemplos sintéticos sin errores).
  - `dotnet test -c Release`: `7/7` pruebas de backend aprobadas (`0` advertencias con `TreatWarningsAsErrors=true`).
  - Auditoría estática: `0` colores hexadecimales fijos en vistas/herramientas, `0` usos de `eval` / `new Function` / `v-html`, `0` dependencias o endpoints de IA.
- **Fase 2 y Fase 3:** Bloqueadas conforme a instrucción hasta revisión y autorización explícita del propietario.
