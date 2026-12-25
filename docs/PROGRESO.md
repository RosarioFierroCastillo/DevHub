# Registro de Progreso y Evidencia — Plataforma de Utilerías TI

**Fases activas en la web:** 1, 2 y 3 (97 herramientas locales).  
**Construidas y apagadas:** `F3-01` a `F3-04` (herramientas de red en servidor). Falta ensayar su aislamiento en Docker.  
**Autorización:** el 2026-12-24, `Gus05Aguilar` informó que el responsable y él autorizaron completar los pendientes. Falta que el responsable actualice la fase activa en `AGENTS.md`.  
**IA en producción:** Prohibida y verificada como ausente (`0` dependencias / `0` endpoints de IA).

---

## 1. Resumen Ejecutivo por Bloques (Fase 1)

| Bloque | Alcance | Estado | Evidencia Verificable |
|---|---|---|---|
| **Pre-Implementación** | Análisis de especificación, estructura, ADRs (`0001`–`0005`), gobernanza multi-agente (`AGENTS.md`, skills, charter) y plan modular (`docs/architecture/PLAN_FASE_1.md`) | Completado | Documentación verificada en `docs/` y `.agents/` |
| **F1-A** | Base frontend Vue 3 + TS + Tailwind tokens, `brand.json` runtime + WCAG AA, i18n (`es-MX`/`en`), catálogo, API .NET 8 + EF Core PostgreSQL, Docker Compose + Caddy + CI | Completado | `npm audit` (`0` vulnerabilidades), `dotnet test -c Release` (`7/7` aprobadas), migración Npgsql `InitialPlatformSchema` |
| **F1-B** | Utilerías `F1-01` a `F1-04`, `F1-07`, `F1-11` a `F1-16` + Web Worker Regex y suites Vitest | Completado | Motores puros, vistas bilingües y suites unitarias aprobadas |
| **F1-C** | Importador tabular/XLSX/XML seguro compartido + utilerías `F1-05`, `F1-06`, `F1-08` a `F1-10`, `F1-17` a `F1-20` + suites Vitest | Completado | `22/22` archivos Vitest (`110/110` pruebas unitarias aprobadas), `eslint` (`0` errores), `vue-tsc` (`0` errores), `vite build` exitoso con Monaco lazy-chunk |
| **F1-D** | Verificación estática de marca/seguridad (`0` hex hardcodeados, `0` eval/v-html/IA), pruebas E2E Playwright (`4/4` suites extremo a extremo sobre las 20 rutas) y documentación operativa (`README.md`, `docs/deployment.md`, `docs/security.md`, `docs/testing.md`) | Completado (Pendiente autorización de cierre / auditoría multi-agente opcional) | `playwright test` (`4/4` aprobadas: catálogo+i18n+Ctrl+K, hot-swap `brand.json`, `0` fugas de red/localStorage y recorrido completo `F1-01`..`F1-20`) |

---

## 2. Matriz de Cobertura de Herramientas — Fase 1 (MVP)

