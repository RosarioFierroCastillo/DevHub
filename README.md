# Toolix

Aplicación web modular, determinista y autocontenida para resolver en segundos tareas técnicas recurrentes de desarrollo, bases de datos, soporte, infraestructura, QA y análisis de sistemas, **sin registro obligatorio, sin dependencia de redes empresariales y sin inteligencia artificial operativa**.

> **Documentos rectores:** [`ESPECIFICACION_PROYECTO.md`](ESPECIFICACION_PROYECTO.md) · [`docs/architecture/PLAN_FASE_1.md`](docs/architecture/PLAN_FASE_1.md) · [`docs/governance/MULTI_AGENT_CHARTER.md`](docs/governance/MULTI_AGENT_CHARTER.md) · [`docs/PROGRESO.md`](docs/PROGRESO.md)

---

## Principios Arquitectónicos

- **Cero IA en ejecución:** Todas las herramientas operan mediante algoritmos deterministas, autómatas, parsers estrictos, plantillas parametrizadas y bibliotecas convencionales auditadas (con excepción explícita de CSPRNG del sistema para secretos y UUID v4).
- **Privacidad Local-First:** Las 97 herramientas actuales procesan íntegramente en el navegador (`execution: 'local'`). Ningún texto, archivo, consulta SQL, log o contraseña se transmite al servidor ni se almacena en `localStorage` o PostgreSQL.
- **Identidad Comercial 100% Configurable (White-Label):** Nombre, eslogan, logotipos, enlaces legales, idiomas y paletas claro/oscuro se cargan en tiempo de ejecución desde `apps/web/public/config/brand.json` validado con esquema y contraste WCAG 2.1 AA. En Docker se monta como volumen de solo lectura (`:ro`) para cambiar marca sin recompilar.
- **Uso sin conexión:** Después de la primera visita, las herramientas funcionan sin internet y la página se puede instalar como aplicación (`F2-27`).
- **Persistencia Mínima en PostgreSQL:** El backend ASP.NET Core 8.0 LTS (`/api/v1`) y PostgreSQL 16 almacenan únicamente metadatos operativos no sensibles (`app_settings` y `tool_metadata`) y exponen sondas `/health/live` y `/health/ready`.

---

## Stack y Versiones Fijadas

| Capa | Tecnología |
|---|---|
| Frontend | Vue `3.5`, TypeScript `5.7` (`strict`), Vite `6`, Vue Router `4`, Pinia `2`, Tailwind CSS `3.4` (tokens CSS semánticos), Monaco Editor (bajo demanda) |
| Backend | ASP.NET Core `8.0` LTS, Entity Framework Core `8.0`, `Npgsql.EntityFrameworkCore.PostgreSQL` `8.0`, Problem Details (RFC 9457) |
| Base de datos | PostgreSQL `16-alpine` (rol sin privilegios administrativos, red interna aislada) |
| Proxy e Infraestructura | Docker Compose, contenedores no privilegiados (`non-root`), Caddy `2.8-alpine` (HTTPS automático y CSP estricta) |
| Calidad y Pruebas | ESLint `9`, `vue-tsc`, Vitest `4.1`, Playwright `1.50` (E2E + verificación de red), xUnit `.NET 8` |

---

## Catálogo de Fase 1 — MVP (20 Utilerías Locales)

| ID | Herramienta | Ruta directa | Categoría |
|---|---|---|---|
| `F1-01` | Generador de IN SQL | `/herramientas/generador-in-sql` | SQL y Bases de Datos |
| `F1-02` | Comparador de listas | `/herramientas/comparador-listas` | Listas, Tablas y CSV |
| `F1-03` | Eliminar duplicados | `/herramientas/eliminar-duplicados` | Listas, Tablas y CSV |
| `F1-04` | Comparador de textos | `/herramientas/comparador-textos` | Texto, Código y Formatos |
| `F1-05` | Excel/CSV a INSERT SQL | `/herramientas/excel-csv-a-insert-sql` | SQL y Bases de Datos |
| `F1-06` | Excel/CSV a UPDATE SQL | `/herramientas/excel-csv-a-update-sql` | SQL y Bases de Datos |
| `F1-07` | JSON Formatter | `/herramientas/json-formatter` | Texto, Código y Formatos |
| `F1-08` | JSON a clases C# | `/herramientas/json-a-clases-csharp` | Texto, Código y Formatos |
| `F1-09` | Formateador SQL | `/herramientas/formateador-sql` | SQL y Bases de Datos |
| `F1-10` | XML Formatter | `/herramientas/xml-formatter` | Texto, Código y Formatos |
| `F1-11` | Base64 | `/herramientas/base64` | Codificación y Seguridad |
| `F1-12` | Calculadora de procesamiento | `/herramientas/calculadora-procesamiento` | Tiempo y Calculadoras |
| `F1-13` | Generador de GUID | `/herramientas/generador-guid` | Codificación y Seguridad |
| `F1-14` | Generador de contraseñas | `/herramientas/generador-contrasenas` | Codificación y Seguridad |
| `F1-15` | Conversor UTC/zonas horarias | `/herramientas/conversor-utc-zonas` | Tiempo y Calculadoras |
| `F1-16` | Probador Regex | `/herramientas/probador-regex` | Texto, Código y Formatos |
| `F1-17` | Comparador de tablas | `/herramientas/comparador-tablas` | Listas, Tablas y CSV |
| `F1-18` | Generador de comandos | `/herramientas/generador-comandos` | Comandos y Diagnóstico |
| `F1-19` | Analizador de logs | `/herramientas/analizador-logs` | Comandos y Diagnóstico |
| `F1-20` | Reparador de CSV | `/herramientas/reparador-csv` | Listas, Tablas y CSV |


