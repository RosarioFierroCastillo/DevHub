# Plan Maestro de Arquitectura e Implementación — Fase 1 (MVP)

**Documento rector:** `ESPECIFICACION_PROYECTO.md` v1.0 | **Visión complementaria:** `VISION_Y_FILOSOFIA_PROYECTO.docx`

---

## 1. Análisis Integral de la Especificación

### 1.1 Objetivo y Filosofía Operativa
- **Misión:** Resolver en segundos tareas técnicas cotidianas (SQL, listas, diffs, JSON/XML/CSV/XLSX, clases C#, Base64, cálculos de concurrencia, GUID, contraseñas, zonas horarias, Regex, tablas, comandos Windows/PowerShell y logs) mediante una plataforma web autocontenida y sin registro obligatorio.
- **Invariante Cero-IA:** Queda estrictamente prohibido utilizar IA, LLMs, embeddings o inferencia en cualquier funcionalidad operativa. Todo procesamiento se realiza mediante algoritmos deterministas, autómatas, reglas, validadores, plantillas y bibliotecas convencionales.
- **Determinismo con Excepciones Controladas:** Misma entrada + opciones + versión = misma salida exacta. Únicas excepciones del MVP: `F1-13` (GUID v4) y `F1-14` (Contraseñas), que emplean CSPRNG del sistema (`crypto.getRandomValues` / `crypto.randomUUID`) sin semillas predecibles. `F1-15` captura o exige instante/zona explícita sin asumir silenciosamente la zona del navegador.
- **Privacidad Local-First:** Las 20 herramientas de la Fase 1 son `local` (`L`). Ninguna entrada, archivo, contraseña o script SQL se envía al backend ni se persiste en `localStorage`, URLs, logs o PostgreSQL.
- **Identidad Comercial Desacoplada:** Nombre, abreviatura, eslogan, logos, enlaces legales, idiomas, paletas claro/oscuro y flags de fase provienen de `public/config/brand.json` cargado en runtime (montable como volumen `:ro` en Docker sin recompilar el frontend).
- **Rol de Backend y PostgreSQL en Fase 1:** ASP.NET Core 8 Web API (`/api/v1`) y PostgreSQL 16 proveen salud (`live`/`ready`), migraciones versionadas y metadatos operativos no sensibles (`app_settings`, `tool_metadata`). Nunca ejecutan consultas SQL del usuario ni bloquean el uso local del frontend.

### 1.2 Límites Técnicos y de Seguridad (Configurables)
- Texto plano / código / logs: **2 MiB** (`2,097,152` bytes).
- Datos tabulares (CSV / TSV / JSON / XLSX): **50,000 filas** y **20 MiB** (archivo binario máximo **25 MiB**, con verificación previa anti-ZIP-bomb en `.xlsx`).
- Salida SQL generada (`INSERT` / `UPDATE` / `IN`): máximo **50,000 filas/elementos**, con advertencias tempranas para lotes grandes y recomendación de respaldo y transacción.
- Evaluación Regex (`F1-16`): aislamiento en **Web Worker** con timeout por defecto de **1,000 ms** y cancelación limpia.

---

## 2. Diseño de la Estructura del Repositorio

```text
/
├── .agents/
│   └── skills/                      # Habilidades operativas (UX/Marca, Seguridad, QA, Nueva Herramienta)
├── .github/
│   └── workflows/
│       └── ci.yml                   # Pipeline CI reproducible (lint, typecheck, tests, build, audit)
├── apps/
│   ├── web/                         # Frontend Vue 3 + TypeScript estricto + Vite + Tailwind CSS
│   │   ├── public/
│   │   │   ├── branding/            # Activos provisionales reemplazables (logo.svg, favicon.svg)
│   │   │   └── config/brand.json    # Identidad comercial y tokens cargados en runtime
│   │   ├── src/
│   │   │   ├── components/          # Layout global, búsqueda Ctrl+K, ToolWorkspace, TabularImporter, Monaco lazy
│   │   │   ├── config/              # Esquema brand.json, validador WCAG AA e inyector de variables CSS
│   │   │   ├── core/                # Contratos (ToolManifest, ToolResult), límites, lector CSV/TSV/XLSX/XML seguro
│   │   │   ├── i18n/                # Motor bilingüe es-MX y en
│   │   │   ├── router/              # Rutas /, /herramientas/:slug, /privacidad, /terminos
│   │   │   ├── stores/              # Pinia transversal (marca, tema, idioma, favoritos y recientes solo por ID)
│   │   │   ├── styles/              # Variables CSS semánticas y configuración Tailwind
│   │   │   ├── tools/               # 20 módulos autocontenidos (F1-01 a F1-20) + registry.ts
│   │   │   └── views/               # Vistas contenedoras
│   │   ├── tests/                   # Pruebas transversales Vitest y E2E Playwright
│   │   └── Dockerfile               # Construcción estática multi-stage no-root
│   └── api/                         # Backend ASP.NET Core 8.0 LTS + EF Core + Npgsql
│       ├── src/Platform.Api/        # Endpoints /health/*, /api/v1/tools, DbContext, Migraciones, ProblemDetails
│       ├── tests/Platform.Api.Tests/# Pruebas unitarias e integración xUnit
│       ├── Dockerfile               # Contenedor runtime .NET 8 no-root
│       └── Platform.sln
├── infra/
│   ├── Caddyfile                    # Proxy inverso HTTPS, CSP estricta, headers de seguridad y SPA fallback
│   ├── compose.prod.yml             # Stack de producción endurecido (red interna DB, límites, volúmenes :ro)
│   ├── postgres/init-app-role.sh    # Creación de rol de aplicación sin privilegios administrativos
│   └── scripts/                     # backup.sh, restore.sh, deploy.sh, smoke-test.sh
├── docs/
│   ├── architecture/PLAN_FASE_1.md  # Este documento
│   ├── decisions/                   # ADRs 0001 a 0005
│   ├── governance/                  # Carta multi-agente y estándares de calidad comercial
│   ├── PROGRESO.md                  # Matriz maestra de avance y evidencia verificable
│   ├── deployment.md                # Guía completa de VPS, DNS, TLS, respaldos y rollback
│   ├── security.md                  # Controles de seguridad, privacidad y endurecimiento
│   └── testing.md                   # Estrategia y comandos de prueba
├── AGENTS.md                        # Reglas permanentes del repositorio
├── PROGRESO.md                      # Espejo ejecutivo de progreso en raíz
├── compose.yml                      # Entorno Docker Compose local
├── .env.example                     # Plantilla de variables sin secretos
├── README.md                        # Documentación general e inicio rápido
├── ESPECIFICACION_PROYECTO.md       # Especificación rectora
└── VISION_Y_FILOSOFIA_PROYECTO.docx # Visión y filosofía de producto
```

---

## 3. Plan de Implementación por Módulos (Secuencia Oficial 6.2)

### Bloque F1-A — Plataforma Base, Marca Desacoplada, API/PostgreSQL e Infraestructura
1. **Frontend Base (`apps/web`):** Inicialización Vite + Vue 3 + TS estricto + Tailwind CSS con tokens semánticos; cargador y validador runtime de `brand.json` + verificador WCAG AA; i18n (`es-MX`, `en`); catálogo central; búsqueda instantánea (`Ctrl/Cmd+K`) por título, descripción y sinónimos; favoritos y recientes (solo IDs/fechas); modo claro/oscuro/sistema; componente común `ToolWorkspace` y editor Monaco bajo demanda.
2. **Backend y Persistencia (`apps/api`):** Solución .NET 8 `Platform.sln`; `PlatformDbContext` con entidades `AppSetting` y `ToolMetadata`; migración inicial PostgreSQL; validación de variables de entorno al arranque; `ProblemDetails`; endpoints `GET /health/live`, `GET /health/ready` y `GET /api/v1/tools`; pruebas xUnit.
3. **Infraestructura y CI (`infra/`, `.github/`):** `Dockerfile`s multi-stage no-root, `compose.yml`, `infra/compose.prod.yml`, `infra/Caddyfile`, `.env.example`, scripts operativos (`backup.sh`, `restore.sh`, `deploy.sh`, `smoke-test.sh`) y workflow CI.

### Bloque F1-B — Utilerías de Listas, Texto, JSON, Codificación, Cálculos, Cripto, Tiempo y Regex (11 herramientas)
- `F1-01` Generador de IN SQL (`f1-01-sql-in-generator`)
- `F1-02` Comparador de listas (`f1-02-list-comparator`)
- `F1-03` Eliminar duplicados (`f1-03-duplicate-remover`)
- `F1-04` Comparador de textos (`f1-04-text-diff`)
- `F1-07` JSON Formatter con lexer propio sin pérdida silenciosa (`f1-07-json-formatter`)
- `F1-11` Base64 estándar y URL-safe para texto UTF-8 y archivos binarios (`f1-11-base64-codec`)
- `F1-12` Calculadora de procesamiento por trabajadores discretos (`f1-12-throughput-calculator`)
- `F1-13` Generador de GUID v4 CSPRNG (`f1-13-guid-generator`)
- `F1-14` Generador de contraseñas CSPRNG sin sesgo modular (`f1-14-password-generator`)
- `F1-15` Conversor UTC/zonas horarias IANA con detección DST inexistente/ambigua (`f1-15-timezone-converter`)
- `F1-16` Probador Regex ECMAScript aislado en Web Worker con timeout (`f1-16-regex-tester`)

### Bloque F1-C — Motor Tabular Compartido, SQL Avanzado, Código, XML, Comandos, Logs y CSV (9 herramientas)
- **Núcleo compartido (`src/core/tabular/` y `src/core/xml/`):** Importador unificado TSV/CSV/JSON/XLSX (con descompresión segura `fflate`, anti-ZIP-bomb, anti-XXE, selección de hoja, inferencia explícita de tipos y mitigación de *Formula Injection*).
- `F1-05` Excel/CSV a INSERT SQL (`f1-05-excel-to-sql-insert`)
- `F1-06` Excel/CSV a UPDATE SQL con validación estricta de clave única y `WHERE` obligatorio (`f1-06-excel-to-sql-update`)
- `F1-08` JSON a clases C# con resolución de colisiones, nulabilidad y atributos (`f1-08-json-to-csharp`)
- `F1-09` Formateador SQL para PostgreSQL y SQL Server preservando literales/comentarios (`f1-09-sql-formatter`)
- `F1-10` XML Formatter estricto anti-XXE con preservación de contenido mixto (`f1-10-xml-formatter`)
- `F1-17` Comparador de tablas multi-formato por clave simple/compuesta (`f1-17-table-comparator`)
- `F1-18` Generador de comandos seguros CMD/PowerShell/Robocopy por plantillas (`f1-18-command-generator`)
- `F1-19` Analizador determinista de logs por reglas de formato (`f1-19-log-analyzer`)
- `F1-20` Reparador de CSV con detección de delimitador/encoding y reporte de filas ambiguas (`f1-20-csv-repairer`)

### Bloque F1-D — Integración Total, Auditorías Multi-Agente, E2E y Documentación de Producción
- Auditoría especializada de **Diseño/UX & Accesibilidad** (`design-ux-specialist`).
- Auditoría especializada de **Ciberseguridad & Cero-IA** (`cybersecurity-architect`).
- Suite completa **Playwright E2E** y revisión de cobertura por **QA** (`qa-automation-engineer`).
- Documentación operativa (`README.md`, `docs/deployment.md`, `docs/security.md`, `docs/testing.md`) y cierre de matriz en `docs/PROGRESO.md` y `PROGRESO.md`.

---

## 4. Inventario de Dependencias Necesarias

### 4.1 Frontend (`apps/web/package.json`)
| Paquete | Tipo | Licencia | Propósito Técnico |
|---|---|---|---|
| `vue`, `vue-router`, `pinia` | Runtime | MIT | SPA reactiva, rutas `/herramientas/:slug` y estado transversal ligero |
| `lucide-vue-next` | Runtime | ISC | Iconos SVG locales accesibles sin peticiones a CDNs externos |
| `diff` | Runtime | BSD-3-Clause | Algoritmo determinista Myers diff (línea, palabra, carácter) en `F1-04` |
| `papaparse` | Runtime | MIT | Tokenización base CSV/TSV RFC 4180 para importador tabular y `F1-20` |
| `fflate` | Runtime | MIT | Lectura ZIP ligera con control previo de cabeceras para `.xlsx` seguro sin vulnerabilidades |
| `monaco-editor` | Runtime (Lazy) | MIT | Editor de código cargado bajo demanda para SQL/JSON/XML/C# |
| `typescript`, `vite`, `@vitejs/plugin-vue`, `vue-tsc` | Dev | MIT / Apache-2.0 | Compilación y verificación estricta de tipos |
| `tailwindcss`, `postcss`, `autoprefixer` | Dev | MIT | Sistema de estilos atómicos enlazado a variables CSS semánticas |
| `vitest`, `@vue/test-utils`, `jsdom` | Dev | MIT | Pruebas unitarias de motores puros, validadores y componentes |
| `@playwright/test` | Dev | Apache-2.0 | Pruebas E2E, accesibilidad por teclado e intercepción de red |
| `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-vue` | Dev | MIT | Análisis estático de código y prevención de patrones inseguros (`no-eval`) |

### 4.2 Backend (`apps/api`)
| Paquete NuGet | Tipo | Licencia | Propósito Técnico |
|---|---|---|---|
| `Npgsql.EntityFrameworkCore.PostgreSQL` (8.0.x) | Runtime | PostgreSQL | Proveedor EF Core parametrizado para PostgreSQL 16 |
| `Microsoft.EntityFrameworkCore.Design` (8.0.x) | Dev/Build | MIT | Generación de migraciones versionadas |
| `Microsoft.AspNetCore.OpenApi` / `Swashbuckle.AspNetCore` | Runtime | MIT | Contrato OpenAPI `/api/v1` |
| `xunit`, `Microsoft.NET.Test.Sdk`, `Microsoft.AspNetCore.Mvc.Testing` | Test | Apache-2.0 / MIT | Pruebas automatizadas de endpoints, salud, límites y persistencia |

---

## 5. Matriz de Pruebas y Criterios de Aceptación (Fase 1)

| ID | Herramienta | Pruebas Unitarias Obligatorias (`Vitest`) | Criterio Crítico de Aceptación |
|---|---|---|---|
| `F1-01` | Generador de IN SQL | Escapado `'O''Reilly'`, rechazo de no numéricos en modo numérico, lista vacía bloqueada, advertencia `NULL` y >1000 ítems, dialectos PG/MSSQL | Nunca genera `IN ()`; preserva orden o deduplica según opción |
| `F1-02` | Comparador de listas | Caso exacto `A=1,2,2; B=2,3`, trim, case-insensitive, conteo de duplicados por origen | Devuelve `solo A=1`, `solo B=3`, `comunes=2` y duplicados exactos |
| `F1-03` | Eliminar duplicados | Conservar primera vs última ocurrencia, preservar espacios si `trim=false`, orden opcional | Reporta conteo original, únicos y eliminados con exactitud |
| `F1-04` | Comparador de textos | Diff línea/palabra/carácter, normalización CRLF/whitespace, textos idénticos, cadenas con `<script>` | Cero diferencias en textos iguales; HTML escapado siempre |
| `F1-05` | Excel/CSV a INSERT SQL | CSV, TSV y `.xlsx` multi-hoja; vacío vs `NULL` literal; fechas, decimales, booleanos, comillas simples e identificadores `"col"` / `[col]` | Genera script válido por lotes sin ejecutar nada |
| `F1-06` | Excel/CSV a UPDATE SQL | Rechazo de clave vacía o duplicada, clave compuesta, validación de columnas modificadas | **Jamás** emite `UPDATE` sin `WHERE`; aborta ante colisión de clave |
| `F1-07` | JSON Formatter | Posición exacta de error, detección de claves duplicadas (rechazar/advertir), preservación exacta de enteros > `MAX_SAFE_INTEGER` | Sin pérdida silenciosa de claves repetidas ni truncamiento de `int64` |
| `F1-08` | JSON a clases C# | Identificadores inválidos (`123-id`, palabras reservadas C#), objetos anidados colisionantes, arrays heterogéneos/`null`, `[JsonPropertyName]` | Código C# válido y compilable con `System.Text.Json` |
| `F1-09` | Formateador SQL | Preservación intacta de literales `'...'`, `$$...$$` y comentarios `--` / `/* */`; detección de sintaxis MySQL/no soportada | No altera semántica; informa sintaxis fuera de PG/SQL Server |
| `F1-10` | XML Formatter | Rechazo explícito de `<!DOCTYPE` y `<!ENTITY` (XXE), etiquetas desbalanceadas, preservación de `<p>a <b>b</b> c</p>` y `xml:space="preserve"` | Rechaza DTD/XXE y XML mal formado; conserva contenido mixto |
| `F1-11` | Base64 | Round-trip UTF-8 (emojis, acentos) y bytes binarios `Uint8Array`, estándar vs URL-safe, rechazo de caracteres/padding inválidos | No renderiza HTML decodificado; respeta límite de 25 MiB |
| `F1-12` | Calculadora de procesamiento | Fórmula discreta `ceil(N / W) * duración`; casos `5000 x 20 min` con `W=1 -> 100000 min` y `W=10 -> 10000 min`; rechazo `W <= 0` o decimal | Exactitud matemática y validación de enteros positivos |
| `F1-13` | Generador de GUID | Estructura RFC 4122 UUID v4 (`^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`), formatos con llaves/sin guiones/mayúsculas, unicidad en lote | CSPRNG puro, sin semilla, límites de cantidad aplicados |
| `F1-14` | Generador de contraseñas | Cumplimiento garantizado de todos los alfabetos activos, exclusión de ambiguos (`0O1lI`), detección de reglas incompatibles | CSPRNG con *rejection sampling* sin sesgo; no persiste secretos |
| `F1-15` | Conversor UTC/zonas horarias | Conversión IANA exacta, salto DST primavera (hora inexistente reportada), retroceso DST otoño (hora ambigua exige elección `earlier`/`later`) | No asume zona local sin indicación explícita; formatos ISO/SQL |
| `F1-16` | Probador Regex | Coincidencias, grupos nombrados/posicionales, índices, reemplazo, sintaxis inválida y corte por timeout en patrón ReDoS `(a+)+$` | Aislamiento en Web Worker con cancelación y cero ejecución de código |
| `F1-17` | Comparador de tablas | Cruce CSV/TSV/XLSX/JSON por clave simple o compuesta; filas nuevas, eliminadas, celda modificada, iguales y clave duplicada | No cruza duplicados arbitrariamente; exporta reporte seguro |
| `F1-18` | Generador de comandos | Plantillas parametrizadas CMD/PowerShell/Robocopy, escapado de rutas con espacios/comillas/caracteres especiales por shell | Bloquea acciones destructivas/credenciales; incluye explicación |
| `F1-19` | Analizador de logs | Parseo ISO/Apache/Syslog/.NET/JSON-lines, preservación de líneas no reconocidas, conteo por severidad, filtrado y agrupación | Clasificación determinista sin inventar causas raíz |
| `F1-20` | Reparador de CSV | Detección de separador (`,`, `;`, `\t`, `|`), saltos de línea dentro de comillas, comillas escapadas `""`, reporte de filas con columnas desalineadas | Exporta CSV válido con delimitador/BOM seleccionado y protección de fórmulas |

### Pruebas Transversales y Puerta de Salida
1. **Marca y Accesibilidad:** Validación de `brand.json` válido/inválido, cálculo de contraste WCAG AA, cambio de identidad en caliente en prueba E2E sin recompilación.
2. **Privacidad en Red (E2E):** Ejecución de flujos locales interceptando todas las peticiones HTTP del navegador para verificar que **ningún dato de entrada se transmite por red**.
3. **Resiliencia Offline/Sin Backend (E2E):** Confirmar que las utilerías locales operan íntegramente aunque el backend responda error o no esté presente.
4. **Backend e Infraestructura:** Compilación y pruebas `dotnet test` (salud, catálogo `/api/v1/tools`, `ProblemDetails`, validación de migraciones PostgreSQL) y validación sintáctica/estructural de Dockerfiles, Compose y Caddyfile.
