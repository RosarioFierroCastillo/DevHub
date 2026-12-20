# ADR 0003: Identidad Comercial Desacoplada en Runtime y Tokens CSS Semánticos

- **Estado:** Aceptado
- **Fecha:** 2026-12-19

## Contexto
La identidad comercial definitiva (nombre, dominio, logotipo, colores, enlaces legales) está pendiente. La sección 4 de `ESPECIFICACION_PROYECTO.md` exige que cambiar la marca consista únicamente en editar archivos de configuración y activos estáticos montados por volumen en producción, sin recompilar el frontend ni tocar la lógica.

## Decisión
1. **Carga y Validación en Runtime:** Al iniciar la aplicación web, `src/config/brandLoader.ts` descarga `/config/brand.json` (`cache: 'no-cache'`), valida su estructura, tipos, URLs seguras (solo rutas relativas `/` o `https:`/`mailto:` según campo; rechazo de `javascript:`, `data:` ejecutable, HTML o CSS arbitrario) y lista blanca de familias tipográficas seguras.
2. **Fallback Resiliente:** Si `brand.json` falta o contiene valores inválidos, la aplicación aplica un fallback neutro seguro y registra una advertencia no bloqueante en consola.
3. **Inyección de Tokens CSS y Validación WCAG AA:** Las paletas `theme.light` y `theme.dark` se proyectan como propiedades CSS (`--color-primary`, `--color-background`, `--color-surface`, `--color-text`, `--color-muted`, `--color-border`, `--color-accent`, `--color-success`, `--color-warning`, `--color-danger`, `--font-sans`, `--radius-base`) en `:root`. Un validador integrado calcula la relación de luminancia relativa WCAG 2.1 y advierte si algún par texto/fondo cae por debajo de `4.5:1`.
4. **Independencia de Permisos:** `features.maxEnabledPhase` en `brand.json` controla únicamente la visibilidad de UI dentro del límite compilado/permitido; el backend gobierna sus propios flags y límites mediante variables de entorno del servidor.

## Consecuencias
- Rebranding instantáneo en Docker montando `brand.json` y `branding/` como volúmenes de solo lectura (`:ro`).
- Protección contra XSS por configuración malformada.
