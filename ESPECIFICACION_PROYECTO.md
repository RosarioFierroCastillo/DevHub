# Especificación de desarrollo — Plataforma de utilerías TI

**Versión:** 1.0 | **Estado:** propuesta base para implementación | **Idioma inicial:** español (México)

## 0. Instrucción principal para la IA de desarrollo

Construye una aplicación web modular, generalista y autocontenida para resolver tareas pequeñas y recurrentes de desarrollo, soporte, infraestructura, bases de datos, QA y análisis de sistemas. No debe depender de los sistemas, redes ni credenciales de ninguna empresa. Este archivo es la especificación técnica y funcional; el documento de visión es complementario.

- Implementa exactamente tres fases, de forma incremental. Comienza por la Fase 1 y no habilites funcionalidades de fases posteriores hasta superar sus criterios de aceptación y contar con autorización del responsable.
- Antes de modificar código, revisa el repositorio existente, genera un plan de implementación, identifica dependencias y registra decisiones en `docs/decisions/`. Si el repositorio está vacío, crea la estructura indicada. No sobrescribas trabajo existente sin necesidad.
- Usa IA exclusivamente como apoyo durante el desarrollo (código, pruebas, documentación, revisión). **La aplicación en ejecución no debe usar IA, LLM, modelos locales o remotos, embeddings, APIs generativas ni servicios de inferencia.** No añadir claves, dependencias ni endpoints de IA.
- Todas las utilerías se implementarán mediante algoritmos, parsers, bibliotecas convencionales, reglas y plantillas explícitas. No simular resultados ni inventar diagnósticos. No marcar una herramienta como terminada si únicamente tiene interfaz.
- Después de cada bloque, ejecuta lint, compilación y pruebas; documenta cambios, limitaciones y pasos de ejecución. Mantén `docs/PROGRESO.md` con los IDs, estado y evidencia de pruebas. No declares pruebas ejecutadas si no lo fueron.
- Los criterios de aceptación de este archivo son mínimos; las decisiones no especificadas deben favorecer simplicidad, privacidad, accesibilidad y mantenibilidad. Las decisiones de negocio que cambien el alcance requieren aprobación.

## 1. Objetivo y alcance

Reducir de minutos a segundos tareas repetitivas que habitualmente implican escribir scripts, abrir Excel, consultar páginas externas o instalar aplicaciones. El usuario debe poder abrir una herramienta, pegar o seleccionar sus datos, configurar opciones, ejecutar y copiar/descargar el resultado sin registrarse.

**Público objetivo:** programadores, administradores de bases de datos, soporte técnico, infraestructura, QA, analistas y líderes de proyectos; usuarios no técnicos en las utilerías de texto y archivos.

**Fuera de alcance:** conectarse a bases de datos empresariales, ejecutar SQL o comandos en equipos del usuario o en el VPS, escanear redes internas, almacenar credenciales, administrar infraestructura de terceros, construir un gestor de proyectos integral o incluir IA operativa. Los generadores producen texto para revisión y uso externo por el usuario; nunca ejecutan el código generado.

## 2. Regla de determinismo y reproducibilidad

Para una misma entrada, opciones, versión del algoritmo, locale y zona horaria, una transformación pura debe dar el mismo resultado, incluido el orden de salida. No usar decisiones probabilísticas, inferencias semánticas ni servicios generativos.

Excepciones explícitas a la igualdad literal de resultados, sin excepción a la prohibición de IA:

- GUID, contraseñas y claves seguras: usar CSPRNG del sistema (`crypto.getRandomValues`, `crypto.randomUUID` o equivalente). La salida es deliberadamente aleatoria; las restricciones y validaciones son deterministas. Nunca permitir semilla predecible para secretos.
- Datos ficticios no sensibles: permitir semilla, fijar locale y versión del generador; misma semilla y parámetros deben reproducir los datos.
- Fechas relativas: aceptar instante de referencia explícito. Si se ofrece “ahora”, capturarlo al iniciar la operación y mostrarlo.
- DNS, IP pública, HTTP y TLS: son observaciones externas variables. Mostrar fecha de consulta, fuente, parámetros y resultado real; el procesamiento de una respuesta capturada es reproducible. No prometer acceso a red interna ni disponibilidad universal.
- Exportaciones con metadatos aleatorios o temporales (p. ej. cifrado, PDF, ZIP): verificar equivalencia de contenido, no necesariamente igualdad byte a byte. En cifrado, nonce y salt deben ser seguros y únicos según el algoritmo.

No conservar automáticamente entradas para lograr reproducibilidad. Exportar opciones o una receta sin datos sensibles solamente por acción del usuario.

## 3. Arquitectura objetivo

