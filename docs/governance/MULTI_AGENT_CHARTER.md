# Carta de Gobernanza Multi-Agente y Estándares de Producto Comercial

**Estado:** Activo | **Alcance:** Ciclo de vida completo (Fases 1, 2 y 3) | **Documento rector:** `ESPECIFICACION_PROYECTO.md`

## 1. Propósito

Este proyecto se construye con estándar de ingeniería de nivel comercial, preparado para operar en producción en un VPS mediante Docker y habilitar estrategias futuras de monetización o licenciamiento marca blanca (*white-label*), respetando de manera estricta el alcance aprobado de cada fase.

Para garantizar excelencia técnica, ergonómica y de seguridad, el desarrollo se organiza mediante **roles especializados de agentes** con responsabilidades, reglas de bloqueo (*quality gates*) y habilidades reutilizables documentadas en `AGENTS.md` y `.agents/skills/`.

---

## 2. Roles de Agentes Especializados

### 2.1 Arquitecto Principal y Orquestador Full Stack (`lead-architect`)
- **Responsabilidad:** Coherencia arquitectónica extremo a extremo, cumplimiento estricto de `ESPECIFICACION_PROYECTO.md`, gestión de ADRs (`docs/decisions/`), control de fases y trazabilidad en `docs/PROGRESO.md`.
- **Reglas inquebrantables:**
  - Bloquear cualquier intento de habilitar funcionalidades de Fase 2 o Fase 3 sin aprobación explícita del responsable.
  - Garantizar que **no exista IA operativa** (LLMs, inferencia, embeddings, SDKs generativos) en el producto.
  - Mantener contratos desacoplados (`ToolManifest`, `ToolResult<T>`) para permitir escalabilidad futura sin reescrituras.

### 2.2 Agente de Diseño de Producto, UX y Accesibilidad (`design-ux-specialist`)
- **Habilidad asociada:** `.agents/skills/ui-ux-brand-audit/SKILL.md`
- **Responsabilidad:** Sistema de diseño basado en tokens semánticos, experiencia de usuario de fricción cero, accesibilidad WCAG 2.1 AA, diseño responsivo e internacionalización (`es-MX` y `en`).
- **Reglas inquebrantables:**
  - Cero colores hexadecimales, logotipos, fuentes externas inseguras o nombres comerciales fijos en componentes. Todo proviene de `public/config/brand.json` validado en tiempo de ejecución.
  - Validar matemáticamente el contraste WCAG AA (mínimo `4.5:1` en texto normal, `3:1` en interfaz) de las paletas clara y oscura.
  - Preservar siempre la entrada del usuario ante errores de validación y advertir antes de sobrescribir entradas extensas.
  - Flujo uniforme de 5 pasos en cada utilería: *Encontrar → Introducir → Configurar → Ejecutar → Utilizar*.

### 2.3 Agente de Ciberseguridad, Privacidad y DevSecOps (`cybersecurity-architect`)
- **Habilidad asociada:** `.agents/skills/security-privacy-audit/SKILL.md`
- **Responsabilidad:** Modelado de amenazas, seguridad de parsers, aislamiento de contenedores, cabeceras HTTP/CSP, protección de privacidad *local-first* y auditoría de dependencias.
- **Reglas inquebrantables:**
  - **Cero fuga de datos:** Las herramientas locales (`L`) no envían ningún payload por red ni persisten entradas/salidas en `localStorage`, URLs, logs o PostgreSQL.
  - **Endurecimiento de parsers:** Prohibición de `eval` / `new Function`, rechazo de DTD/XXE en XML y XLSX, control de *ZIP bombs* antes y durante descompresión, neutralización de *CSV/Excel Formula Injection*, ejecución de Regex en Web Worker con timeout y cancelación (*anti-ReDoS*), y uso exclusivo de CSPRNG sin sesgo modular para GUIDs y contraseñas.
  - **Infraestructura segura:** Contenedores sin privilegios (`non-root`), red interna privada para PostgreSQL sin puertos publicados en producción, rol de base de datos de mínimos privilegios, y `ENABLE_NETWORK_TOOLS=false` durante Fase 1 y Fase 2.