| ID | Herramienta | Ruta (`/herramientas/:slug`) | Modo | Motor Puro | Vista + i18n (`es-MX`/`en`) | Pruebas Unitarias (`Vitest`) | Estado |
|---|---|---|---|---|---|---|---|
| `F1-01` | Generador de IN SQL | `/herramientas/generador-in-sql` | Local | `engine.ts` | `F101View.vue` | `8/8` aprobadas | Completado |
| `F1-02` | Comparador de listas | `/herramientas/comparador-listas` | Local | `engine.ts` | `F102View.vue` | `4/4` aprobadas | Completado |
| `F1-03` | Eliminar duplicados | `/herramientas/eliminar-duplicados` | Local | `engine.ts` | `F103View.vue` | `4/4` aprobadas | Completado |
| `F1-04` | Comparador de textos | `/herramientas/comparador-textos` | Local | `engine.ts` | `F104View.vue` | `3/3` aprobadas | Completado |
| `F1-05` | Excel/CSV a INSERT SQL | `/herramientas/excel-csv-a-insert-sql` | Local | `engine.ts` | `F105View.vue` | `5/5` aprobadas | Completado |
| `F1-06` | Excel/CSV a UPDATE SQL | `/herramientas/excel-csv-a-update-sql` | Local | `engine.ts` | `F106View.vue` | `2/2` aprobadas | Completado |
| `F1-07` | JSON Formatter | `/herramientas/json-formatter` | Local | `engine.ts` | `F107View.vue` | `10/10` aprobadas | Completado |
| `F1-08` | JSON a clases C# | `/herramientas/json-a-clases-csharp` | Local | `engine.ts` | `F108View.vue` | `9/9` aprobadas | Completado |
| `F1-09` | Formateador SQL | `/herramientas/formateador-sql` | Local | `engine.ts` | `F109View.vue` | `3/3` aprobadas | Completado |
| `F1-10` | XML Formatter | `/herramientas/xml-formatter` | Local | `engine.ts` | `F110View.vue` | `2/2` aprobadas | Completado |
| `F1-11` | Base64 | `/herramientas/base64` | Local | `engine.ts` | `F111View.vue` | `7/7` aprobadas | Completado |
| `F1-12` | Calculadora de procesamiento | `/herramientas/calculadora-procesamiento` | Local | `engine.ts` | `F112View.vue` | `3/3` aprobadas | Completado |
| `F1-13` | Generador de GUID | `/herramientas/generador-guid` | Local | `engine.ts` | `F113View.vue` | `8/8` aprobadas | Completado |
| `F1-14` | Generador de contraseñas | `/herramientas/generador-contrasenas` | Local | `engine.ts` | `F114View.vue` | `9/9` aprobadas | Completado |
| `F1-15` | Conversor UTC/zonas horarias | `/herramientas/conversor-utc-zonas` | Local | `engine.ts` | `F115View.vue` | `8/8` aprobadas | Completado |
| `F1-16` | Probador Regex | `/herramientas/probador-regex` | Local | `engine.ts` + `regex.worker.ts` | `F116View.vue` | `3/3` aprobadas | Completado |
| `F1-17` | Comparador de tablas | `/herramientas/comparador-tablas` | Local | `engine.ts` | `F117View.vue` | `1/1` aprobada | Completado |
| `F1-18` | Generador de comandos | `/herramientas/generador-comandos` | Local | `engine.ts` | `F118View.vue` | `7/7` aprobadas | Completado |
| `F1-19` | Analizador de logs | `/herramientas/analizador-logs` | Local | `engine.ts` | `F119View.vue` | `2/2` aprobadas | Completado |
| `F1-20` | Reparador de CSV | `/herramientas/reparador-csv` | Local | `engine.ts` | `F120View.vue` | `2/2` aprobadas | Completado |

**Pruebas unitarias transversales adicionales:**
- `tests/unit/brand-and-core.spec.ts`: `6/6` aprobadas (esquema `brand.json`, contraste WCAG AA, sanitización XSS/Formula Injection, privacidad en `localStorage`).
- `tests/unit/xml-and-tabular.spec.ts`: `4/4` aprobadas (anti-XXE XML, contenido mixto, lector `.xlsx` multi-hoja seguro, dialectos SQL).
- **Total Vitest:** `22` suites, `110/110` pruebas aprobadas.
- **Total Backend xUnit (`Platform.Api.Tests`):** `7/7` pruebas aprobadas en configuración `Release` (`TreatWarningsAsErrors=true`).

---

## 3. Fases 2 y 3 (rama `fase-2-y-3`)

### 3.1 Evidencia del 2026-12-24 (Windows 11, Node 26, Microsoft Edge)