| Capa | Decisión propuesta |
|---|---|
| Frontend | Vue 3 + TypeScript estricto + Vite; Vue Router; Tailwind CSS con tokens CSS; Monaco Editor cargado bajo demanda |
| Estado | Estado local por herramienta; Pinia solo para estado transversal; almacenamiento local versionado para preferencias y favoritos, no entradas |
| Backend | ASP.NET Core Web API (versión LTS soportada al iniciar); endpoints versionados `/api/v1`; OpenAPI; Npgsql/EF Core para persistencia |
| Base de datos | **PostgreSQL** (versión soportada y fijada); migraciones versionadas, rol de aplicación sin privilegios administrativos; no SQL Server como almacenamiento de la plataforma |
| Pruebas | Vitest para lógica TS; Playwright para E2E; xUnit y pruebas de integración con PostgreSQL real para backend |
| Infraestructura | Docker Compose, contenedores no privilegiados, Caddy como proxy inverso y terminación HTTPS; VPS Linux |
| CI | Pipeline reproducible: dependencias bloqueadas, lint, typecheck, tests, build, auditoría de dependencias e imágenes |
| PWA | Fase 2: instalación y offline para utilerías locales, caché de assets sin incluir datos del usuario ni respuestas privadas |

Elegir y fijar versiones compatibles al inicializar, documentarlas en README, lockfiles y ADR. No introducir servicios externos innecesarios ni microservicios. PostgreSQL es la base de persistencia de la plataforma, no el motor donde se ejecutan consultas generadas por los usuarios. El generador de SQL puede soportar varios dialectos sin conectar a ellos.

### 3.1 Modelo de procesamiento

- **Local (L):** datos permanecen en el navegador; núcleo de transformación puro e independiente de Vue. Usar Web Workers para trabajos intensivos y permitir cancelación cuando proceda.
- **Servidor (S):** únicamente funciones que requieren red o procesamiento imposible/ineficiente en navegador. Informar de forma visible antes de enviar datos, mostrar límites y no persistir payloads. Nunca fallback silencioso de local a servidor.
- **Híbrido (H):** núcleo local y servicio opcional explícito. Si no está disponible, las funciones locales deben seguir operando.

### 3.2 Organización propuesta del repositorio

```text
/
  apps/web/
    public/config/brand.json
    public/branding/
    src/core/                 # contratos, utilidades comunes, errores
    src/tools/                # módulos independientes por ID
    src/components/           # componentes compartidos
    src/config/               # carga y validación de configuración
    src/i18n/                 # es-MX, en
    src/styles/               # tokens y temas
    src/router/
    tests/
  apps/api/
    src/                      # endpoints, dominio, servicios, persistencia
    tests/
  infra/
    Caddyfile
    compose.prod.yml
    scripts/                  # backup, restore, despliegue y smoke tests
  docs/
    decisions/
    PROGRESO.md
    deployment.md
    security.md
  compose.yml
  .env.example
  README.md
  ESPECIFICACION_PROYECTO.md
```

Cada módulo debe contener manifiesto, esquema de entradas, función de transformación, vista, ejemplos ficticios, pruebas y textos localizables. Registrar herramientas en un catálogo central sin acoplar rutas o navegación a lógica de negocio.

Contrato conceptual (adaptar a TypeScript real y equivalentes backend):

```ts
interface ToolManifest {
  id: string;              // estable; independiente de nombre comercial
  slug: string;
  category: string;
  phase: 1 | 2 | 3;
  execution: 'local' | 'server' | 'hybrid';
  version: string;
  titleKey: string;
  descriptionKey: string;
  keywords: string[];
}
type ToolResult<T> =
  | { ok: true; data: T; warnings: string[] }
  | { ok: false; code: string; message: string; details?: unknown };
```

Los errores de validación no deben borrar entradas. No usar `eval`, `new Function` ni ejecutar texto suministrado como código. Los motores de reglas no permiten scripts arbitrarios.

## 4. Configuración e identidad desacopladas

El nombre comercial, dominio, logo, favicon, colores, tipografías, textos de marca, enlaces legales y redes sociales son decisiones pendientes. Usar una identidad provisional neutra y editable; nunca repetirla como constante en las vistas. Usar IDs de producto, rutas y nombres de tablas técnicos que no dependan de la marca.

Propuesta de archivo público `public/config/brand.json`, cargado en runtime y validado con esquema. En producción se sirve como volumen de solo lectura, sin requerir recompilación del frontend para cambiar sus valores. Los activos se sirven desde `public/branding/` o volumen equivalente. Ejemplo **provisional**:

```json
{
  "schemaVersion": 1,
  "brand": {
    "name": "Utilerías TI",
    "shortName": "TI Tools",
    "tagline": "Herramientas para resolver tareas cotidianas",
    "logoUrl": "/branding/logo.svg",
    "faviconUrl": "/branding/favicon.svg",
    "contactUrl": null,
    "privacyUrl": "/privacidad",
    "termsUrl": "/terminos"
  },
  "theme": {
    "light": {"primary": "#2563eb", "background": "#f8fafc", "surface": "#ffffff", "text": "#0f172a", "muted": "#475569", "border": "#cbd5e1", "accent": "#0e7490", "success": "#15803d", "warning": "#a16207", "danger": "#b91c1c"},
    "dark": {"primary": "#93c5fd", "background": "#0f172a", "surface": "#1e293b", "text": "#f8fafc", "muted": "#cbd5e1", "border": "#475569", "accent": "#67e8f9", "success": "#86efac", "warning": "#fde047", "danger": "#fca5a5"},
    "fontFamily": "system-ui, sans-serif",
    "radius": "8px",
    "defaultMode": "system"
  },
  "locale": {"default": "es-MX", "supported": ["es-MX", "en"]},
  "features": {"maxEnabledPhase": 1, "networkTools": false, "telemetry": false, "overrides": {}}
}
```

