# Guía de Seguridad, Privacidad y Endurecimiento

**Documento rector:** `ESPECIFICACION_PROYECTO.md` (Secciones 2, 3.1, 4, 8.1, 9 y 10.3)

---

## 1. Modelo de Privacidad y Prohibición Absoluta de IA

1. **Cero IA Operativa:** La plataforma no incluye ni consume LLMs, modelos de inferencia locales o remotos, embeddings, SDKs generativos ni claves de API de inteligencia artificial. Todas las transformaciones se ejecutan mediante parsers, autómatas, reglas y algoritmos deterministas.
2. **Procesamiento 100% Local en Fase 1:** Las 20 utilerías del MVP (`F1-01` a `F1-20`) son de modo `local` (`L`). Las entradas pegadas, archivos cargados, consultas SQL, logs y contraseñas generadas permanecen en la memoria volátil del navegador y se descartan al salir o limpiar.
3. **Almacenamiento Local Mínimo:** `localStorage` almacena exclusivamente la clave `platform.prefs.v1` con `{ schemaVersion, themeMode, locale, favorites: string[], recents: Array<{ id, usedAt }> }`. Jamás se guardan contenidos ni parámetros sensibles en `localStorage`, `sessionStorage`, URLs, cookies ni PostgreSQL.
4. **Transparencia de Red:** Aunque las herramientas locales no transmiten datos de entrada, el servidor VPS observa metadatos estándar de conexión HTTP (dirección IP pública, ruta solicitada y agente de usuario) al servir los activos estáticos de la aplicación. Nunca se promete anonimato absoluto de red.
5. **Publicidad:** en modo de prueba no hay conexiones externas. En modo real, el código de Google nunca está presente en las herramientas de `AD_FREE_TOOLS` y los anuncios se piden sin personalizar. Ver el [ADR 0014](decisions/0014-ads-and-content.md).

---

## 2. Límites Operativos y Prevención de Denegación de Servicio (DoS)

| Recurso | Límite por Defecto | Punto de Control |
|---|---|---|
| Texto plano / código / logs | `2 MiB` (`MAX_TEXT_BYTES`) | Validado en bytes UTF-8 antes de tokenizar |
| Texto tabular (CSV / TSV / JSON) | `20 MiB` (`MAX_TABULAR_BYTES`) y `50,000` filas | Validado antes y durante el parseo sin truncar en silencio |
| Archivos cargados (`.xlsx`, `.csv`, binarios Base64) | `25 MiB` (`MAX_FILE_BYTES`) | Validado en `<input type="file">`, motor TS y Kestrel (`MaxRequestBodySize`) |
| Archivos `.xlsx` descomprimidos (anti-ZIP-bomb) | `60 MiB` descomprimido / máx. `256` entradas ZIP | Inspeccionado en el filtro previo de `fflate.unzipSync` antes de asignar memoria |
| Filas SQL generadas (`IN`, `INSERT`, `UPDATE`) | `50,000` filas (`MAX_SQL_ROWS`) | Validado antes de emitir script; advierte lotes >1,000 ítems |
| Expresiones regulares (`F1-16`) | `1,000 ms` de presupuesto CPU | Ejecutado en Web Worker aislado con `worker.terminate()` al expirar |
| Video y audio (`F2-29`, `F2-30`) | `4 GiB` por archivo; `1 GiB` de resultado en WAV o FLAC | Se leen por partes desde el disco, sin cargarlos completos en memoria |
| PDF en el editor (`F2-28`) | `100 MiB` | Validado en la vista |
| Conversión de PDF (`F2-31`) | `25 MiB` por archivo; `500` páginas (`200` a imágenes o PowerPoint) | Validado en la vista y en el motor; se puede cancelar |
| Conversión de Office (`F2-32`) | `25 MiB` por archivo; `200 MiB` descomprimido; `10,000` entradas ZIP; `400,000` celdas por hoja; `3,000` páginas de resultado | Validado al abrir el paquete y al dibujar |
| PDF y Base64 (`F2-33`) | `25 MiB` por archivo o código | Validado en la vista y en el motor; se comprueba que el contenido sea un PDF |
| Organizar páginas (`F2-34`) | `100 MiB` entre todos los archivos; `1,000` páginas | Validado en la vista |
| Firmar PDF (`F2-35`) | PDF de `100 MiB`; foto de `25 MiB` | Validado en la vista; la firma no se guarda en el navegador |
| Contraseña en PDF (`F2-37C`) | `25 MiB`; contraseña de hasta `127` bytes | AES-256; la contraseña no se guarda y el resultado se comprueba antes de entregarlo |
| Facturas XML (`F2-38`) | `25 MiB` por archivo, `100 MiB` en total; `5,000` facturas; `5 MiB` por XML; `300 MiB` descomprimidos | Validado en la vista y en el motor; sin DTD ni entidades externas |
| Generación CSPRNG en lote (`F1-13`, `F1-14`) | `5,000` GUIDs / `500` contraseñas | Validado en motor local |

