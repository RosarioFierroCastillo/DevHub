# ADR 0013: QR, marcas y contraseña en PDF, facturas y cálculos diarios

- **Estado:** Propuesto (pendiente de revisión del responsable)
- **Fecha:** 2026-12-25

## Contexto
`Gus05Aguilar` pidió herramientas de uso diario para un público más amplio. No están en la especificación original.

## Decisión
1. **`F2-36` QR.** Se crean en PNG y SVG. El lector trabaja en un proceso aparte (`qr.worker.ts`), porque algunas fotos lo hacen tardar, y nunca abre el enlace. No usa la cámara: la política de permisos del sitio la bloquea.
2. **`F2-37` PDF.** Marca de agua y numeración se colocan según la página como se ve, girada o recortada.
3. **Contraseña.** Cifrado AES-256. `@cantoo/pdf-lib` solo se usa aquí y se corrigen tres defectos suyos en `password.ts`: textos que quedaban sin cifrar, textos con paréntesis que se dañaban al descifrar y pérdida del índice del archivo. Antes de entregar un PDF protegido, se vuelve a abrir con su contraseña. **Al actualizar esa biblioteca hay que correr `password.spec.ts`.**
4. **`F2-38` Facturas.** Lee CFDI 3.2, 3.3 y 4.0 con el lector XML estricto del proyecto, que rechaza entidades externas. Los textos se guardan como texto, nunca como fórmula.
5. **`F2-39` Cálculos.** El IVA y la cantidad en letra usan centavos enteros, sin errores de decimales.
6. **Pantalla común.** Si una herramienta entrega un archivo, ya no aparece un segundo botón que descargaba las cifras como texto.

| Dependencia | Uso | Licencia |
|---|---|---|
| `@cantoo/pdf-lib` | Poner y quitar contraseña | MIT |
| `qrcode-generator` | Crear QR | MIT |
| `jsqr` | Leer QR | Apache-2.0 |

## Límites conocidos
- Quitar la contraseña exige conocerla. No se intenta adivinar.
- Los permisos de imprimir y copiar dependen de que cada programa los respete.
- Los PDF/A no admiten contraseña y se rechazan.
- Las facturas no se consultan con el SAT: no se sabe si fueron canceladas. De la nómina solo se toma el total.
- Hasta `5,000` facturas por vez y `300 MiB` descomprimidos.
- Las tasas de retención (`10 %` y `1.25 %` de ISR, dos tercios del IVA) están fijas en `f2-39-daily-math/engine.ts`. Hay que revisarlas si cambia la ley.
