# Progreso del Proyecto — Plataforma de Utilerías TI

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

## Fases 2 y 3 (2026-12-24, rama `fase-2-y-3`)

- **Fase 2:** Completada, `F2-01` a `F2-27` (49 pantallas).
- **Fase 3 local:** Completada, `F3-05` a `F3-17` (16 pantallas).
- **Fase 3 de red, `F3-01` a `F3-04`:** Construida y probada, pero apagada. Falta ensayar su aislamiento en un servidor con Docker (ADR 0008).
- **Evidencia:** `eslint` y `vue-tsc` sin errores; `474/474` pruebas unitarias; `24/24` pruebas de navegador en Edge; `148/148` pruebas del API en Windows.
- **Sin ejecutar:** Docker, PostgreSQL y VPS.
- **Por atender:** `npm audit` reporta 2 avisos altos en `jsdom` (solo desarrollo), que harán fallar el CI.

## Toolix (2026-12-24, rama `toolix`)

- **Agregado a petición de `Gus05Aguilar`:** nombre Toolix, portada con tarjetas por categoría, `F2-28` Editar PDF, `F2-29` Extraer audio y `F2-30` Unir audios.
- **Evidencia:** `eslint` y `vue-tsc` sin errores; `505/505` pruebas unitarias; `32/32` pruebas de navegador en Edge.
- **Por atender:** revisar que el nombre esté disponible y la licencia LGPL de `lamejs` si el sitio se distribuye (ADR 0009).
- **Conversiones:** `F2-31` (PDF a Word, Excel, PowerPoint, imágenes y texto) y `F2-32` (Word, Excel, PowerPoint y texto a PDF). `556/556` pruebas unitarias y `45/45` de navegador en Edge. Límites en el ADR 0010.
- **Visor de PDF, Base64 y celular:** `F2-33` (PDF a Base64 y Base64 a PDF), visor grande en todas las herramientas que entregan un PDF y ajustes para celular. `569/569` pruebas unitarias y `61/61` de navegador en Edge. Falta probar en celulares reales (ADR 0011).
- **Organizar y firmar PDF:** `F2-34` y `F2-35`. Se corrigió que Unir y Dividir podían dejar escondidas las páginas quitadas. `583/583` pruebas unitarias y `69/69` de navegador en Edge. Falta probar en celulares reales (ADR 0012).
- **QR, PDF, facturas y cálculos diarios:** `F2-36` a `F2-39` (9 pantallas). `643/643` pruebas unitarias y `73/73` de navegador en Edge. Falta probar con facturas reales y PDF de Adobe Acrobat (ADR 0013).
- **Anuncios y contenido:** anuncios de prueba, guía por herramienta y páginas informativas. `650/650` y `78/78`. Faltan correo de contacto, dominio y cuenta de AdSense (ADR 0014).
