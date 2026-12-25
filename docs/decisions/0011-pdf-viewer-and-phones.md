# ADR 0011: Visor de PDF, Base64 y uso en celular

- **Estado:** Propuesto (pendiente de revisión del responsable)
- **Fecha:** 2026-12-24

## Contexto
`Gus05Aguilar` pidió convertir entre PDF y Base64, ver el PDF en grande antes de descargarlo en todas las herramientas que entregan uno, y que la página funcione en celulares.

## Decisión
1. **Un solo visor, `src/components/pdf/PdfViewer.vue`.** `SchemaToolView` lo muestra siempre que el resultado incluya un PDF, así que las herramientas nuevas lo tienen sin hacer nada. Si los PDF van dentro de un ZIP, el motor los entrega también en `pdfs`.
2. **Dibujado con `pdf.js`, no con el visor del navegador.** La política CSP lo impide (`object-src 'none'`) y muchos celulares no muestran PDF dentro de una página. Solo se dibujan las páginas cercanas a la pantalla.
3. **Tamaño.** La hoja llena el ancho disponible; **Ampliar** usa toda la ventana. El editor `F2-28` tiene el mismo botón. Las herramientas de PDF usan hasta 110rem de ancho en pantallas grandes.
4. **Herramientas `F2-33A` y `F2-33B`.** Usan el motor de `F1-11`. `src/core/files/base64Text.ts` quita lo que suele rodear al código (prefijo `data:`, comillas, etiquetas) y reconoce el archivo por su contenido, no por lo que el prefijo declara.
5. **Celular.** Las reglas táctiles están en `main.css` bajo `pointer: coarse`: controles de 40px o más y letra de 16px en los campos, porque el iPhone acerca la página si es menor.

## Límites conocidos
- El visor no permite seleccionar texto ni buscar dentro del PDF.
- Un PDF con contraseña no se muestra, pero se puede descargar.
- El archivo de texto con el código admite `25 MiB`, que equivale a un PDF de unos `18 MiB`.
- Los textos de más de 200,000 caracteres se muestran recortados; copiar y descargar los incluyen completos.