| Comprobación | Resultado |
|---|---|
| `npm run lint` | `0` errores |
| `npm run typecheck` | `0` errores |
| `npm run test:run` | `64` archivos, `474` pruebas aprobadas |
| `npm run build` | Correcto. Carga inicial de unos 0.4 MB (antes unos 5.6 MB) |
| `npm run test:e2e` (con `PW_CHANNEL=msedge`) | `24/24` aprobadas. Todas las herramientas locales de Fases 2 y 3 en español e inglés, con la política CSP de producción y sin peticiones externas |
| `dotnet test -c Release` (SDK 8.0.428) | `148/148` aprobadas, `0` advertencias |
| `dotnet list package --vulnerable --include-transitive` | API sin avisos. En el proyecto de pruebas, `SQLitePCLRaw.lib.e_sqlite3` 2.1.6 (indirecto) tiene un aviso alto; no forma parte del programa publicado |
| Consultas reales `F3-01` a `F3-04` desde la página | DNS, redirección a HTTPS, certificado válido, vencido y autofirmado correctos. `localtest.me`, un dominio público que apunta a `127.0.0.1`, quedó bloqueado |
| `npm audit` | **2 avisos altos** en `jsdom`/`parse5`, solo de desarrollo. El CI usa `--audit-level=moderate`, así que fallará hasta actualizar `jsdom` |

### 3.2 No ejecutado

- **API .NET en Linux:** las pruebas corrieron en Windows; en Linux las ejecuta el CI. El API principal sigue limitado a la Fase 1 y su lista `/api/v1/tools` solo incluye esas 20 herramientas. La página no depende de ella.
- **Docker, PostgreSQL y VPS:** sin ensayo. Incluye los cambios de caché en `Caddyfile.web`, el servicio `network-tools`, su cortafuegos (solo se revisaron las reglas que genera, sin aplicarlas) y la biblioteca ICU agregada al `Dockerfile` del API.
- **Chrome, Firefox, Safari y celulares:** no se probaron en esta entrega.
- **Revisión independiente** del cifrado (`F3-08`, ADR 0007), de las herramientas de red (ADR 0008) y de accesibilidad.

### 3.3 `F3-01` a `F3-04`: construidas y apagadas

El programa y sus pruebas de ataque están terminados: direcciones internas en todas sus notaciones, DNS que cambia de respuesta, redirecciones a destinos prohibidos, límites, certificados inválidos y privacidad del registro. Diseño en el [ADR 0008](decisions/0008-isolated-network-tools.md).

La especificación (8.1) también exige aislamiento de red, y eso solo se puede comprobar en un servidor con Docker. Hasta entonces no aparecen en el catálogo. Pasos para ensayarlas y activarlas en [`deployment.md`](deployment.md), sección 7.

### 3.4 Correcciones a la Fase 1

- Los colores con transparencia no se aplicaban: la barra superior se veía encimada con el contenido y las diferencias no tenían fondo.
- El editor Monaco se descargaba al abrir cualquier página; ahora solo cuando se usa.
- La imagen Docker del API no incluía ICU, que el proyecto exige (`InvariantGlobalization=false`); es probable que el contenedor no arrancara. Se agregó `icu-libs`, sin ensayar.

### 3.5 Matriz de Fase 2

