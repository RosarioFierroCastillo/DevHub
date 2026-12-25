# ADR 0010: Conversiones entre PDF, Office y texto

- **Estado:** Propuesto (pendiente de revisión del responsable)
- **Fecha:** 2026-12-24

## Contexto
`Gus05Aguilar` pidió convertir PDF a Word y agregar todas las conversiones posibles. Estas herramientas no están en la especificación original. Lo común es hacerlo en un servidor con LibreOffice, pero aquí los archivos no pueden salir del equipo.

## Decisión
1. **De PDF (`F2-31A` a `F2-31E`):** a Word, Excel, PowerPoint, imágenes y texto (TXT, Markdown o HTML).
2. **A PDF (`F2-32A` a `F2-32D`):** desde Word, Excel o CSV, PowerPoint, y texto, Markdown o HTML.
3. **Motores propios en TypeScript.** `src/core/pdf/` lee un PDF y reconoce párrafos, columnas, listas y tablas por su posición. `src/core/office/` lee y dibuja los formatos de Office. No se agregó ninguna dependencia: se usan `pdfjs-dist`, `pdf-lib`, `fflate`, `marked`, `parse5` y `papaparse`, que ya estaban.
4. **Sin IA.** El reconocimiento usa reglas fijas: el mismo archivo da siempre el mismo resultado.
5. **Letras.** Se usan las 14 fuentes estándar de PDF. Si el texto lleva otros alfabetos, se incrusta Liberation Sans, que ya se publica con `pdf.js` en el mismo sitio.
6. **Seguridad.** Los archivos de Office se abren con el lector XML estricto (sin DTD ni entidades), con límites de tamaño descomprimido. No se ejecutan macros ni fórmulas. Las imágenes de otros sitios no se descargan.

## Límites conocidos
- Un PDF no guarda párrafos ni tablas. La conversión a Word o Excel es una aproximación y puede cambiar el número de páginas.
- No hay reconocimiento de letras (OCR). Un PDF escaneado pasa a Word como imagen; a Excel o texto se rechaza con una explicación.
- De Office a PDF, las letras se cambian por equivalentes, las notas al pie salen juntas al final y no se convierten gráficas, SmartArt ni ecuaciones. Cuando falta algo, se avisa.
- No se leen los formatos antiguos `.doc`, `.xls` y `.ppt`, ni imágenes EMF, WMF o TIFF.
- No se escriben chino, japonés, coreano, árabe ni emojis: salen como `?` con un aviso.
