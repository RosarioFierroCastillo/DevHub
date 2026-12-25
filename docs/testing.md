# Estrategia y Ejecución de Pruebas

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
   - Validan `/health/live`, `/health/ready` (`503 ProblemDetails` sin stack traces ante fallo de DB), `/api/v1/tools` (20 utilerías locales de Fase 1 + fusión de `tool_metadata`), y bloqueo de fases >1.
   - `NetworkGuardTests` y `NetworkToolsTests` atacan las herramientas de red con respuestas controladas, sin usar internet: direcciones prohibidas, DNS cambiante, redirecciones, certificados, límites y registro. La política de direcciones siempre es la real.
   - Soportan ejecución contra PostgreSQL 16 real definiendo `TEST_POSTGRES_CONNECTION_STRING` (automatizado en `.github/workflows/ci.yml`).

4. **Pruebas End-to-End y Privacidad de Red (`Playwright` en `apps/web`):**
   - Verifican catálogo, búsqueda, atajo `Ctrl+K`, rutas directas `/herramientas/:slug`, favoritos, recientes (sin persistir payloads), cambio de idioma (`es-MX` / `en`), cambio de tema, **reemplazo de identidad `brand.json` en runtime sin recompilar**, funcionamiento sin backend e **intercepción de red confirmando 0 envíos de datos de entrada** al ejecutar utilerías locales.

5. **Herramientas de Fases 2 y 3:**
   - Cada carpeta `src/tools/f2-*` y `src/tools/f3-*` incluye `engine.spec.ts` con casos correctos, errores y límites. Los comandos generados se validan con Bash, CMD y PowerShell reales cuando existen en el equipo.
   - `tests/unit/schema-tools.spec.ts` ejecuta el ejemplo de cada herramienta en los dos idiomas.
   - `tests/e2e/phase2.spec.ts` recorre todas en el navegador con la CSP de producción y prueba el uso sin conexión. `tests/e2e/phase3.spec.ts` cubre PDF con fotos, cifrado, flujos y diagramas.
   - `tests/e2e/toolix.spec.ts` cubre la portada (animación, menú, teclado y celular), el editor de PDF y las herramientas de audio. `tests/unit/catalog.spec.ts` exige que cada herramienta tenga su lista de funciones, ícono y categoría.
   - `src/core/pdf/pdf.spec.ts` y `src/core/office/office.spec.ts` convierten documentos y leen el resultado con otro lector. `tests/e2e/conversions.spec.ts` usa las nueve conversiones en el navegador con la CSP de producción, incluidos PDF escaneados, dañados y con contraseña, y la cancelación.
   - `tests/e2e/pdf-viewer.spec.ts` comprueba que los PDF terminados se dibujen en grande antes de descargarlos, la ida y vuelta entre PDF y Base64, y el uso con tamaño y toque de celular.
   - `tests/e2e/pdf-pages-sign.spec.ts` arrastra páginas y firma con mouse, teclado y toque simulado, y revisa el PDF descargado. `f2-18` y `f2-34` comprueban que las páginas borradas no queden dentro del archivo.
   - `tests/e2e/daily-tools.spec.ts` crea y lee un QR, marca, protege y desbloquea un PDF, convierte facturas y hace los cálculos. `password.spec.ts` abre cada PDF protegido con otro lector (`pdf.js`).
   - `tests/e2e/ads-and-pages.spec.ts` revisa los anuncios de prueba, su distancia a los botones y las herramientas que no los llevan. Los anuncios reales se simulan sin contactar a Google. `tests/unit/site-content.spec.ts` exige una guía por herramienta en los dos idiomas.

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
# Con Edge ya instalado, sin descargar otro navegador:
$env:PW_CHANNEL = "msedge"; npm run test:e2e
# Con Node 25 o posterior, antes de las pruebas unitarias:
$env:NODE_OPTIONS = "--no-experimental-webstorage"

# Backend: compilación estricta y suite xUnit
cd ../api
dotnet build --configuration Release
dotnet test --configuration Release
```
