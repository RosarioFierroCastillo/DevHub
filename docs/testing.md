# Estrategia y Ejecución de Pruebas — Fase 1 (MVP)

---

## 1. Niveles de Verificación

1. **Análisis Estático y Auditoría de Dependencias (`apps/web` y `apps/api`):**
   - `npm audit`: verifica ausencia de vulnerabilidades conocidas.
   - `npm run lint`: ESLint 9 + TypeScript-ESLint + Vue (`no-eval`, `no-new-func`, cero `any`).
   - `npm run typecheck`: `vue-tsc -b --noEmit` en modo estricto (`strict: true`, `noUncheckedIndexedAccess: true`).
   - `dotnet build --configuration Release`: compilación C# con `TreatWarningsAsErrors=true`.

2. **Pruebas Unitarias y de Invariantes (`Vitest` en `apps/web`):**
   - Validan transformaciones puras (`engine.ts`) para las 20 utilerías `F1-01`..`F1-20`, validador de `brand.json`, cálculo de contraste WCAG AA, sanitizador anti-Formula-Injection, parser XML estricto anti-XXE y lector `.xlsx` anti-ZIP-bomb.
   - Incluyen pruebas de determinismo (misma entrada + opciones = misma salida) e invariantes estructurales/criptográficos para `F1-13` (UUID v4) y `F1-14` (Contraseñas CSPRNG).

3. **Pruebas de Backend y Persistencia (`xUnit` en `apps/api`):**
   - Validan `/health/live`, `/health/ready` (`503 ProblemDetails` sin stack traces ante fallo de DB), `/api/v1/tools` (20 utilerías locales de Fase 1 + fusión de `tool_metadata`), bloqueo de fases >1 y bloqueo de `ENABLE_NETWORK_TOOLS=true`.
   - Soportan ejecución contra PostgreSQL 16 real definiendo `TEST_POSTGRES_CONNECTION_STRING` (automatizado en `.github/workflows/ci.yml`).

4. **Pruebas End-to-End y Privacidad de Red (`Playwright` en `apps/web`):**
   - Verifican catálogo, búsqueda, atajo `Ctrl+K`, rutas directas `/herramientas/:slug`, favoritos, recientes (sin persistir payloads), cambio de idioma (`es-MX` / `en`), cambio de tema, **reemplazo de identidad `brand.json` en runtime sin recompilar**, funcionamiento sin backend e **intercepción de red confirmando 0 envíos de datos de entrada** al ejecutar utilerías locales.

---

## 2. Comandos Exactos de Ejecución

```powershell
# Frontend: auditoría, lint, tipos, pruebas unitarias y build de producción
cd apps/web
npm audit
npm run lint
npm run typecheck
npm run test:run
npm run build

# Frontend: pruebas E2E con Playwright (usa el build estático en vite preview)
npm run test:e2e

# Backend: compilación estricta y suite xUnit
cd ../api
dotnet build --configuration Release
dotnet test --configuration Release
```
