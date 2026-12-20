# Registro de Progreso y Evidencia — Plataforma de Utilerías TI

**Fase activa:** Fase 1 (MVP — 20 herramientas locales)  
**Fases posteriores (Fase 2 y Fase 3):** Bloqueadas hasta aprobación explícita del responsable.  
**IA en producción:** Prohibida y verificada como ausente (`0` dependencias / `0` endpoints de IA).

---

## 1. Resumen Ejecutivo por Bloques (Fase 1)

| Bloque | Alcance | Estado | Evidencia Verificable |
|---|---|---|---|
| **Pre-Implementación** | Análisis de especificación, estructura, ADRs (`0001`–`0005`), gobernanza multi-agente (`AGENTS.md`, skills, charter) y plan modular (`docs/architecture/PLAN_FASE_1.md`) | Completado | Documentación verificada en `docs/` y `.agents/` |
| **F1-A** | Base frontend Vue 3 + TS + Tailwind tokens, `brand.json` runtime + WCAG AA, i18n (`es-MX`/`en`), catálogo, API .NET 8 + EF Core PostgreSQL, Docker Compose + Caddy + CI | Completado | `npm audit` (`0` vulnerabilidades), `dotnet test -c Release` (`7/7` aprobadas), migración Npgsql `InitialPlatformSchema` |
| **F1-B** | Utilerías `F1-01` a `F1-04`, `F1-07`, `F1-11` a `F1-16` + Web Worker Regex y suites Vitest | Completado | Motores puros, vistas bilingües y suites unitarias aprobadas |
| **F1-C** | Importador tabular/XLSX/XML seguro compartido + utilerías `F1-05`, `F1-06`, `F1-08` a `F1-10`, `F1-17` a `F1-20` + suites Vitest | Completado | `22/22` archivos Vitest (`110/110` pruebas unitarias aprobadas), `eslint` (`0` errores), `vue-tsc` (`0` errores), `vite build` exitoso con Monaco lazy-chunk |
| **F1-D** | Verificación estática de marca/seguridad (`0` hex hardcodeados, `0` eval/v-html/IA), pruebas E2E Playwright (`4/4` suites extremo a extremo sobre las 20 rutas) y documentación operativa (`README.md`, `docs/deployment.md`, `docs/security.md`, `docs/testing.md`) | Completado (Pendiente autorización de cierre / auditoría multi-agente opcional) | `playwright test` (`4/4` aprobadas: catálogo+i18n+Ctrl+K, hot-swap `brand.json`, `0` fugas de red/localStorage y recorrido completo `F1-01`..`F1-20`) |

---

## 2. Matriz de Cobertura de Herramientas — Fase 1 (MVP)