---

## 3. Endurecimiento de Parsers y Salidas

- **Prohibición de Ejecución Dinámica:** Reglas ESLint `no-eval`, `no-implied-eval` y `no-new-func` activas como error de compilación. Ningún texto del usuario se evalúa como código.
- **Protección XSS:** Renderizado mediante interpolación de texto de Vue (`{{ ... }}`) y `<textarea>` planos. `F1-11` (Base64) y `F1-04` (Diff) jamás interpretan HTML decodificado. `brandSchema.ts` bloquea esquemas `javascript:`, `data:`, URLs relativas de protocolo `//`, etiquetas `< >` e inyecciones CSS `url(...)`.
- **Protección Anti-XXE (`F1-10` y `.xlsx`):** `src/core/xml/strictXml.ts` rechaza explícitamente cualquier declaración `<!DOCTYPE`, `<!ENTITY` o referencia a entidad externa (`XML_DTD_FORBIDDEN`), sin invocar `DOMParser` con resolución externa.
- **Protección contra Formula Injection (CSV / Excel):** Las exportaciones CSV/TSV aplican `sanitizeSpreadsheetCell` en modo seguro por defecto, anteponiendo apóstrofe (`'`) a celdas que inicien con `=`, `+`, `-` (no numéricos), `@`, `\t` o `\r`. El lector `.xlsx` ignora nodos `<f>` (fórmulas) y binarios VBA (`vbaProject.bin`).
- **Criptografía sin Sesgo (`F1-13`, `F1-14`):** Uso exclusivo de `crypto.randomUUID()` y `crypto.getRandomValues()` con muestreo por rechazo (*rejection sampling*) y permutación Fisher-Yates criptográfica, prohibiendo semillas predecibles.
- **Seguridad SQL y Shell (`F1-01`, `F1-05`, `F1-06`, `F1-18`):**
  - `F1-06` prohíbe `UPDATE` sin `WHERE`, claves vacías/nulas y claves duplicadas.
  - `F1-18` escapa argumentos según la gramática de PowerShell o CMD, rechaza metacaracteres de encadenamiento en CMD y excluye acciones destructivas o credenciales.

- **HTML generado (`F3-17`):** Markdown se limpia con DOMPurify y una lista corta de etiquetas; las imágenes externas se reemplazan por su descripción. La vista previa usa un `iframe` con `sandbox=""`, sin scripts.
- **Documentos de Office (`F3-15`):** solo se descomprimen las partes de texto, con máximo de 60 MiB y 5,000 entradas. Nunca se leen macros ni objetos incrustados.
- **Tapar en un PDF (`F2-28`):** dibuja un rectángulo encima; el contenido original sigue dentro del archivo. La pantalla lo advierte. No es un borrado de datos confidenciales.
- **Cifrado de archivos (`F3-08`):** AES-256-GCM y PBKDF2 mediante Web Crypto. Formato en el [ADR 0007](decisions/0007-file-encryption-format.md). Pendiente de revisión independiente.
- **Comandos (`F2-17`, `F3-10`):** solo generan texto. Las operaciones que borran o sincronizan salen en modo de simulación.
- **Flujos (`F3-11`):** las recetas solo pueden nombrar pasos existentes con opciones validadas; no contienen código ni los textos del usuario.
- **Anonimizador (`F3-07`):** trabaja con reglas y puede omitir datos. La pantalla pide revisar el resultado.
- **Uso sin conexión (`F2-27`):** la copia local contiene solo archivos de la aplicación, nunca entradas ni resultados.
- **Herramientas de red (`F3-01` a `F3-04`):** apagadas por omisión en la página y en el servidor. Corren en un proceso sin acceso a PostgreSQL que solo se conecta a direcciones públicas validadas. Controles y límites en el [ADR 0008](decisions/0008-isolated-network-tools.md). Pendiente de revisión independiente.

---

## 4. Cabeceras HTTP, Contenedores y Base de Datos

- **Content-Security-Policy (Caddy):**
  `default-src 'self'; script-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'`
- **Cabeceras Adicionales:** `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` restrictiva y ocultamiento de cabecera `Server`.
- **Aislamiento Docker y PostgreSQL:**
  - Contenedores `web` (`UID 10001`) y `api` (`$APP_UID`) se ejecutan sin privilegios `root` y con `no-new-privileges:true`.
  - PostgreSQL reside en una red interna (`internal: true`) sin salida a internet ni puertos publicados al host en `infra/compose.prod.yml`.
  - Rol de aplicación configurado con `NOSUPERUSER NOCREATEDB NOCREATEROLE` (`infra/postgres/init-app-role.sh`) y consultas 100% parametrizadas vía EF Core / Npgsql.
  - `MAX_ENABLED_PHASE=1` se valida al arrancar el API. Con `ENABLE_NETWORK_TOOLS=true` el proceso atiende solo las herramientas de red y se niega a arrancar si recibe variables de PostgreSQL.
