---
name: qa-phase-gate
description: >-
  Verifica el cumplimiento del Definition of Done (DoD) y puerta de salida de fase mediante
  lint, typecheck, pruebas unitarias Vitest, pruebas API xUnit y pruebas E2E Playwright.
---

# Puerta de Calidad y Aceptación (QA Phase Gate)

Antes de declarar completado un bloque o fase:

1. **Cobertura Funcional y Determinismo**
   - Verificar que cada herramienta activa cumpla los 9 puntos del Definition of Done (sección 11 de `ESPECIFICACION_PROYECTO.md`).
   - Ejecutar pruebas de determinismo: misma entrada + mismas opciones = misma salida exacta (y pruebas de invariantes estructurales/entropía para herramientas CSPRNG `F1-13` y `F1-14`).

2. **Batería Automatizada Obligatoria**
   - Frontend: `npm run lint`, `npm run typecheck`, `npm run test:run`, `npm run build`.
   - Backend: `dotnet build --configuration Release`, `dotnet test --configuration Release`.
   - E2E: `npx playwright test` incluyendo intercepción de red que demuestre 0 solicitudes con payload de usuario en herramientas locales y prueba de cambio de `brand.json` sin recompilar.

3. **Trazabilidad Honesta**
   - Registrar en `docs/PROGRESO.md` y `PROGRESO.md` comandos exactos, conteo de pruebas aprobadas y cualquier prueba dependiente de infraestructura externa (p. ej. demonio Docker/PostgreSQL en staging) sin declarar como ejecutado lo que no corrió en el entorno actual.