| ID | Herramienta | Ruta (`/herramientas/:slug`) | Modo | Motor Puro | Vista + i18n (`es-MX`/`en`) | Pruebas Unitarias (`Vitest`) | Estado |
|---|---|---|---|---|---|---|---|
| `F1-01` | Generador de IN SQL | `/herramientas/generador-in-sql` | Local | `engine.ts` | `F101View.vue` | `8/8` aprobadas | Completado |
| `F1-02` | Comparador de listas | `/herramientas/comparador-listas` | Local | `engine.ts` | `F102View.vue` | `4/4` aprobadas | Completado |
| `F1-03` | Eliminar duplicados | `/herramientas/eliminar-duplicados` | Local | `engine.ts` | `F103View.vue` | `4/4` aprobadas | Completado |
| `F1-04` | Comparador de textos | `/herramientas/comparador-textos` | Local | `engine.ts` | `F104View.vue` | `3/3` aprobadas | Completado |
| `F1-05` | Excel/CSV a INSERT SQL | `/herramientas/excel-csv-a-insert-sql` | Local | `engine.ts` | `F105View.vue` | `5/5` aprobadas | Completado |
| `F1-06` | Excel/CSV a UPDATE SQL | `/herramientas/excel-csv-a-update-sql` | Local | `engine.ts` | `F106View.vue` | `2/2` aprobadas | Completado |
| `F1-07` | JSON Formatter | `/herramientas/json-formatter` | Local | `engine.ts` | `F107View.vue` | `10/10` aprobadas | Completado |
| `F1-08` | JSON a clases C# | `/herramientas/json-a-clases-csharp` | Local | `engine.ts` | `F108View.vue` | `9/9` aprobadas | Completado |
| `F1-09` | Formateador SQL | `/herramientas/formateador-sql` | Local | `engine.ts` | `F109View.vue` | `3/3` aprobadas | Completado |
| `F1-10` | XML Formatter | `/herramientas/xml-formatter` | Local | `engine.ts` | `F110View.vue` | `2/2` aprobadas | Completado |
| `F1-11` | Base64 | `/herramientas/base64` | Local | `engine.ts` | `F111View.vue` | `7/7` aprobadas | Completado |
| `F1-12` | Calculadora de procesamiento | `/herramientas/calculadora-procesamiento` | Local | `engine.ts` | `F112View.vue` | `3/3` aprobadas | Completado |
| `F1-13` | Generador de GUID | `/herramientas/generador-guid` | Local | `engine.ts` | `F113View.vue` | `8/8` aprobadas | Completado |
| `F1-14` | Generador de contraseñas | `/herramientas/generador-contrasenas` | Local | `engine.ts` | `F114View.vue` | `9/9` aprobadas | Completado |
| `F1-15` | Conversor UTC/zonas horarias | `/herramientas/conversor-utc-zonas` | Local | `engine.ts` | `F115View.vue` | `8/8` aprobadas | Completado |
| `F1-16` | Probador Regex | `/herramientas/probador-regex` | Local | `engine.ts` + `regex.worker.ts` | `F116View.vue` | `3/3` aprobadas | Completado |
| `F1-17` | Comparador de tablas | `/herramientas/comparador-tablas` | Local | `engine.ts` | `F117View.vue` | `1/1` aprobada | Completado |
| `F1-18` | Generador de comandos | `/herramientas/generador-comandos` | Local | `engine.ts` | `F118View.vue` | `7/7` aprobadas | Completado |
| `F1-19` | Analizador de logs | `/herramientas/analizador-logs` | Local | `engine.ts` | `F119View.vue` | `2/2` aprobadas | Completado |
| `F1-20` | Reparador de CSV | `/herramientas/reparador-csv` | Local | `engine.ts` | `F120View.vue` | `2/2` aprobadas | Completado |

**Pruebas unitarias transversales adicionales:**
- `tests/unit/brand-and-core.spec.ts`: `6/6` aprobadas (esquema `brand.json`, contraste WCAG AA, sanitización XSS/Formula Injection, privacidad en `localStorage`).
- `tests/unit/xml-and-tabular.spec.ts`: `4/4` aprobadas (anti-XXE XML, contenido mixto, lector `.xlsx` multi-hoja seguro, dialectos SQL).
- **Total Vitest:** `22` suites, `110/110` pruebas aprobadas.
- **Total Backend xUnit (`Platform.Api.Tests`):** `7/7` pruebas aprobadas en configuración `Release` (`TreatWarningsAsErrors=true`).

---

## 3. Notas de Entorno Local vs. Staging/VPS

- **Ejecutado y verificado localmente en esta estación (Windows, Node `v20.11.1`, .NET `8.0.202`):** `npm audit`, `npm run lint`, `npm run typecheck`, `npm run test:run`, `npm run build`, `dotnet build -c Release`, `dotnet test -c Release` y pruebas E2E con Chromium (`Playwright`).
- **Pendiente de ejecutar en servidor Linux VPS / CI con demonio Docker:** `docker compose up -d --build` y `TEST_POSTGRES_CONNECTION_STRING` contra instancia viva de `postgres:16.6-alpine` (en la estación actual no se encuentra instalado el binario `docker` ni un servicio local `postgres`, por lo que conforme a la regla de honestidad de la sección 0 de `ESPECIFICACION_PROYECTO.md`, quedan preparados y automatizados en `.github/workflows/ci.yml` e `infra/scripts/deploy.sh` para su ensayo en staging).
