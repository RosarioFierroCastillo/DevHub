# Reglas Rectoras del Espacio de Trabajo — Plataforma de Utilerías TI

Este repositorio está gobernado por `ESPECIFICACION_PROYECTO.md` (fuente técnica obligatoria) y `VISION_Y_FILOSOFIA_PROYECTO.docx` (visión de producto). Todo agente (principal o subagente especializado de Arquitectura, Diseño/UX, Ciberseguridad, QA o Ingeniería de Dominio) DEBE cumplir estas reglas invariantes:

## 1. Prohibición Absoluta de IA en la Aplicación Final
- La aplicación en ejecución **NO debe usar IA, LLMs, modelos locales o remotos, embeddings, APIs generativas ni servicios de inferencia** en ninguna fase ni como función experimental.
- Prohibido agregar SDKs, claves, endpoints o dependencias de IA al código del producto.
- Toda herramienta debe operar mediante algoritmos deterministas, parsers, autómatas, reglas, plantillas explícitas y bibliotecas convencionales auditadas (con excepción explícita de CSPRNG `crypto.getRandomValues` / `crypto.randomUUID` para secretos y UUIDs).

## 2. Control Estricto de Fases y Alcance Comercial
- **Fase activa autorizada:** Fase 1 (MVP — 20 herramientas locales `F1-01` a `F1-20`).
- Prohibido habilitar herramientas de Fase 2 o Fase 3 sin completar, probar y documentar la Fase 1 y recibir autorización explícita del responsable.
- El producto se diseña con calidad comercial lista para monetización futura (arquitectura limpia, desacoplamiento total, observabilidad sin datos sensibles, seguridad de producción), pero **no se deben introducir pagos, suscripciones, cuentas, anuncios ni telemetría invasiva no aprobados** en el MVP.

## 3. Identidad Comercial 100% Desacoplada (White-Label Runtime)
- Prohibido fijar nombres comerciales, dominios, correos, logotipos o colores hexadecimales de marca en vistas Vue, lógica TypeScript, controladores C# o migraciones SQL.
- Toda identidad visual y textual de marca se consume en runtime desde `public/config/brand.json` validado con esquema y contraste WCAG AA, proyectado a variables CSS semánticas (`--color-primary`, `--color-surface`, `--color-background`, `--color-text`, etc.).

## 4. Privacidad desde el Diseño y Seguridad de Parsers
- Las herramientas locales (`execution: 'local'`) procesan 100% en el navegador. **Jamás transmiten entradas, archivos, consultas SQL, logs ni contraseñas al backend ni a terceros.**
- No almacenar entradas ni resultados en `localStorage`, `sessionStorage`, URLs, logs ni PostgreSQL. Localmente solo se guardan preferencias de tema/idioma e IDs/fechas de favoritos y recientes.
- Prohibido `eval`, `new Function`, `v-html` sin sanitización estricta, resolución de DTD/entidades externas XML (XXE), ejecución de macros/fórmulas Excel y generación de `UPDATE` sin `WHERE`.
- Aislar expresiones regulares del usuario en Web Worker con timeout y cancelación (anti-ReDoS). Mitigar CSV/Excel Formula Injection (`=`, `+`, `-`, `@`, `\t`, `\r`). Aplicar límites explícitos de bytes y filas antes y durante el parseo.

## 5. Calidad Verificable y Gobernanza Multi-Agente
- Ninguna herramienta se marca como completada si solo tiene interfaz o datos simulados.
- No declarar pruebas ejecutadas si no se corrieron realmente con salida verificable.
- Mantener actualizados `docs/PROGRESO.md` y `PROGRESO.md` con estado real y evidencia de pruebas.
- Antes de cerrar una entrega o fase, validar con las disciplinas de **Diseño/UX & Accesibilidad**, **Ciberseguridad & Privacidad** y **QA Automatizado**.
