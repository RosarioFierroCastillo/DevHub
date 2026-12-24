# ADR 0006: Herramientas declarativas, dependencias nuevas y uso sin conexión

- **Estado:** Propuesto (pendiente de revisión del responsable)
- **Fecha:** 2026-12-24

## Contexto
Las Fases 2 y 3 agregan 65 pantallas locales. Escribir una vista completa para cada una repetiría formularios, errores, copia, descarga y accesibilidad.

## Decisión
1. **Definición declarativa.** Cada herramienta describe sus campos, su ejemplo y su función en `index.ts` con `defineSchemaTool`. Una sola vista (`SchemaToolView.vue`) dibuja el formulario y el resultado. La lógica queda en `engine.ts`, sin acceso a la página, y se carga al ejecutar. Solo `F2-27` y `F3-11` tienen vista propia.
2. **HTML generado** (Markdown y diagramas) se muestra únicamente en un `iframe` con `sandbox=""`, que no ejecuta scripts. Los textos se escapan o se limpian antes.
3. **Dependencias nuevas**, todas cargadas solo cuando se usan:

| Paquete | Uso | Licencia |
|---|---|---|
| `pdf-lib` | Unir, dividir y comprimir PDF | MIT |
| `terser`, `csso`, `css-tree`, `parse5` | Minificar JavaScript, CSS y HTML | BSD-2-Clause / MIT |
| `marked` | Markdown a HTML | MIT |
| `dompurify` | Limpiar el HTML de Markdown | MPL-2.0 o Apache-2.0 |

4. **Sin conexión.** Un *service worker* propio guarda los archivos de cada versión publicada. No guarda respuestas del API ni datos del usuario. Una versión nueva se ofrece con un aviso y se activa cuando el usuario acepta.
5. **Diagramas con acomodo propio.** No se incluye Mermaid en la página: se exporta su código fuente. Evita una dependencia grande que genera HTML activo.

## Consecuencias
- Agregar una herramienta sencilla requiere un motor, su prueba y una definición corta.
- `sw.js`, `manifest.webmanifest` y `config/brand.json` deben servirse sin caché permanente (configurado en `Caddyfile.web`).
- Los colores con transparencia de Tailwind usan `color-mix`; requiere navegadores de 2023 en adelante.