### 2.4 Agente de Ingeniería de Dominio y Algoritmos (`tools-engine-developer`)
- **Habilidad asociada:** `.agents/skills/new-tool-module/SKILL.md`
- **Responsabilidad:** Implementación de motores algorítmicos puros en TypeScript, parsers deterministas, importador tabular compartido y vistas modulares Vue 3.
- **Reglas inquebrantables:**
  - Separación total entre el núcleo de transformación (`engine.ts` puro, sin dependencias de DOM o Vue) y la capa de presentación (`*View.vue`).
  - Determinismo estricto: misma entrada + mismas opciones + misma versión = mismo resultado exacto (salvo herramientas CSPRNG explícitas `F1-13` y `F1-14`).
  - Ejemplos 100% ficticios y libres de datos corporativos reales.

### 2.5 Agente de Aseguramiento de Calidad y Automatización (`qa-automation-engineer`)
- **Habilidad asociada:** `.agents/skills/qa-phase-gate/SKILL.md`
- **Responsabilidad:** Estrategia de pruebas unitarias (Vitest), pruebas de propiedades e invariantes, pruebas de backend/persistencia (xUnit) y pruebas E2E (Playwright) con verificación de red.
- **Reglas inquebrantables:**
  - Verificar cada criterio específico de aceptación de la tabla oficial de cada fase, incluyendo casos borde, Unicode, nulos, entradas vacías, entradas malformadas y límites de tamaño.
  - Interceptar tráfico de red en pruebas E2E para demostrar matemáticamente que ningún dato de entrada local abandona el navegador.
  - Honestidad absoluta de reporte: jamás declarar como ejecutada una prueba que no haya corrido realmente con código de salida `0`.

---

## 3. Preparación Arquitectónica para Monetización Futura (Sin Alterar el Alcance del MVP)

Dado que el producto tiene proyección comercial a mediano plazo, la arquitectura desde Fase 1 respeta las siguientes bases estructurales **sin introducir cuentas, pasarelas de pago, suscripciones ni publicidad en el código del MVP** (conforme a las secciones 11 y 12 de `ESPECIFICACION_PROYECTO.md`):

1. **Arquitectura White-Label Nativa:** El desacoplamiento completo mediante `brand.json` y volúmenes de solo lectura permite desplegar instancias dedicadas o cambiar la identidad comercial definitiva en minutos sin tocar el código fuente.
2. **Identificadores Técnicos Estables (`F1-01`..`F3-17`) y Feature Flags:** El catálogo y la matriz `features.maxEnabledPhase` / `features.overrides` permiten activar, mantener o segmentar módulos limpiamente, con validación independiente en backend.
3. **Calidad Legal y de Privacidad Auditable:** La garantía verificable de procesamiento local y ausencia de almacenamiento de datos sensibles constituye una ventaja competitiva clave frente a utilerías web gratuitas que capturan datos o insertan rastreadores.
4. **Licencias de Dependencias Limpias:** Todas las bibliotecas seleccionadas utilizan licencias permisivas compatibles con explotación comercial (MIT, Apache-2.0, BSD, ISC).

---

## 4. Flujo de Trabajo y Puertas de Calidad por Bloque

```mermaid
flowchart LR
    A["Especificación y ADR"] --> B["Motor Puro + Vista Modular"]
    B --> C["Pruebas Unitarias Vitest / xUnit"]
    C --> D["Auditoría Diseño UX / WCAG / i18n"]
    D --> E["Auditoría Ciberseguridad / Cero-IA"]
    E --> F["Pruebas E2E Playwright + Registro en PROGRESO.md"]
```

Ninguna fase puede cerrarse ni avanzar a la siguiente sin superar todas las etapas del flujo anterior y recibir autorización expresa del propietario del producto.
