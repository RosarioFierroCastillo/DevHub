import type { RegisteredTool } from '@/core/contracts';

export const f311Tool: RegisteredTool = {
  manifest: {
    id: 'F3-11', slug: 'flujos', category: 'text-code', phase: 3, execution: 'local', version: '1.0.0',
    titleKey: 'f311.title', descriptionKey: 'f311.description',
    keywords: ['flujo', 'workflow', 'encadenar', 'pasos', 'automatizar', 'receta', 'pipeline'],
    iconName: 'Workflow',
  },
  loadComponent: () => import('./F311View.vue'),
  messages: {
    'es-MX': {
      'f311.title': 'Flujos de utilerías',
      'f311.description': 'Encadena varias transformaciones, revisa el resultado de cada paso y guarda la receta para reutilizarla.',
      'f311.input': 'Texto inicial', 'f311.steps': 'Pasos', 'f311.add': 'Agregar paso', 'f311.none': 'Aún no hay pasos. Elige uno y agrégalo.',
      'f311.run': 'Ejecutar flujo', 'f311.running': 'Procesando…', 'f311.cancel': 'Cancelar', 'f311.up': 'Subir paso {n}', 'f311.down': 'Bajar paso {n}', 'f311.remove': 'Quitar paso {n}',
      'f311.name': 'Nombre de la receta', 'f311.export': 'Guardar receta', 'f311.import': 'Abrir receta', 'f311.recipeNote': 'La receta guarda los pasos y sus opciones, no tus textos.',
      'f311.failed': 'Paso {n}: {message}', 'f311.intermediate': 'Paso {n}: {title} ({kind})', 'f311.final': 'Resultado final', 'f311.truncated': 'Vista previa recortada a {count} caracteres.', 'f311.tooBig': 'El archivo es demasiado grande.',
    },
    en: {
      'f311.title': 'Utility workflows',
      'f311.description': 'Chain several transformations, review each step result and save the recipe to reuse it.',
      'f311.input': 'Initial text', 'f311.steps': 'Steps', 'f311.add': 'Add step', 'f311.none': 'No steps yet. Choose one and add it.',
      'f311.run': 'Run workflow', 'f311.running': 'Working…', 'f311.cancel': 'Cancel', 'f311.up': 'Move step {n} up', 'f311.down': 'Move step {n} down', 'f311.remove': 'Remove step {n}',
      'f311.name': 'Recipe name', 'f311.export': 'Save recipe', 'f311.import': 'Open recipe', 'f311.recipeNote': 'The recipe stores the steps and their options, not your text.',
      'f311.failed': 'Step {n}: {message}', 'f311.intermediate': 'Step {n}: {title} ({kind})', 'f311.final': 'Final result', 'f311.truncated': 'Preview cut to {count} characters.', 'f311.tooBig': 'The file is too large.',
    },
  },
};