| ID | Herramienta | Ruta | Código y prueba (`apps/web/src/tools/`) | Estado |
|---|---|---|---|---|
| `F2-01` | Comparador de estructuras SQL | `/herramientas/comparador-estructuras-sql` | `f2-01-sql-structure-diff/` | Completado |
| `F2-02` | Generador de tablas temporales | `/herramientas/generador-tablas-temporales` | `f2-02-temp-tables/` | Completado |
| `F2-03A` | Fechas SQL | `/herramientas/fechas-sql` | `f2-03-sql-dates-where/` | Completado |
| `F2-03B` | Generador de WHERE | `/herramientas/generador-where` | `f2-03-sql-dates-where/` | Completado |
| `F2-04` | JSON a SQL | `/herramientas/json-a-sql` | `f2-04-json-to-sql/` | Completado |
| `F2-05A` | Ordenar líneas | `/herramientas/ordenar-lineas` | `f2-05-text-operations/` | Completado |
| `F2-05B` | Concatenar líneas | `/herramientas/concatenar-lineas` | `f2-05-text-operations/` | Completado |
| `F2-05C` | Separar texto | `/herramientas/separar-texto` | `f2-05-text-operations/` | Completado |
| `F2-05D` | Limpiar texto | `/herramientas/limpiar-texto` | `f2-05-text-operations/` | Completado |
| `F2-06A` | Extractor de datos en texto | `/herramientas/extractor-patrones` | `f2-06-text-patterns/` | Completado |
| `F2-06B` | Reemplazo múltiple | `/herramientas/reemplazo-multiple` | `f2-06-text-patterns/` | Completado |
| `F2-06C` | Contador de texto | `/herramientas/contador-texto` | `f2-06-text-patterns/` | Completado |
| `F2-07A` | Conversor de nomenclaturas | `/herramientas/conversor-nomenclaturas` | `f2-07-naming-sequences/` | Completado |
| `F2-07B` | Generador de consecutivos | `/herramientas/generador-consecutivos` | `f2-07-naming-sequences/` | Completado |
| `F2-08A` | Visor JSON | `/herramientas/json-viewer` | `f2-08-json-viewer-xml/` | Completado |
| `F2-08B` | Conversor JSON y XML | `/herramientas/conversor-json-xml` | `f2-08-json-viewer-xml/` | Completado |
| `F2-09A` | JSON a Excel | `/herramientas/json-a-excel` | `f2-09-excel-export/` | Completado |
| `F2-09B` | CSV a Excel | `/herramientas/csv-a-excel` | `f2-09-excel-export/` | Completado |
| `F2-10A` | JSON a Java y TypeScript | `/herramientas/json-a-java-typescript` | `f2-10-model-generators/` | Completado |
| `F2-10B` | Generador de modelos desde tablas | `/herramientas/generador-modelos` | `f2-10-model-generators/` | Completado |
| `F2-11` | Generador de datos ficticios | `/herramientas/datos-ficticios` | `f2-11-mock-data/` | Completado |
| `F2-12` | Decodificador JWT | `/herramientas/jwt-decoder` | `f2-12-jwt-decoder/` | Completado |
| `F2-13` | Generador de expresiones cron | `/herramientas/cron-builder` | `f2-13-cron-builder/` | Completado |
| `F2-14A` | Escapador de cadenas | `/herramientas/escapador-cadenas` | `f2-14-escape-minify/` | Completado |
| `F2-14B` | Minificador de código | `/herramientas/minificador` | `f2-14-escape-minify/` | Completado |
| `F2-15` | Generador cURL | `/herramientas/generador-curl` | `f2-15-curl-generator/` | Completado |
| `F2-16A` | Calculadora de subredes | `/herramientas/calculadora-subredes` | `f2-16-network-local/` | Completado |
| `F2-16B` | Conversor de direcciones MAC | `/herramientas/conversor-mac` | `f2-16-network-local/` | Completado |
| `F2-16C` | Diccionario de puertos | `/herramientas/diccionario-puertos` | `f2-16-network-local/` | Completado |
| `F2-17A` | Diccionario de códigos HTTP | `/herramientas/diccionario-http` | `f2-17-http-commands/` | Completado |
| `F2-17B` | Comandos ampliados de Windows | `/herramientas/comandos-ampliados` | `f2-17-http-commands/` | Completado |
| `F2-18A` | Unir PDF | `/herramientas/unir-pdf` | `f2-18-pdf-tools/` | Completado |
| `F2-18B` | Dividir PDF | `/herramientas/dividir-pdf` | `f2-18-pdf-tools/` | Completado |
| `F2-18C` | Imagen a PDF | `/herramientas/imagen-a-pdf` | `f2-18-pdf-tools/` | Completado |
| `F2-19` | Conversor y compresor de imágenes | `/herramientas/conversor-imagenes` | `f2-19-image-converter/` | Completado |
| `F2-20A` | Renombrador masivo | `/herramientas/renombrador-masivo` | `f2-20-file-utilities/` | Completado |
| `F2-20B` | Comparador de archivos | `/herramientas/comparar-archivos` | `f2-20-file-utilities/` | Completado |
| `F2-20C` | Visor de metadatos | `/herramientas/metadatos-archivos` | `f2-20-file-utilities/` | Completado |
| `F2-21` | Hash e integridad de archivos | `/herramientas/hash-archivos` | `f2-21-file-hash/` | Completado |
| `F2-22A` | Evaluador de contraseñas | `/herramientas/evaluador-contrasenas` | `f2-22-password-keys/` | Completado |
| `F2-22B` | Generador de claves | `/herramientas/generador-claves` | `f2-22-password-keys/` | Completado |
| `F2-23` | Calculadora de transferencia | `/herramientas/calculadora-transferencia` | `f2-23-transfer-calculator/` | Completado |
| `F2-24` | Calculadora de almacenamiento y respaldos | `/herramientas/calculadora-almacenamiento` | `f2-24-storage-calculator/` | Completado |
| `F2-25A` | Calculadora de SLA | `/herramientas/calculadora-sla` | `f2-25-date-calculators/` | Completado |
| `F2-25B` | Fechas y días hábiles | `/herramientas/dias-habiles` | `f2-25-date-calculators/` | Completado |
| `F2-25C` | Unix Timestamp | `/herramientas/unix-timestamp` | `f2-25-date-calculators/` | Completado |
| `F2-25D` | Calculadora de intervalos | `/herramientas/calculadora-intervalos` | `f2-25-date-calculators/` | Completado |
| `F2-26` | Concurrencia avanzada | `/herramientas/concurrencia-avanzada` | `f2-26-advanced-concurrency/` | Completado |
| `F2-27` | App y uso sin conexión | `/herramientas/app-sin-conexion` | `f2-27-offline-app/` | Completado |
| `F2-28` | Editar PDF | `/herramientas/editar-pdf` | `f2-28-pdf-editor/` | Completado (agregada) |
| `F2-29` | Extraer audio de un video | `/herramientas/extraer-audio` | `f2-29-audio-extract/`, `core/media/` | Completado (agregada) |
| `F2-30` | Unir audios | `/herramientas/unir-audios` | `f2-30-audio-merge/`, `core/media/` | Completado (agregada) |
| `F2-31A` | PDF a Word | `/herramientas/pdf-a-word` | `f2-31-pdf-to-office/`, `core/pdf/` | Completado (agregada) |
| `F2-31B` | PDF a Excel | `/herramientas/pdf-a-excel` | `f2-31-pdf-to-office/`, `core/pdf/` | Completado (agregada) |
| `F2-31C` | PDF a PowerPoint | `/herramientas/pdf-a-powerpoint` | `f2-31-pdf-to-office/`, `core/pdf/` | Completado (agregada) |
| `F2-31D` | PDF a imágenes | `/herramientas/pdf-a-imagenes` | `f2-31-pdf-to-office/`, `core/pdf/` | Completado (agregada) |
| `F2-31E` | PDF a texto | `/herramientas/pdf-a-texto` | `f2-31-pdf-to-office/`, `core/pdf/` | Completado (agregada) |
| `F2-32A` | Word a PDF | `/herramientas/word-a-pdf` | `f2-32-office-to-pdf/`, `core/office/` | Completado (agregada) |
| `F2-32B` | Excel a PDF | `/herramientas/excel-a-pdf` | `f2-32-office-to-pdf/`, `core/office/` | Completado (agregada) |
| `F2-32C` | PowerPoint a PDF | `/herramientas/powerpoint-a-pdf` | `f2-32-office-to-pdf/`, `core/office/` | Completado (agregada) |
| `F2-32D` | Texto, Markdown o HTML a PDF | `/herramientas/texto-a-pdf` | `f2-32-office-to-pdf/`, `core/office/` | Completado (agregada) |
| `F2-33A` | PDF a Base64 | `/herramientas/pdf-a-base64` | `f2-33-pdf-base64/` | Completado (agregada) |
| `F2-33B` | Base64 a PDF | `/herramientas/base64-a-pdf` | `f2-33-pdf-base64/`, `components/pdf/` | Completado (agregada) |
| `F2-34` | Organizar páginas de PDF | `/herramientas/organizar-pdf` | `f2-34-pdf-pages/` | Completado (agregada) |
| `F2-35` | Firmar PDF | `/herramientas/firmar-pdf` | `f2-35-pdf-sign/`, `f2-28-pdf-editor/` | Completado (agregada) |
| `F2-36A` | Crear código QR | `/herramientas/crear-qr` | `f2-36-qr/` | Completado (agregada) |
| `F2-36B` | Leer código QR | `/herramientas/leer-qr` | `f2-36-qr/` | Completado (agregada) |
| `F2-37A` | Marca de agua en PDF | `/herramientas/marca-de-agua-pdf` | `f2-37-pdf-marks/` | Completado (agregada) |
| `F2-37B` | Numerar páginas de PDF | `/herramientas/numerar-pdf` | `f2-37-pdf-marks/` | Completado (agregada) |
| `F2-37C` | Contraseña en PDF | `/herramientas/contrasena-pdf` | `f2-37-pdf-marks/` | Completado (agregada) |
| `F2-38` | Facturas XML a Excel | `/herramientas/facturas-xml-a-excel` | `f2-38-cfdi/` | Completado (agregada) |
| `F2-39A` | Calculadora de IVA | `/herramientas/calculadora-iva` | `f2-39-daily-math/` | Completado (agregada) |
| `F2-39B` | Porcentajes y descuentos | `/herramientas/porcentajes-descuentos` | `f2-39-daily-math/` | Completado (agregada) |
| `F2-39C` | Cantidad en letra | `/herramientas/cantidad-en-letra` | `f2-39-daily-math/` | Completado (agregada) |

