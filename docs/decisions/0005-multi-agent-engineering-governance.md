# ADR 0005: Gobernanza Multi-Agente y Puertas de Calidad para Producto Comercial

- **Estado:** Aceptado
- **Fecha:** 2026-12-19

## Contexto
El responsable del proyecto solicitó establecer agentes especializados de diseño, ciberseguridad, QA e ingeniería de dominio, documentando sus reglas en el repositorio para asegurar calidad de producción con miras a una futura monetización, respetando estrictamente la puerta de salida de la Fase 1.

## Decisión
1. Formalizar reglas obligatorias del repositorio en `AGENTS.md`, habilidades operativas en `.agents/skills/*/SKILL.md` y la carta organizacional en `docs/governance/MULTI_AGENT_CHARTER.md`.
2. Exigir validación cruzada de tres disciplinas independientes antes de cerrar la Fase 1:
   - **Diseño/UX & Accesibilidad** (`design-ux-specialist`)
   - **Ciberseguridad & Privacidad** (`cybersecurity-architect`)
   - **QA Automatizado & E2E** (`qa-automation-engineer`)
3. Mantener preparación comercial a nivel arquitectónico (licencias MIT/BSD/Apache-2.0, white-label runtime, feature flags por fase, despliegue reproducible en VPS) sin agregar pagos, cuentas ni anuncios no autorizados en la Fase 1.

## Consecuencias
- Estandarización del trabajo actual y futuro entre sesiones y colaboradores.
- Reducción drástica de regresiones visuales, vulnerabilidades de parseo y desviaciones de alcance.
