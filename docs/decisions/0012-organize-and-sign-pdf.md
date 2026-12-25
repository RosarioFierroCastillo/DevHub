# ADR 0012: Organizar páginas y firmar PDF

- **Estado:** Propuesto (pendiente de revisión del responsable)
- **Fecha:** 2026-12-25

## Contexto
`Gus05Aguilar` pidió las dos herramientas de PDF de uso diario que faltaban: acomodar páginas viéndolas y poner una firma. No están en la especificación original.

## Decisión
1. **`F2-34` Organizar páginas.** Miniaturas que se arrastran, giran, borran y duplican, con varios PDF a la vez, hojas en blanco y deshacer. Con el dedo se arrastra desde un asa, para que la lista se pueda desplazar. Todo se puede hacer también con botones y teclado.
2. **Lo borrado sale del archivo.** `pdf-lib` copia todo lo que una página menciona, y los enlaces internos y los formularios mencionan otras páginas: las que se quitaban quedaban escondidas en el archivo nuevo. `copyPages` (`f2-18-pdf-tools/engine.ts`) corta esas referencias y rehace los enlaces entre páginas que sí se copian. También corrige Unir (`F2-18A`) y Dividir (`F2-18B`), que tenían ese problema.
3. **`F2-35` Firmar.** La firma se dibuja, se toma de una foto o se escribe. En la foto, el papel se quita comparando cada zona con el brillo del papel cercano, para que una sombra no salga como tinta. Son reglas fijas, sin IA.
4. **Base común.** El editor `F2-28` y la firma comparten `usePdfStage.ts` y los elementos sobre la hoja. La firma es un elemento `image`, que conserva su proporción.
5. **Privacidad.** Las firmas viven en memoria mientras la herramienta está abierta y no se guardan en el navegador.

## Límites conocidos
- Es una imagen de la firma, no una firma electrónica con certificado. La pantalla lo aclara.
- Firmar o reorganizar un PDF con firma digital invalida esa firma; se avisa.
- Al organizar, los formularios dejan de ser editables y se pierden los marcadores del PDF original.
- Hasta `1,000` páginas y `100 MiB` entre todos los archivos al organizar; `100 MiB` al firmar.
- La letra manuscrita del nombre depende de las fuentes de cada equipo.
