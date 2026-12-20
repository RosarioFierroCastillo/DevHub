---
name: new-tool-module
description: >-
  Guía estándar para implementar una nueva utilería modular cumpliendo el contrato ToolManifest,
  ToolResult, separación de motor puro, i18n bilingüe, ejemplos sintéticos y pruebas Vitest.
---

# Plantilla de Creación de Módulo de Utilería

Toda herramienta debe residir en `apps/web/src/tools/<slug-con-id>/` con los siguientes archivos:

1. `manifest.ts`: exporta `ToolManifest` con `id` estable (ej. `F1-01`), `slug`, `category`, `phase`, `execution: 'local'`, `version`, `titleKey`, `descriptionKey`, `keywords`.
2. `types.ts` (o dentro de `engine.ts`): interfaces estrictas de entrada, opciones con valores por defecto explícitos y estructura de salida.
3. `engine.ts`: función pura `execute(input, options): ToolResult<Output>` independiente de Vue/DOM. Valida límites (`MAX_TEXT_BYTES`, filas, etc.), nunca muta entradas, nunca usa `eval` ni IA.
4. `samples.ts`: datos de ejemplo 100% ficticios y representativos (jamás nombres o datos reales de empresas).
5. `i18n.ts`: traducciones completas en `es-MX` y `en` (título, descripción, opciones, botones, advertencias, errores y ayuda).
6. `<ToolName>View.vue`: vista accesible conectada a `ToolWorkspace.vue` usando únicamente variables CSS semánticas.
7. `engine.spec.ts`: suite Vitest que valida todos los criterios específicos de `ESPECIFICACION_PROYECTO.md`, entradas vacías, entradas malformadas, Unicode, límites y determinismo.
8. Registro en `apps/web/src/tools/registry.ts` y actualización en `docs/PROGRESO.md`.
