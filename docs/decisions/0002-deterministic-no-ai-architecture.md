# ADR 0002: Arquitectura Determinista, Motores Puros y Prohibición Absoluta de IA

- **Estado:** Aceptado
- **Fecha:** 2026-12-19

## Contexto
Las secciones 0, 2 y 3.1 de `ESPECIFICACION_PROYECTO.md` prohíben cualquier uso de IA, LLMs, embeddings o inferencia en la aplicación final, exigiendo resultados deterministas, reproducibles y verificables.

## Decisión
1. **Separación Motor Puro vs. Vista:** Cada herramienta en `apps/web/src/tools/<id>/` implementa su lógica en un módulo `engine.ts` de funciones puras TypeScript que reciben `(input, options)` y devuelven `ToolResult<T>`. Estos motores no acceden al DOM, Vue, red ni reloj global implícito.
2. **Parses Exactos sin Pérdida Silenciosa:**
   - `F1-07` (JSON Formatter) implementa un lexer/parser RFC 8259 propio que detecta claves duplicadas con posición exacta (línea/columna) y preserva lexemas numéricos de más de 53 bits (`BigInt` / enteros de 64 bits) sin truncamiento IEEE-754 silencioso.
   - `F1-10` (XML Formatter) y el lector `.xlsx` utilizan un parser XML estricto propio que rechaza `<!DOCTYPE` y `<!ENTITY` (anti-XXE) y preserva contenido mixto y `xml:space="preserve"`.
   - `F1-16` (Regex Tester) ejecuta evaluaciones sobre un Web Worker dedicado con timeout configurable (1000 ms por defecto) y cancelación inmediata mediante `worker.terminate()` ante backtracking catastrófico.
3. **Excepciones Criptográficas Controladas:** `F1-13` (GUID v4) y `F1-14` (Generador de contraseñas) utilizan exclusivamente el CSPRNG del sistema (`crypto.randomUUID` / `crypto.getRandomValues` con *rejection sampling* para evitar sesgo modular) y prohíben semillas predecibles.

## Consecuencias
- Comportamiento 100% predecible y auditable mediante pruebas unitarias rápidas en Vitest.
- Imposibilidad arquitectónica de alucinaciones, costos por token o filtración de datos hacia proveedores de IA.
