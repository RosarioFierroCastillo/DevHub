# ADR 0009: Nombre Toolix, portada por categorías, editor de PDF y audio

- **Estado:** Propuesto (pendiente de revisión del responsable)
- **Fecha:** 2026-12-24

## Contexto
`Gus05Aguilar` pidió sumar las funciones de su proyecto anterior (Web Total), cambiar el nombre a Toolix y tener una portada con tarjetas de colores. Estas herramientas no están en la especificación original. Quitar el fondo de imágenes y descargar videos quedaron fuera por decisión suya.

## Decisión
1. **Nombre.** Toolix está en `brand.json`, con logotipo e ícono nuevos. No se ha revisado si el nombre está registrado o si el dominio está libre.
2. **Portada.** Categorías nuevas: PDF, Imágenes y Audio. Cada categoría tiene un color en `theme.categories` de `brand.json`. Se exige contraste de 4.5:1 con texto blanco; si no lo cumple, se usa el color predeterminado y se avisa.
3. **Lista de funciones.** `src/tools/highlights.ts` guarda las 3 o 4 frases de cada tarjeta. Una herramienta nueva sin lista o sin ícono hace fallar las pruebas.
4. **Audio (`F2-29`, `F2-30`).** Web Total usaba FFmpeg en un servidor. Aquí todo ocurre en el navegador. Los códecs MP3 y FLAC son JavaScript porque la política de seguridad no permite WebAssembly. FLAC usa un codificador propio, sin pérdida.
5. **Editor de PDF (`F2-28`).** `pdf.js` muestra las páginas y `pdf-lib` guarda los cambios. `pdf.js` se usa sin WebAssembly, con sus decodificadores alternativos en JavaScript.
6. **CSP.** Se agregó `media-src 'self' blob:` para reproducir archivos locales.

| Paquete | Uso | Licencia |
|---|---|---|
| `pdfjs-dist` | Mostrar PDF | Apache-2.0 |
| `mediabunny` | Leer video y audio, crear M4A | MPL-2.0 |
| `@breezystack/lamejs` | Crear MP3 | LGPL-3.0 |

`lamejs` se carga como archivo aparte y sin modificar. Si el sitio se vende o se distribuye, el responsable debe revisar las obligaciones de la LGPL.

## Límites conocidos
- No se leen AVI, WMV, WMA ni FLV. El audio AC-3, común en películas MKV, no se puede leer en Edge.
- M4A depende del equipo. En Windows con Edge llega a 192 kbps; si se pide más, se usa ese valor y se avisa.
- Convertir a MP3 o FLAC 10 minutos de audio tardó unos 45 segundos en el equipo de prueba. Conservar el formato original tarda unos segundos.
- El texto agregado a un PDF usa Helvetica: admite español, pero no emojis ni alfabetos no latinos. Se cambian por `?` con un aviso.
- «Tapar» no borra el contenido original.
- No se incluyen los mapas de caracteres para PDF antiguos en chino, japonés o coreano sin fuentes incrustadas.
- La copia sin conexión de toda la aplicación pesa unos 11 MB sin comprimir (medido con las herramientas del ADR 0010 incluidas).