- Transformar paletas en variables CSS semánticas (`--color-primary`, `--color-surface`, etc.), consumirlas en Tailwind y componentes; no insertar hex de marca en vistas. Validar contraste WCAG AA, tipos, colores y rutas de activos. Restringir fuentes/URLs a valores seguros; no permitir HTML, CSS arbitrario ni JavaScript desde configuración.
- Actualizar título, metadata, favicon, logo, manifiesto PWA y pantalla inicial a partir de la configuración; definir estrategia de caché y refresh (incluido manifiesto y páginas SEO estáticas, si se agregan). Mantener fallback válido si la configuración falta o es incorrecta.
- Separar configuración pública (sin secretos), textos i18n y configuración privada del servidor (`.env`/secret files). El backend aplica límites, flags y fases efectivas de forma independiente; el JSON público no concede permisos.
- Configurar dominio y correo TLS en el entorno de despliegue. Evitar URLs de dominio, puertos, rutas absolutas del host, contraseñas y nombres de marca hardcodeados.
- Identidad provisional y paleta son ejemplos, no una aprobación de marca. Cambiar ambos debe consistir en editar configuración y activos, no en modificar lógica de herramientas.

## 5. UX transversal

Inicio con búsqueda local por nombre, descripción y sinónimos; navegación lateral por categorías; tarjetas; favoritos; recientes (solo IDs y fechas, no contenido); modo claro/oscuro/sistema; acceso directo mediante `/herramientas/:slug`. Vista responsive con navegación colapsable y accesos de teclado (Ctrl/Cmd+K para búsqueda). Todas las herramientas disponibles sin registro.

Plantilla común: título y explicación, etiqueta de procesamiento local/servidor, entrada (pegar/cargar), opciones, ejecutar, salida, copiar/descargar, limpiar, ejemplo y mensajes accionables. Mostrar vista previa antes de exportar cuando corresponda. No usar contenido real de empresas en ejemplos. Prevenir pérdida accidental al reemplazar entradas grandes; no guardar entradas al salir. Respetar permisos del navegador para portapapeles y archivos.

Accesibilidad: navegación por teclado, foco visible, etiquetas y mensajes anunciables, contraste AA, no depender solo del color para marcar diferencias. Internacionalizar desde el MVP (es-MX y en), incluyendo textos de errores, ayuda y formatos. El idioma de interfaz no debe alterar resultados técnicos salvo opción explícita de locale.

## 6. Fase 1 — MVP (20 herramientas)

**Meta:** publicar una primera versión completamente funcional, sin registro, con las 20 herramientas prioritarias. Todas deben poder procesar localmente (L). Backend y PostgreSQL preparados para configuración/metadata y evolución, nunca para ejecutar las consultas del usuario. No obligar a usar DB para una transformación local.

### 6.1 Catálogo obligatorio