### 3.6 Matriz de Fase 3

| ID | Herramienta | Ruta | Código y prueba (`apps/web/src/tools/`) | Estado |
|---|---|---|---|---|
| `F3-05` | Analizador de certificados | `/herramientas/analizador-certificados` | `f3-05-certificates/` | Completado |
| `F3-06` | Compresor de PDF | `/herramientas/compresor-pdf` | `f3-06-pdf-compressor/` | Completado |
| `F3-07A` | Anonimizador de datos | `/herramientas/anonimizador` | `f3-07-anonymizer/` | Completado |
| `F3-07B` | Limpiador de logs | `/herramientas/limpiador-logs` | `f3-07-anonymizer/` | Completado |
| `F3-08` | Cifrador de archivos | `/herramientas/cifrador-archivos` | `f3-08-file-encryption/` | Completado |
| `F3-09` | Analizador de errores | `/herramientas/analizador-errores` | `f3-09-error-analyzer/` | Completado |
| `F3-10` | Constructor de comandos | `/herramientas/constructor-comandos` | `f3-10-command-builder/` | Completado |
| `F3-11` | Flujos de utilerías | `/herramientas/flujos` | `f3-11-workflows/` | Completado |
| `F3-12` | Detector de formato | `/herramientas/detector-formato` | `f3-12-format-detector/` | Completado |
| `F3-13` | Casos de prueba y criterios de aceptación | `/herramientas/casos-prueba` | `f3-13-test-cases/` | Completado |
| `F3-14` | Historias, incidentes y notas de versión | `/herramientas/plantillas-documentos` | `f3-14-document-templates/` | Completado |
| `F3-15` | Comparador de documentos | `/herramientas/comparador-documentos` | `f3-15-document-compare/` | Completado |
| `F3-16A` | Matriz de priorización | `/herramientas/matriz-priorizacion` | `f3-16-prioritization/` | Completado |
| `F3-16B` | Listas de verificación | `/herramientas/listas-verificacion` | `f3-16-prioritization/` | Completado |
| `F3-17A` | Editor Markdown | `/herramientas/editor-markdown` | `f3-17-markdown-diagrams/` | Completado |
| `F3-17B` | Generador de diagramas | `/herramientas/generador-diagramas` | `f3-17-markdown-diagrams/` | Completado |
| `F3-01` | Mi IP pública | `/herramientas/ip-publica` | `f3-01-public-ip/`, `network/` | Construida, apagada |
| `F3-02` | Consulta DNS | `/herramientas/consulta-dns` | `f3-02-dns-lookup/`, `network/` | Construida, apagada |
| `F3-03` | Verificador de sitios | `/herramientas/verificador-sitios` | `f3-03-site-checker/`, `network/` | Construida, apagada |
| `F3-04` | Verificador TLS/SSL | `/herramientas/verificador-tls` | `f3-04-tls-checker/`, `network/` | Construida, apagada |