## Catálogo de Fase 2 (61 utilerías locales)

| ID | Herramienta | Ruta directa | Categoría |
|---|---|---|---|
| `F2-01` | Comparador de estructuras SQL | `/herramientas/comparador-estructuras-sql` | SQL y Bases de Datos |
| `F2-02` | Generador de tablas temporales | `/herramientas/generador-tablas-temporales` | SQL y Bases de Datos |
| `F2-03A` | Fechas SQL | `/herramientas/fechas-sql` | SQL y Bases de Datos |
| `F2-03B` | Generador de WHERE | `/herramientas/generador-where` | SQL y Bases de Datos |
| `F2-04` | JSON a SQL | `/herramientas/json-a-sql` | SQL y Bases de Datos |
| `F2-05A` | Ordenar líneas | `/herramientas/ordenar-lineas` | Texto, Código y Formatos |
| `F2-05B` | Concatenar líneas | `/herramientas/concatenar-lineas` | Texto, Código y Formatos |
| `F2-05C` | Separar texto | `/herramientas/separar-texto` | Texto, Código y Formatos |
| `F2-05D` | Limpiar texto | `/herramientas/limpiar-texto` | Texto, Código y Formatos |
| `F2-06A` | Extractor de datos en texto | `/herramientas/extractor-patrones` | Texto, Código y Formatos |
| `F2-06B` | Reemplazo múltiple | `/herramientas/reemplazo-multiple` | Texto, Código y Formatos |
| `F2-06C` | Contador de texto | `/herramientas/contador-texto` | Texto, Código y Formatos |
| `F2-07A` | Conversor de nomenclaturas | `/herramientas/conversor-nomenclaturas` | Texto, Código y Formatos |
| `F2-07B` | Generador de consecutivos | `/herramientas/generador-consecutivos` | Listas, Tablas y CSV |
| `F2-08A` | Visor JSON | `/herramientas/json-viewer` | Texto, Código y Formatos |
| `F2-08B` | Conversor JSON y XML | `/herramientas/conversor-json-xml` | Texto, Código y Formatos |
| `F2-09A` | JSON a Excel | `/herramientas/json-a-excel` | Listas, Tablas y CSV |
| `F2-09B` | CSV a Excel | `/herramientas/csv-a-excel` | Listas, Tablas y CSV |
| `F2-10A` | JSON a Java y TypeScript | `/herramientas/json-a-java-typescript` | Texto, Código y Formatos |
| `F2-10B` | Generador de modelos desde tablas | `/herramientas/generador-modelos` | Texto, Código y Formatos |
| `F2-11` | Generador de datos ficticios | `/herramientas/datos-ficticios` | Listas, Tablas y CSV |
| `F2-12` | Decodificador JWT | `/herramientas/jwt-decoder` | Codificación y Seguridad |
| `F2-13` | Generador de expresiones cron | `/herramientas/cron-builder` | Comandos y Diagnóstico |
| `F2-14A` | Escapador de cadenas | `/herramientas/escapador-cadenas` | Texto, Código y Formatos |
| `F2-14B` | Minificador de código | `/herramientas/minificador` | Texto, Código y Formatos |
| `F2-15` | Generador cURL | `/herramientas/generador-curl` | Comandos y Diagnóstico |
| `F2-16A` | Calculadora de subredes | `/herramientas/calculadora-subredes` | Comandos y Diagnóstico |
| `F2-16B` | Conversor de direcciones MAC | `/herramientas/conversor-mac` | Comandos y Diagnóstico |
| `F2-16C` | Diccionario de puertos | `/herramientas/diccionario-puertos` | Comandos y Diagnóstico |
| `F2-17A` | Diccionario de códigos HTTP | `/herramientas/diccionario-http` | Comandos y Diagnóstico |
| `F2-17B` | Comandos ampliados de Windows | `/herramientas/comandos-ampliados` | Comandos y Diagnóstico |
| `F2-18A` | Unir PDF | `/herramientas/unir-pdf` | PDF |
| `F2-18B` | Dividir PDF | `/herramientas/dividir-pdf` | PDF |
| `F2-18C` | Imagen a PDF | `/herramientas/imagen-a-pdf` | Imágenes |
| `F2-19` | Conversor y compresor de imágenes | `/herramientas/conversor-imagenes` | Imágenes |
| `F2-20A` | Renombrador masivo | `/herramientas/renombrador-masivo` | Comandos y Diagnóstico |
| `F2-20B` | Comparador de archivos | `/herramientas/comparar-archivos` | Comandos y Diagnóstico |
| `F2-20C` | Visor de metadatos | `/herramientas/metadatos-archivos` | Comandos y Diagnóstico |
| `F2-21` | Hash e integridad de archivos | `/herramientas/hash-archivos` | Codificación y Seguridad |
| `F2-22A` | Evaluador de contraseñas | `/herramientas/evaluador-contrasenas` | Codificación y Seguridad |
| `F2-22B` | Generador de claves | `/herramientas/generador-claves` | Codificación y Seguridad |
| `F2-23` | Calculadora de transferencia | `/herramientas/calculadora-transferencia` | Tiempo y Calculadoras |
| `F2-24` | Calculadora de almacenamiento y respaldos | `/herramientas/calculadora-almacenamiento` | Tiempo y Calculadoras |
| `F2-25A` | Calculadora de SLA | `/herramientas/calculadora-sla` | Tiempo y Calculadoras |
| `F2-25B` | Fechas y días hábiles | `/herramientas/dias-habiles` | Tiempo y Calculadoras |
| `F2-25C` | Unix Timestamp | `/herramientas/unix-timestamp` | Tiempo y Calculadoras |
| `F2-25D` | Calculadora de intervalos | `/herramientas/calculadora-intervalos` | Tiempo y Calculadoras |
| `F2-26` | Concurrencia avanzada | `/herramientas/concurrencia-avanzada` | Tiempo y Calculadoras |
| `F2-27` | App y uso sin conexión | `/herramientas/app-sin-conexion` | Comandos y Diagnóstico |
| `F2-28` | Editar PDF | `/herramientas/editar-pdf` | PDF |
| `F2-29` | Extraer audio de un video | `/herramientas/extraer-audio` | Audio |
| `F2-30` | Unir audios | `/herramientas/unir-audios` | Audio |
| `F2-31A` | PDF a Word | `/herramientas/pdf-a-word` | PDF |
| `F2-31B` | PDF a Excel | `/herramientas/pdf-a-excel` | PDF |
| `F2-31C` | PDF a PowerPoint | `/herramientas/pdf-a-powerpoint` | PDF |
| `F2-31D` | PDF a imágenes | `/herramientas/pdf-a-imagenes` | PDF |
| `F2-31E` | PDF a texto | `/herramientas/pdf-a-texto` | PDF |
| `F2-32A` | Word a PDF | `/herramientas/word-a-pdf` | PDF |
| `F2-32B` | Excel a PDF | `/herramientas/excel-a-pdf` | PDF |
| `F2-32C` | PowerPoint a PDF | `/herramientas/powerpoint-a-pdf` | PDF |
| `F2-32D` | Texto, Markdown o HTML a PDF | `/herramientas/texto-a-pdf` | PDF |
| `F2-33A` | PDF a Base64 | `/herramientas/pdf-a-base64` | PDF |
| `F2-33B` | Base64 a PDF | `/herramientas/base64-a-pdf` | PDF |
| `F2-34` | Organizar páginas de PDF | `/herramientas/organizar-pdf` | PDF |
| `F2-35` | Firmar PDF | `/herramientas/firmar-pdf` | PDF |
| `F2-36A` | Crear código QR | `/herramientas/crear-qr` | Imágenes |
| `F2-36B` | Leer código QR | `/herramientas/leer-qr` | Imágenes |
| `F2-37A` | Marca de agua en PDF | `/herramientas/marca-de-agua-pdf` | PDF |
| `F2-37B` | Numerar páginas de PDF | `/herramientas/numerar-pdf` | PDF |
| `F2-37C` | Contraseña en PDF | `/herramientas/contrasena-pdf` | PDF |
| `F2-38` | Facturas XML a Excel | `/herramientas/facturas-xml-a-excel` | Listas, Tablas y CSV |
| `F2-39A` | Calculadora de IVA | `/herramientas/calculadora-iva` | Tiempo y Calculadoras |
| `F2-39B` | Porcentajes y descuentos | `/herramientas/porcentajes-descuentos` | Tiempo y Calculadoras |
| `F2-39C` | Cantidad en letra | `/herramientas/cantidad-en-letra` | Tiempo y Calculadoras |