| ID | Herramienta | Entrada, comportamiento y salida | Aceptación mínima específica |
|---|---|---|---|
| F1-01 | Generador de IN SQL | Lista desde texto/Excel, delimitadores, numérico/texto, deduplicación opcional, nombre de columna y dialecto; genera `IN`/`NOT IN` como texto. | Escapa comillas, rechaza números inválidos, no genera `IN ()`; advierte NULL y listas grandes; conserva orden si se solicita. |
| F1-02 | Comparador de listas | Dos listas; opciones de trim, mayúsculas, duplicados y orden; devuelve intersección, solo A, solo B y conteos. | A=1,2,2; B=2,3 → solo A=1, solo B=3, comunes=2, duplicados informados. |
| F1-03 | Eliminar duplicados | Texto/columnas; conserva primera/última ocurrencia, reglas de equivalencia, opción de ordenar. | Muestra originales, únicos y eliminados; no modifica espacios sin autorización. |
| F1-04 | Comparador de textos | Diff línea/palabra/caracter; opciones de whitespace y fin de línea; diferencias y exportación. | Detecta inserciones, eliminaciones y cambios; escape HTML; comparación idéntica sin diferencias. |
| F1-05 | Excel/CSV a INSERT SQL | Pegar TSV o cargar CSV/XLSX, seleccionar hoja, encabezados, columnas/tipos, tabla y dialecto; preview y script. | Respeta celdas vacías vs NULL explícito, apóstrofes, fechas y decimales; escapa identificadores; no ejecuta. |
| F1-06 | Excel/CSV a UPDATE SQL | Mismo importador; columnas a modificar y clave única simple/compuesta; preview. | Exige clave no vacía y sin duplicados; nunca emite UPDATE sin WHERE; advierte filas/columnas seleccionadas. |
| F1-07 | JSON Formatter | Validación, formato indentado o compacto; errores con posición; copia/descarga. | JSON inválido informa error; evita pérdida silenciosa de claves duplicadas y números grandes (preservar o rechazar explícitamente). |
| F1-08 | JSON a clases C# | Objeto/array, nombres, tipos y nulabilidad; clases y atributos de mapeo. | Resuelve nombres no válidos y colisiones, arrays, objetos anidados y null; reporta inferencias ambiguas; ejemplo generado compila. |
| F1-09 | Formateador SQL | Dialecto PostgreSQL y SQL Server inicialmente, indentación y capitalización opcional. | Conserva literales y comentarios; no reescribe semántica; informa dialecto/sintaxis no soportados. |
| F1-10 | XML Formatter | Validación sintáctica y formato de XML; sin resolver recursos externos. | Rechaza XML mal formado y DTD/entidades externas; conserva contenido mixto y espacios significativos. |
| F1-11 | Base64 | Texto UTF-8 y archivos a Base64 y viceversa, variante estándar/URL-safe seleccionable. | Round-trip de Unicode y bytes binarios; rechaza Base64 inválido; límites de tamaño; no renderiza HTML decodificado. |
| F1-12 | Calculadora de procesamiento | Cantidad N, duración por elemento, unidades y trabajadores W; tiempo total, tasa y capacidad. | Tiempo ideal = ceil(N/W) × duración con elementos indivisibles y tiempos iguales; 5000×20 min con W=1 → 100000 min; con W=10 → 10000 min; valida W entero positivo. |
| F1-13 | Generador de GUID | UUID v4, cantidad, formato opcional y copia en lote. | CSPRNG, versión/variante válidas; sin semilla; límites y pruebas de estructura. |
| F1-14 | Generador de contraseñas | Longitud, alfabetos, excluir ambiguos y políticas; resultado local. | CSPRNG sin sesgo de selección, cumple opciones; avisa reglas incompatibles; no registra ni persiste secretos. |
| F1-15 | Conversor UTC/zonas horarias | Fecha, zona origen/destino IANA, offset y formatos ISO/SQL. | Maneja DST, reporta hora inexistente y pide elección en hora ambigua; no asume zona del navegador sin indicarlo. |
| F1-16 | Probador Regex | Patrón, flags, texto; coincidencias, grupos, índices y reemplazo. | Especifica dialecto ECMAScript; controla patrones costosos en worker con timeout/cancelación; muestra sintaxis inválida y no ejecuta scripts. |
| F1-17 | Comparador de tablas | Dos conjuntos CSV/TSV/XLSX/JSON tabular; mapear columnas y claves, reglas de comparación. | Distingue nuevos, eliminados, modificados, iguales y conflictos de clave; no cruza duplicados arbitrariamente; exporta reporte. |
| F1-18 | Generador de comandos | Formularios y plantillas para CMD/PowerShell y acciones comunes de diagnóstico/archivos (p. ej. ipconfig, Get-ChildItem, Robocopy). | Escape según shell, vista previa y explicación; no ejecuta; sin credenciales, acciones destructivas o scripts arbitrarios. |
| F1-19 | Analizador de logs | Pegar/cargar texto; reglas para timestamp, nivel, origen, mensaje; filtros y agrupación. | Reconoce formatos soportados, conserva líneas no reconocidas, cuenta por nivel y permite exportar; no inventa causas. |
| F1-20 | Reparador de CSV | Detectar/proponer separador, encoding y encabezados; corregir filas mediante reglas y preview. | Conserva comillas, saltos dentro de celdas y columnas vacías; reporta filas ambiguas; exporta CSV válido con delimitador/encoding elegidos. |

**Dialectos SQL del MVP:** PostgreSQL por defecto y SQL Server como salida opcional para usuarios que trabajan con ese motor. Sin MySQL u otros hasta validar sus reglas en fase posterior. Identificadores, literales, tipos, fechas y NULL son específicos de cada dialecto. Las consultas son artefactos de texto: no existe conexión al motor objetivo. Advertir límites de tamaño y recomendar revisión, respaldo y transacción cuando se generan modificaciones. No ejecutar fórmulas de Excel ni macros; exportaciones de hojas/CSV deben mitigar formula injection y distinguir modo seguro de exportación técnica explícita.

### 6.2 Secuencia de trabajo

1. F1-A: repositorio, configuración de marca, diseño base, catálogo, i18n, CI, entorno Docker y pruebas de humo.
2. F1-B: F1-01 a F1-04, F1-07, F1-11 a F1-16; componentes y parsers comunes.
3. F1-C: importador tabular compartido; F1-05, F1-06, F1-08 a F1-10, F1-17 a F1-20.
4. F1-D: integración completa, hardening, documentación, pruebas E2E, despliegue de staging en VPS y preparación de producción.

### 6.3 Puerta de salida Fase 1