---

### 3.7 Toolix: nombre, portada, PDF y audio (rama `toolix`, 2026-12-24)

Cambios pedidos por `Gus05Aguilar`, fuera de la especificación original. Detalle en el [ADR 0009](decisions/0009-toolix-media-and-pdf-editor.md).

| Revisión (Windows 11, Node 26, Microsoft Edge) | Resultado |
|---|---|
| `npm run lint`, `npm run typecheck`, `npm run build` | Sin errores |
| `npm run test:run` | `67` archivos, `505` pruebas aprobadas |
| `npm run test:e2e` (con `PW_CHANNEL=msedge`) | `32/32` aprobadas |
| Audio con archivos creados con FFmpeg | MP4, MOV, MKV, WebM y TS se convirtieron a MP3, M4A, WAV y FLAC. WAV y FLAC conservaron cada muestra del original (mismo MD5) |
| PDF editado | Abierto en el lector de Edge, con y sin formulario fijo |
| `npm audit` | Los mismos 2 avisos altos en `jsdom` (solo desarrollo) |

**No probado:** Chrome, Firefox, Safari y celulares reales; lectores de pantalla; imágenes JBIG2 dentro de un PDF; disponibilidad legal del nombre Toolix.

### 3.8 Conversiones de PDF y Office (rama `toolix`, 2026-12-24)

