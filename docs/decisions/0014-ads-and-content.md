# ADR 0014: Anuncios y contenido para Google AdSense

- **Estado:** Aprobado por `Gus05Aguilar` en versión de prueba. Anuncios reales pendientes de cuenta y dominio.
- **Fecha:** 2026-12-25

## Contexto
Se pidió preparar la página para mostrar anuncios y cumplir lo que Google revisa: contenido propio, navegación clara, aviso de privacidad y anuncios que no se confundan con botones. Sustituye, para la publicidad, la restricción del MVP en `AGENTS.md`.

## Decisión
1. **Tres modos** en `ads.mode` de `brand.json`: `off`, `preview` (negocios inventados, sin conexión externa) y `live` (AdSense). Si `live` no tiene cuenta y espacios válidos, los anuncios se apagan.
2. **Cuatro lugares.** `home`: entre categorías, dos veces, y nunca durante una búsqueda. `sides`: a los lados de la portada, el derecho desde 1280 px y el izquierdo desde 1460 px, para conservar cuatro tarjetas por fila. Solo el derecho acompaña al bajar, y únicamente si cabe completo: Google [admite un solo anuncio fijo a la vez](https://support.google.com/adsense/answer/10734935) y no dos en espejo. `sidebar`: bajo el menú, solo en pantallas de 1024 px o más. `guide`: entre la explicación y las preguntas de cada herramienta. El tamaño está reservado desde el inicio para que nada se mueva.
3. **Sin anuncios** donde se manejan datos delicados (`AD_FREE_TOOLS` en `src/core/ads/ads.ts`): contraseñas, claves, tokens, firma, facturas, certificados, cifrado y anonimizador. Si el código de Google ya estaba cargado, al entrar a una de ellas la página se recarga por completo para quitarlo.
4. **Anuncios no personalizados** (`requestNonPersonalizedAds = 1`).
5. **Contenido propio.** Una guía por herramienta en `src/content/guides/`, en español e inglés, y las páginas Nosotros, Preguntas frecuentes, Contacto, Privacidad y Términos en `src/content/pages.ts`.
6. **Páginas ya escritas.** Al compilar se crea un HTML por herramienta con su título, descripción y textos (`src/seo/`), además de `robots.txt`. `sitemap.xml` necesita `brand.siteUrl`, y `ads.txt` necesita `ads.client`.

## Límites conocidos
- El código de un anuncio se ejecuta dentro de la página que lo muestra. Por eso no se carga en las herramientas delicadas; en las demás, la garantía de que no lee la pantalla depende de Google.
- Cumplir los requisitos no asegura la aprobación: la decide Google.
- Los textos legales no los ha revisado un abogado.
- Los HTML ya escritos están en español, el idioma predeterminado. El inglés se elige dentro de la página y no tiene direcciones propias.