- Las 20 utilerías funcionan de extremo a extremo y pasan sus criterios y casos inválidos. Ninguna tarjeta lleva a un placeholder.
- Búsqueda, rutas directas, favoritos, recientes, i18n y temas funcionan; cambio de marca sin recompilación de lógica demostrado.
- Inspección de red confirma que las entradas locales no se transmiten. No se cargan SDKs de IA ni scripts de analítica de terceros.
- `docker compose` inicia el stack; migraciones PostgreSQL y health checks válidos; guía de VPS, respaldo/restauración y rollback documentados y ensayados en staging.
- Cumplir calidad, límites, seguridad y Definition of Done de las secciones 10 y 11.

## 7. Fase 2 — Ampliación de utilerías y productividad

**Meta:** completar utilerías convencionales y ampliar el público sin introducir IA ni dependencia de redes empresariales. Prioridad a procesamiento local y reutilización de parsers del MVP. Todas las herramientas de fase 1 se conservan.

| ID | Funcionalidad nueva o ampliada | Criterio específico |
|---|---|---|
| F2-01 | Comparador de estructuras de tablas SQL | L: comparar DDL o metadatos pegados, columnas/tipos/null/default; reportar cambios sin conexión ni ejecutar DDL. |
| F2-02 | Generador de tablas temporales | L: desde encabezados/filas, tipos editables y dialecto; CREATE TEMP TABLE / #temp e INSERT válidos según motor. |
| F2-03 | Fechas SQL y generador WHERE | L: formatos seguros y condiciones con operadores permitidos, paréntesis y valores escapados; sin ejecutar. |
| F2-04 | JSON a SQL | L: definir mapeo de campos, estructura y tipos; reportar anidación incompatible; generar scripts revisables. |
| F2-05 | Ordenar, concatenar, separar y limpiar texto | L: cada operación con pantalla propia; delimitadores, whitespace y orden explícitos, preservando datos no seleccionados. |
| F2-06 | Extractor de patrones, reemplazo múltiple y contador | L: email/IP/teléfono/fecha/número mediante reglas; sustitución en orden explícito; conteo de palabras/líneas/caracteres/únicos con criterio documentado. |
| F2-07 | Conversor de nomenclaturas y consecutivos | L: camelCase, PascalCase, snake_case, kebab-case; secuencias inicio/fin/paso/padding con límites. |
| F2-08 | JSON Viewer y conversión JSON/XML | L: árbol expandible; reglas explícitas para atributos, arrays y texto; advertir pérdidas de representación. |
| F2-09 | JSON a Excel y CSV a Excel | L: aplanado y tipos configurables; exportar XLSX con hojas y encabezados; sin fórmulas involuntarias. |
| F2-10 | JSON a clases Java/TypeScript y generador de modelos | L: extender F1-08 a lenguajes y esquemas tabulares; validar colisiones y nulabilidad; fixtures compilables. |
| F2-11 | Datos ficticios / Mock Data | L: esquema, tipos, semilla y locale; salida CSV/JSON/SQL; reproducibilidad; solo datos sintéticos. |
| F2-12 | JWT Decoder | L: mostrar header/payload, exp/nbf y referencia temporal; etiquetar explícitamente firma NO verificada. No transmitir tokens. |
| F2-13 | Cron Builder y tareas programadas | L: dialectos cron claramente separados, próximas ejecuciones según referencia/zona; generar texto para scheduler sin ejecutarlo. |
| F2-14 | Escapador de cadenas y minificadores | L: SQL/JSON/HTML/C#; minificar HTML/CSS/JS/JSON mediante parsers, preservar semántica y reportar errores. |
| F2-15 | Generador cURL | L: formulario URL/método/headers/body; escape por shell; no enviar solicitudes ni guardar tokens. |
| F2-16 | Calculadora de subredes, conversor MAC y diccionario de puertos | L: IPv4/IPv6 y CIDR con BigInt, formatos MAC válidos, catálogo versionado de puertos/protocolos. |
| F2-17 | Diccionario HTTP y comandos ampliados | L: catálogo versionado de errores HTTP; ampliar CMD/PowerShell/Robocopy con plantillas y advertencias. |
| F2-18 | Unir y dividir PDF, imagen a PDF | L: elegir orden/páginas, validar archivos; exportar sin subirlos; avisar restricciones de PDFs cifrados o firmados. |
| F2-19 | Conversor y compresor de imágenes | L: PNG/JPG/WebP si navegador soporta formato; dimensiones/calidad y vista previa, avisar pérdida de transparencia/metadata. |
| F2-20 | Renombrador masivo, comparar archivos y metadatos | L: vista previa de nombres, colisiones y descarga ZIP sin alterar originales; comparación por bytes o hash; metadata soportada sin ejecutar contenido. |
| F2-21 | Hash e integridad de archivos | L: SHA-256/512; MD5 solo compatibilidad con advertencia; comparación y salida hex/Base64; nunca usar MD5 para seguridad. |
| F2-22 | Evaluador de contraseñas y generador de claves | L: puntuación heurística documentada (no garantía), CSPRNG para claves, sin telemetría o persistencia. |
| F2-23 | Calculadoras de transferencia y ancho de banda | L: distinguir bits/bytes, SI/IEC y eficiencia; tiempo/tasa/capacidad con supuestos explícitos. |
| F2-24 | Calculadoras de almacenamiento y respaldos | L: volumen, crecimiento, compresión y retención; modelos lineal/compuesto y supuestos editables. |
| F2-25 | SLA, fechas, días hábiles, Unix Timestamp e intervalos | L: periodo y porcentaje SLA; calendario configurable de días inhábiles; epochs segundos/ms explícitos; intervalos y límites. |
| F2-26 | Concurrencia avanzada | L: extender F1-12 con horario de operación, pausas, rendimiento y escenarios; diferenciar estimación ideal y ajustada. |
| F2-27 | PWA y accesos rápidos | L: manifest basado en marca, instalación, offline para herramientas locales tras primera carga; caché versionado, actualizar y limpiar cachés. |