Nueve herramientas pedidas por `Gus05Aguilar`, fuera de la especificación original. Detalle y límites en el [ADR 0010](decisions/0010-document-conversions.md).

| Revisión (Windows 11, Node 26, Microsoft Edge) | Resultado |
|---|---|
| `npm run lint`, `npm run typecheck`, `npm run build` | Sin errores |
| `npm run test:run` | `69` archivos, `556` pruebas aprobadas |
| `npm run test:e2e` (con `PW_CHANNEL=msedge`) | `45/45` aprobadas |
| PDF a Word, Excel y PowerPoint | Los archivos se abrieron en Word, Excel y PowerPoint reales sin avisos de reparación. Se comparó a la vista con el original: factura, informe, artículo a dos columnas, reporte de ventas y presentación |
| Word a PDF | Un informe de 7 páginas y un contrato con elementos flotantes dieron el mismo número de páginas que Word |

**Diferencias vistas:** el reporte de ventas pasa de 7 a 8 páginas en Word, y el artículo, de 1 a 2.

**No probado:** Chrome, Firefox, Safari y celulares reales; archivos creados con LibreOffice o Google Docs; PDF escaneados con texto reconocido por otro programa.

### 3.9 Visor de PDF, Base64 y celular (rama `toolix`, 2026-12-24)

Pedido por `Gus05Aguilar`. Decisiones y límites en el [ADR 0011](decisions/0011-pdf-viewer-and-phones.md).

| Revisión (Windows 11, Node 26, Microsoft Edge) | Resultado |
|---|---|
| `npm run lint`, `npm run typecheck`, `npm run build` | Sin errores |
| `npm run test:run` | `71` archivos, `569` pruebas aprobadas |
| `npm run test:e2e` (con `PW_CHANNEL=msedge`) | `61/61` aprobadas |
| Las 103 herramientas y la portada con su ejemplo, a 320 y 768 px | Ninguna se sale de la pantalla; controles de 40px o más, salvo enlaces de texto |