> `F2-28` a `F2-39` no están en la especificación original. Se agregaron a petición de `Gus05Aguilar` ([ADR 0009](docs/decisions/0009-toolix-media-and-pdf-editor.md), [ADR 0010](docs/decisions/0010-document-conversions.md), [ADR 0011](docs/decisions/0011-pdf-viewer-and-phones.md), [ADR 0012](docs/decisions/0012-organize-and-sign-pdf.md) y [ADR 0013](docs/decisions/0013-daily-tools.md)). Los anuncios y las guías se explican en el [ADR 0014](docs/decisions/0014-ads-and-content.md).

## Catálogo de Fase 3 (16 utilerías locales)

| ID | Herramienta | Ruta directa | Categoría |
|---|---|---|---|
| `F3-05` | Analizador de certificados | `/herramientas/analizador-certificados` | Codificación y Seguridad |
| `F3-06` | Compresor de PDF | `/herramientas/compresor-pdf` | PDF |
| `F3-07A` | Anonimizador de datos | `/herramientas/anonimizador` | Texto, Código y Formatos |
| `F3-07B` | Limpiador de logs | `/herramientas/limpiador-logs` | Comandos y Diagnóstico |
| `F3-08` | Cifrador de archivos | `/herramientas/cifrador-archivos` | Codificación y Seguridad |
| `F3-09` | Analizador de errores | `/herramientas/analizador-errores` | Comandos y Diagnóstico |
| `F3-10` | Constructor de comandos | `/herramientas/constructor-comandos` | Comandos y Diagnóstico |
| `F3-11` | Flujos de utilerías | `/herramientas/flujos` | Texto, Código y Formatos |
| `F3-12` | Detector de formato | `/herramientas/detector-formato` | Texto, Código y Formatos |
| `F3-13` | Casos de prueba y criterios de aceptación | `/herramientas/casos-prueba` | Texto, Código y Formatos |
| `F3-14` | Historias, incidentes y notas de versión | `/herramientas/plantillas-documentos` | Texto, Código y Formatos |
| `F3-15` | Comparador de documentos | `/herramientas/comparador-documentos` | Listas, Tablas y CSV |
| `F3-16A` | Matriz de priorización | `/herramientas/matriz-priorizacion` | Tiempo y Calculadoras |
| `F3-16B` | Listas de verificación | `/herramientas/listas-verificacion` | Texto, Código y Formatos |
| `F3-17A` | Editor Markdown | `/herramientas/editor-markdown` | Texto, Código y Formatos |
| `F3-17B` | Generador de diagramas | `/herramientas/generador-diagramas` | Texto, Código y Formatos |