Los grupos de la tabla pueden contener varias utilerías con rutas individuales; no reducir alcance agrupándolas. Las conversiones archivo↔Base64 y UTC ya están en MVP; no duplicar implementación.

**Secuencia:** datos/SQL y texto → desarrollo/redes locales → archivos y seguridad → calculadoras y PWA. **Puerta de salida:** catálogo completo de Fase 2, pruebas de round-trip donde aplique, manejo de archivos grandes y cancelación, soporte de formatos explícito, navegación offline comprobada, regresión de las 20 herramientas del MVP y despliegue reproducible actualizado.

## 8. Fase 3 — Diagnóstico, automatización y herramientas profesionales

**Meta:** diferenciar la plataforma con composición de herramientas, diagnóstico basado en reglas, red pública controlada y utilerías para QA/gestión. No añadir IA en ninguna de estas funciones.

| ID | Herramienta | Criterio específico |
|---|---|---|
| F3-01 | Consulta de IP pública | S: mostrar IP observada por servidor confiable, fecha y límites de proxy; no consultar IP privada ni almacenar historial. |
| F3-02 | DNS Lookup | S: dominio público, tipos permitidos A/AAAA/CNAME/MX/TXT/NS; resolver controlado, timeout, respuesta real y timestamp. |
| F3-03 | Verificador de sitios | S: HTTP/HTTPS públicos, status, latencia observada, redirecciones seguras y fecha; diferenciar fallo del punto de observación de caída global. |
| F3-04 | Verificador TLS/SSL | S: certificado de hostname público, vigencia, emisor, SAN y validación; no ofrecer desactivar controles TLS ni acceder a red interna. |
| F3-05 | Analizador de certificados locales | L: inspección PEM/DER X.509, vigencia y huella; no solicitar llaves privadas ni extraer secretos. |
| F3-06 | Compresor PDF | L preferente, H solo si necesario y con consentimiento; perfil calidad/tamaño, comparar resultado; no garantizar reducción ni conservar firmas al modificar. |
| F3-07 | Anonimizador de datos y limpiador de logs | L: reglas de email/IP/teléfono/campos seleccionados; reemplazos y preview; no garantizar detección de todo dato sensible. |
| F3-08 | Cifrador/descifrador de archivos | L: AES-GCM y derivación de clave convencional revisada, salt/nonce aleatorios, formato versionado; no inventar criptografía ni persistir claves. |
| F3-09 | Analizador de errores | L: catálogo versionado de códigos/patrones SQL, IIS, .NET, Windows y Linux, reglas de prioridad, posibles causas y pasos de verificación con referencias. Si no hay coincidencia: “no identificado”. |
| F3-10 | Constructor visual de comandos avanzado | L: ampliar F1-18/F2-17, formularios por shell/operación, validación y preview; sin ejecución y sin comandos destructivos automáticos. |
| F3-11 | Flujos de utilerías | L: encadenar transformaciones compatibles por contrato, con preview intermedio, límites, cancelación y recetas versionadas exportables sin entradas; no código arbitrario. |
| F3-12 | Detector de formato | L: reglas/parsers y precedencia para JSON/XML/SQL/CSV/Base64/fechas/listas/logs; mostrar candidatos y resolver ambigüedad con selección manual; sin modelo. |
| F3-13 | Casos de prueba y criterios de aceptación | L: plantillas parametrizadas y exportación; campos explícitos, Given/When/Then; no inventar requisitos. |
| F3-14 | Historias de usuario, incidentes y notas de liberación | L: formularios y plantillas; salida Markdown/texto; sin redactar por inferencia ni gestionar incidencias externas. |
| F3-15 | Comparador de versiones de documentos | L: extraer texto de formatos explícitos y diff, avisar si no se comparan imágenes o estilos; sin ejecutar contenido. |
| F3-16 | Matriz de priorización y checklists | L: puntuación ponderada definida por usuario, desempate estable; plantillas editables y exportables. |
| F3-17 | Generador Markdown y diagramas | L: editor/preview sanitizado, diagrama por nodos/aristas o plantilla Mermaid con modo seguro; exportar fuente/imagen según soporte. |

### 8.1 Controles obligatorios antes de habilitar red pública

