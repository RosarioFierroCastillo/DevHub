---
name: ui-ux-brand-audit
description: >-
  Audita y mejora el diseño visual, tokens CSS semánticos, desacoplamiento de marca (brand.json),
  contraste WCAG AA, accesibilidad por teclado y textos bilingües (es-MX y en) en vistas y componentes.
---

# Auditoría de Diseño, UX, Marca y Accesibilidad

Ejecuta este procedimiento al crear o revisar componentes globales y vistas de utilerías:

1. **Cero Identidad Hardcodeada**
   - Verifica con búsqueda de código que ninguna vista `.vue` ni módulo `.ts` contenga nombres de marca fijos, dominios, ni colores hexadecimales directos (`#[0-9a-fA-F]{3,8}`).
   - Comprueba que todos los estilos consuman tokens CSS semánticos (`--color-primary`, `--color-surface`, `--color-background`, `--color-text`, `--color-muted`, `--color-border`, `--color-accent`, `--color-success`, `--color-warning`, `--color-danger`, `--font-sans`, `--radius-base`).

2. **Flujo Ergonómico de 5 Pasos**
   - Cada herramienta debe ofrecer: (1) Encabezado claro + insignia `Procesamiento Local`, (2) Entrada con carga/pegado y botón `Cargar ejemplo` sintético, (3) Opciones explícitas con valores seguros por defecto, (4) Ejecución determinista con mensajes accionables sin borrar la entrada en caso de error, (5) Salida con vista previa, copiar, descargar y limpiar (con confirmación al reemplazar entradas grandes).

3. **Accesibilidad WCAG 2.1 AA e Internacionalización**
   - Contraste >= 4.5:1 para texto normal y >= 3:1 para componentes UI en temas claro y oscuro.
   - Navegación completa por teclado (`Tab`, `Shift+Tab`, `Enter`, `Escape`, `Ctrl/Cmd+K`), anillos de foco visibles, `aria-live` para errores/alertas y etiquetas `<label>` vinculadas.
   - Cobertura completa en `es-MX` y `en` sin que el cambio de idioma altere el resultado técnico de la transformación.