> `F3-01` a `F3-04` (IP pública, DNS, verificador de sitios y TLS) necesitan un servicio aislado en el servidor. Están construidas y **apagadas**. Para activarlas, ver [`docs/deployment.md`](docs/deployment.md), sección 7.

---

## Inicio Rápido en Desarrollo Local

### 1. Frontend (`apps/web`)
```bash
cd apps/web
npm install
npm run dev
```

### 2. Backend (`apps/api`)
```bash
cd apps/api
dotnet restore
dotnet build --configuration Release
dotnet test --configuration Release
```

### 3. Stack Completo con Docker Compose
```bash
cp .env.example .env
# Definir POSTGRES_PASSWORD local en .env
docker compose up -d --build
BASE_URL=http://127.0.0.1:8088 ./infra/scripts/smoke-test.sh
```

---

## Documentación del Proyecto

- **Plan arquitectónico y criterios de Fase 1:** [`docs/architecture/PLAN_FASE_1.md`](docs/architecture/PLAN_FASE_1.md)
- **Decisiones de arquitectura (ADRs):** [`docs/decisions/`](docs/decisions/)
- **Gobernanza Multi-Agente y reglas:** [`AGENTS.md`](AGENTS.md) · [`docs/governance/MULTI_AGENT_CHARTER.md`](docs/governance/MULTI_AGENT_CHARTER.md) · [`.agents/skills/`](.agents/skills/)
- **Seguridad, privacidad y límites:** [`docs/security.md`](docs/security.md)
- **Despliegue en VPS, TLS, respaldos y rollback:** [`docs/deployment.md`](docs/deployment.md)
- **Ejecución de pruebas:** [`docs/testing.md`](docs/testing.md)
- **Matriz de progreso y evidencia:** [`docs/PROGRESO.md`](docs/PROGRESO.md) · [`PROGRESO.md`](PROGRESO.md)