Los endpoints de red están deshabilitados por defecto y solo se activan tras pruebas de seguridad. Permitir únicamente dominios públicos y protocolos/puertos explícitamente autorizados (HTTP/HTTPS 80/443 para comprobaciones web; DNS mediante resolver controlado; TLS 443). Validar y normalizar host, resolver A/AAAA y rechazar rangos privados, loopback, link-local, reservados, multicast, metadata cloud y otros no globales, incluyendo IPv4 mapeada a IPv6. Fijar conexión a IP validada conservando SNI/Host y volver a validar cada redirección; evitar DNS rebinding y TOCTOU. Rechazar credenciales en URL, esquemas no permitidos y destinos ambiguos. Añadir firewall de salida/aislamiento que impida acceso a servicios internos, red de PostgreSQL y metadata, cuotas por IP, límite global de concurrencia, timeouts, tamaño máximo de respuesta y logs sin payload. No ofrecer scanner de puertos, proxy abierto, forwarding de headers arbitrarios ni consultas hacia la infraestructura del usuario. Si no se pueden garantizar los controles, mantener la función desactivada.

### 8.2 Puerta de salida Fase 3

Catálogo de diagnóstico con trazabilidad de reglas y resultados desconocidos; flujos reproducibles con pruebas de contratos; herramientas de QA mediante plantillas, sin IA; funciones de red verificadas contra abuso/SSRF y fallos controlados; funciones de cifrado con revisión de seguridad y pruebas de integridad; regresión de fases 1–2. Si una función de servidor no supera sus controles, no publicar esa función y documentar el bloqueo, sin simular su resultado.

## 9. Persistencia PostgreSQL y API

Mínimo propuesto: metadatos y ajustes operativos no sensibles. Crear migraciones para `app_settings` (clave, valor JSONB validado, fecha de actualización) y `tool_metadata` (ID estable, versión, fecha de publicación, estado de mantenimiento). El código y manifiestos son fuente de verdad del catálogo; metadata solo complementa estado operativo. Los ajustes privados y credenciales permanecen en el entorno, no en JSON público. En el MVP no hay cuentas ni historial central de uso; favoritos y recientes se almacenan localmente. No crear tablas de entradas/salidas de herramientas, contraseñas, tokens, documentos o consultas SQL pegadas. No publicar CRUD administrativo sin autenticación y autorización; inicialmente administrar mediante configuración y migraciones.

Endpoints mínimos: `GET /health/live`, `GET /health/ready` (verifica dependencias), `GET /api/v1/tools` (metadata efectiva, si se necesita). Fase 3: endpoints específicos de red, con validación, rate limiting y flags de servidor. No crear endpoint genérico que ejecute SQL, comandos, fetch arbitrario ni transformación definida por código del usuario. Respuestas de error estructuradas (Problem Details), sin trazas internas. SQL de persistencia parametrizado mediante Npgsql/EF Core.

## 10. Despliegue en VPS y seguridad transversal

### 10.1 Entregables de infraestructura

- `compose.yml` local y `infra/compose.prod.yml`: frontend estático, API, PostgreSQL y Caddy; red interna para servicios y DB sin puertos publicados al exterior. En producción exponer solo proxy HTTP/HTTPS; SSH restringido por firewall y claves. Separar redes y permisos especialmente para servicios con salida a internet.
- Dockerfiles multi-stage, usuarios no root, imágenes/versiones fijadas, healthchecks, políticas de reinicio, límites de CPU/memoria, volúmenes persistentes para PostgreSQL y certificados. El frontend debe poder servirse sin depender del contenido de la DB para utilerías locales. Proxy con fallback SPA para rutas UI, no para API.
- `.env.example` sin secretos: `APP_DOMAIN`, `TLS_EMAIL`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD_FILE`, `ASPNETCORE_ENVIRONMENT`, `ENABLE_NETWORK_TOOLS`, `MAX_UPLOAD_BYTES`, `LOG_LEVEL`, etc. Validar al arrancar. Secretos fuera de Git, variables públicas y logs.
- Documentar DNS A/AAAA, configuración TLS, firewall, Docker, carga de identidad por volumen, instalación, migraciones de release, actualización y rollback. Caddy configura HTTPS con certificados válidos cuando dominio y DNS estén listos. No asumir dominio, proveedor ni IP asignados.
- Respaldos automatizables de PostgreSQL (`pg_dump`), configuración y activos de marca; cifrados fuera del VPS, política de retención configurable, restauración probada. No respaldar datos de herramientas porque no se almacenan. Hacer backup antes de migraciones; no asumir rollback de esquema destructivo.
- Observabilidad: logs estructurados y rotación, correlación de errores, disponibilidad y recursos, sin datos de entrada/salida ni secretos. Telemetría opcional desactivada por defecto; si se incorpora, solo datos agregados no sensibles y con aviso.

**Tamaño inicial orientativo, no compromiso:** VPS Linux de 2 vCPU, 4 GB RAM y 40–60 GB SSD para MVP de baja carga; ajustar según pruebas de concurrencia, almacenamiento y operaciones de servidor. No desplegar base de datos ni contenedores con credenciales por defecto.

### 10.2 Ejemplo de flujo operativo (comandos a adaptar a la implementación)

```bash
# Desarrollo
cp .env.example .env
# Configurar secretos y valores locales antes de iniciar
docker compose up -d --build
# Ejecutar migraciones y pruebas mediante scripts documentados en README

