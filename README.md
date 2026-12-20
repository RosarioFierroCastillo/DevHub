# Plataforma Modular de Utilerías TI — Fase 1 (MVP)

Aplicación web modular, determinista y autocontenida para resolver en segundos tareas técnicas recurrentes de desarrollo, bases de datos, soporte, infraestructura, QA y análisis de sistemas, **sin registro obligatorio, sin dependencia de redes empresariales y sin inteligencia artificial operativa**.

> **Documentos rectores:** [`ESPECIFICACION_PROYECTO.md`](ESPECIFICACION_PROYECTO.md) · [`docs/architecture/PLAN_FASE_1.md`](docs/architecture/PLAN_FASE_1.md) · [`docs/governance/MULTI_AGENT_CHARTER.md`](docs/governance/MULTI_AGENT_CHARTER.md) · [`docs/PROGRESO.md`](docs/PROGRESO.md)

---

## Principios Arquitectónicos

- **Cero IA en ejecución:** Todas las herramientas operan mediante algoritmos deterministas, autómatas, parsers estrictos, plantillas parametrizadas y bibliotecas convencionales auditadas (con excepción explícita de CSPRNG del sistema para secretos y UUID v4).
- **Privacidad Local-First:** Las 20 herramientas de la Fase 1 procesan íntegramente en el navegador (`execution: 'local'`). Ningún texto, archivo, consulta SQL, log o contraseña se transmite al servidor ni se almacena en `localStorage` o PostgreSQL.
- **Identidad Comercial 100% Configurable (White-Label):** Nombre, eslogan, logotipos, enlaces legales, idiomas y paletas claro/oscuro se cargan en tiempo de ejecución desde `apps/web/public/config/brand.json` validado con esquema y contraste WCAG 2.1 AA. En Docker se monta como volumen de solo lectura (`:ro`) para cambiar marca sin recompilar.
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
