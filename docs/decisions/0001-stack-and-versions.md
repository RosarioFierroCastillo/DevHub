# ADR 0001: Selección de Stack Tecnológico y Versiones Fijadas

- **Estado:** Aceptado
- **Fecha:** 2026-12-19

## Contexto
La especificación (`ESPECIFICACION_PROYECTO.md`, sección 3) define una arquitectura modular con Vue 3 + TypeScript estricto + Vite + Tailwind CSS + Monaco Editor bajo demanda en el frontend, ASP.NET Core LTS + EF Core + Npgsql en el backend, PostgreSQL como base de datos de plataforma y Docker Compose + Caddy para despliegue en VPS Linux.

## Decisión
Fijar y utilizar las siguientes versiones compatibles y auditables:
1. **Frontend (`apps/web`):**
   - Runtime de construcción: Node.js 20 LTS (`>=20.11.0`), gestores con lockfile determinista (`package-lock.json`).
   - Framework: Vue `3.5.x`, Vue Router `4.5.x`, Pinia `2.3.x`, TypeScript `5.7.x` (`strict: true`, `noUncheckedIndexedAccess: true`).
   - Bundler y pruebas: Vite `6.x`, Vitest `3.x`, Playwright `1.50.x`, ESLint `9.x` (flat config).
   - Estilos e íconos: Tailwind CSS `3.4.x` conectado a variables CSS semánticas; `lucide-vue-next` para iconografía SVG local sin CDNs.
   - Editor avanzado: `monaco-editor` cargado exclusivamente mediante `import()` dinámico bajo demanda con workers empaquetados localmente y fallback inmediato a `<textarea>` accesible.
   - Bibliotecas algorítmicas convencionales con licencia permisiva (MIT/BSD/ISC): `diff` (Myers diff), `papaparse` (CSV/TSV RFC 4180), `fflate` (descompresión ZIP segura con inspección previa de cabeceras para lector `.xlsx` propio libre de vulnerabilidades de `npm audit`).
2. **Backend (`apps/api`):**
   - Plataforma: **.NET 8.0 LTS** (`net8.0`), ASP.NET Core Minimal APIs versionadas bajo `/api/v1` + OpenAPI.
   - Persistencia: `Npgsql.EntityFrameworkCore.PostgreSQL` `8.0.x` con migraciones versionadas en código.
   - Pruebas: `xUnit`, `Microsoft.AspNetCore.Mvc.Testing`.
3. **Base de datos e Infraestructura:**
   - **PostgreSQL `16-alpine`** (imagen fijada con healthcheck `pg_isready` y script de inicialización de rol de aplicación sin `SUPERUSER`).
   - **Caddy `2.8-alpine`** para terminación TLS automática, cabeceras de seguridad, CSP, compresión y enrutamiento SPA/API.

## Consecuencias
- Todas las dependencias poseen licencias permisivas aptas para futura comercialización.
- Cero vulnerabilidades conocidas en `npm audit` y cero dependencias de servicios en la nube o SDKs de IA.