# Producción, desde la raíz y con secretos de producción configurados
docker compose --env-file .env.prod -f infra/compose.prod.yml config -q
docker compose --env-file .env.prod -f infra/compose.prod.yml up -d --build
docker compose --env-file .env.prod -f infra/compose.prod.yml ps
# Ejecutar migración controlada y smoke tests según orden documentado
```

El agente debe entregar comandos exactos probados para migrar, verificar, respaldar, restaurar y actualizar, no solo este ejemplo. Ajustar rutas relativas de Compose al directorio del archivo. El orden real debe impedir recibir tráfico antes de migraciones exitosas.

### 10.3 Seguridad y privacidad

HTTPS, CSP sin scripts externos innecesarios, protección XSS mediante render de texto/sanitización, CORS limitado o mismo origen, headers de seguridad, validación de tamaño y tipos, dependencias auditadas, protección de parsers contra entidades externas, ZIP bombs, archivos malformados y agotamiento de recursos. No evaluar macros, fórmulas ni HTML activo. No escribir entradas en URLs, analytics, logs o almacenamiento persistente. Si el usuario exporta/copia, avisar de sensibilidad cuando corresponda. Nunca prometer anonimato absoluto: el VPS puede observar metadatos normales de acceso.

Límites iniciales sugeridos y configurables: texto 2 MiB, CSV/JSON tabular 50 000 filas y 20 MiB, archivos 25 MiB por archivo y 100 MiB por lote, regex 1 s de CPU aproximada con cancelación, salida SQL 50 000 filas máximo. Aplicar límites antes y durante descompresión/parseo, ajustar según memoria y pruebas. Para endpoints externos: timeout inicial 5 s, máximo 3 redirecciones válidas, respuesta máxima 64 KiB, cuotas y concurrencia configurables. No truncar resultados silenciosamente; informar y permitir reducir la entrada.

## 11. Calidad, aceptación global y Definition of Done

- Pruebas unitarias de transformaciones puras, golden fixtures, Unicode, locale, nulos, comillas, tipos, entradas vacías, límites, errores y casos de regresión. Pruebas por propiedades para conversiones reversibles y reproducibilidad; criptografía/UUID se prueban por invariantes, no por valores fijos inseguros.
- Pruebas E2E de entradas/salidas/copiar/descargar, rutas, temas, i18n, cambio de identidad, teclado, tamaños móvil/escritorio y funcionamiento sin backend para módulos locales. Interceptar red y verificar ausencia de envío de datos en cada flujo local.
- Pruebas de integración API/PostgreSQL, migraciones sobre DB limpia y actualizada, readiness, límites y fallos; endpoints externos de fase 3 con respuestas controladas y pruebas de bloqueo de destinos prohibidos. No depender de internet en CI para resultados deterministas.
- Objetivos iniciales orientativos: operaciones simples de texto de 100 KiB en menos de 500 ms en equipo de referencia; interfaz no bloqueada por procesamiento pesado; búsqueda con respuesta inmediata. Medir en equipo/navegador documentado; no prometer tiempos para cualquier archivo/dispositivo.
- Cada herramienta se considera terminada si: (1) tiene manifiesto/ruta y opciones validadas; (2) produce salida real; (3) pasa aceptación específica y pruebas de errores; (4) mantiene privacidad y límites; (5) dispone de ayuda/ejemplo bilingüe; (6) soporta copiar/descargar cuando aplica; (7) es accesible; (8) no incorpora IA; (9) está integrada en catálogo y registro de progreso.
- Cada fase entrega código fuente, lockfiles, migraciones, pruebas, documentación de uso y despliegue, lista de herramientas activas, resultados verificables de CI y riesgos pendientes. No habilitar una herramienta incompleta. No introducir funcionalidades no aprobadas (cuentas, suscripciones, publicidad, sincronización de datos o acceso empresarial).

## 12. Decisiones pendientes y primera instrucción ejecutable

Identidad definitiva, dominio, proveedor/tamaño final de VPS, política legal, presupuesto y monetización están pendientes. No bloquear desarrollo por ellos: usar configuración provisional, sin pagos ni anuncios. La estimación de capacidad y elección exacta de versiones se validan con pruebas de staging. La seguridad no depende de la selección de marca.

**Primera instrucción para la IA:** revisa el repositorio, crea un plan de Fase 1 con subtareas vinculadas a F1-A…F1-D, implementa la base modular y configurable, verifica el entorno Docker/PostgreSQL y desarrolla las 20 utilerías en los bloques establecidos. Mantén una matriz de cobertura de IDs y pruebas. Al cerrar la Fase 1, entrega evidencia y detén la ampliación funcional hasta aprobar la siguiente fase. No incorpores IA en la aplicación final, ni siquiera como opción experimental.
