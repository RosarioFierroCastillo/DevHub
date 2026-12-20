---
name: security-privacy-audit
description: >-
  Ejecuta auditoría de ciberseguridad, privacidad local-first, endurecimiento de parsers,
  ausencia total de IA, cabeceras CSP/HTTP y configuración Docker/PostgreSQL.
---

# Auditoría de Ciberseguridad, Privacidad y Cero-IA

1. **Verificación Cero-IA y Cero Telemetría Terceros**
   - Auditar `package.json`, `.csproj`, Dockerfiles y código fuente para confirmar ausencia absoluta de SDKs de IA/LLM, claves de API generativas, analítica externa o carga de scripts/fuentes desde CDNs no autorizados.

2. **Privacidad Local-First**
   - Confirmar que ninguna herramienta con `execution: 'local'` invoque `fetch`, `XMLHttpRequest`, `WebSocket` o `sendBeacon`.
   - Confirmar que `localStorage` solo almacene versión de esquema, tema, idioma, IDs de favoritos e IDs+timestamps de recientes (jamás entradas, salidas, SQL, contraseñas o archivos).

3. **Seguridad de Parsers y Ejecución**
   - Prohibido `eval`, `new Function`, `setTimeout(string)` y `v-html` con entrada no sanitizada.
   - XML (`F1-10` y lector `.xlsx`): rechazar `<!DOCTYPE` y `<!ENTITY` (anti-XXE).
   - Archivos `.xlsx`/ZIP: validar tamaño comprimido, tamaño descomprimido acumulado y conteo de entradas antes de descomprimir (anti-ZIP Bomb); ignorar `<f>` (fórmulas) y macros.
   - Exportaciones CSV/TSV: neutralizar prefijos de Formula Injection (`=`, `+`, `-`, `@`, `\t`, `\r`) en modo seguro por defecto.
   - Regex (`F1-16`): ejecutar en Web Worker dedicado con timeout estricto (1000 ms por defecto) y terminación limpia del worker en caso de backtracking catastrófico (anti-ReDoS).
   - Criptografía (`F1-13`, `F1-14`): usar exclusivamente `crypto.getRandomValues` / `crypto.randomUUID` con rechazo de muestreo (rejection sampling) para eliminar sesgo de módulo.

4. **Infraestructura, API y PostgreSQL**
   - Contenedores sin root (`USER`), red interna aislada para PostgreSQL sin puertos expuestos en producción, cabeceras CSP/HSTS/X-Content-Type-Options/Frame-Options en Caddy, `ProblemDetails` sin stack traces y rol PostgreSQL sin `SUPERUSER`.