**No probado:** celulares reales, Safari, Chrome y Firefox. El celular se simuló en Edge.

### 3.10 Organizar páginas y firmar PDF (rama `toolix`, 2026-12-25)

Pedido por `Gus05Aguilar`. Decisiones y límites en el [ADR 0012](decisions/0012-organize-and-sign-pdf.md).

| Revisión (Windows 11, Node 26, Microsoft Edge) | Resultado |
|---|---|
| `npm run lint`, `npm run typecheck`, `npm run build` | Sin errores |
| `npm run test:run` | `73` archivos, `583` pruebas aprobadas |
| `npm run test:e2e` (con `PW_CHANNEL=msedge`) | `69/69` aprobadas |
| Portada y las 5 herramientas de PDF que cambiaron, a 320, 390 y 768 px | Ninguna se sale de la pantalla |

**Corregido:** Unir y Dividir PDF podían dejar escondidas en el archivo nuevo las páginas que se quitaban, si el PDF tenía enlaces internos o formularios.

**No probado:** celulares reales, Safari, Chrome y Firefox. El toque y el celular se simularon en Edge.

### 3.11 QR, PDF, facturas y cálculos diarios (rama `toolix`, 2026-12-25)

Pedido por `Gus05Aguilar`. Decisiones y límites en el [ADR 0013](decisions/0013-daily-tools.md).

| Revisión (Windows 11, Node 26, Microsoft Edge) | Resultado |
|---|---|
| `npm run lint`, `npm run typecheck`, `npm run build` | Sin errores |
| `npm run test:run` | `78` archivos, `643` pruebas aprobadas |
| `npm run test:e2e` (con `PW_CHANNEL=msedge`) | `73/73` aprobadas |
| Portada, las 9 herramientas nuevas y 2 que usan la misma pantalla, a 320 y 768 px | Ninguna se sale de la pantalla |
| `npm audit --omit=dev` | `0` avisos |

**No probado:** facturas reales del SAT (solo ficticias), PDF protegidos con Adobe Acrobat, abrir el Excel en Microsoft Excel, celulares reales, Safari, Chrome y Firefox.

### 3.12 Anuncios de prueba y contenido (rama `toolix`, 2026-12-25)

Pedido por `Gus05Aguilar`. Decisiones y límites en el [ADR 0014](decisions/0014-ads-and-content.md).

| Revisión (Windows 11, Node 26, Microsoft Edge) | Resultado |
|---|---|
| `npm run lint`, `npm run typecheck`, `npm run build` | Sin errores |
| `npm run test:run` | `79` archivos, `650` pruebas aprobadas |
| `npm run test:e2e` (con `PW_CHANNEL=msedge`) | `79/79` aprobadas |
| Todas las páginas a 320 y 768 px | Ninguna se sale de la pantalla |

**No probado:** anuncios reales de Google (se simularon), la política CSP con `nonce`, el cambio de `Caddyfile.web` en un servidor, celulares reales, Safari, Chrome y Firefox.
**Pendiente:** correo de contacto, dominio y cuenta de AdSense.

---

## 4. Notas de Entorno Local vs. Staging/VPS (Fase 1)

- **Ejecutado y verificado localmente en esta estación (Windows, Node `v20.11.1`, .NET `8.0.202`):** `npm audit`, `npm run lint`, `npm run typecheck`, `npm run test:run`, `npm run build`, `dotnet build -c Release`, `dotnet test -c Release` y pruebas E2E con Chromium (`Playwright`).
- **Pendiente de ejecutar en servidor Linux VPS / CI con demonio Docker:** `docker compose up -d --build` y `TEST_POSTGRES_CONNECTION_STRING` contra instancia viva de `postgres:16.6-alpine` (en la estación actual no se encuentra instalado el binario `docker` ni un servicio local `postgres`, por lo que conforme a la regla de honestidad de la sección 0 de `ESPECIFICACION_PROYECTO.md`, quedan preparados y automatizados en `.github/workflows/ci.yml` e `infra/scripts/deploy.sh` para su ensayo en staging).
