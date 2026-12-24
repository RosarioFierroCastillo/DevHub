import { fail, ok, type ToolResult } from '@/core/contracts';
import { checkTextSizeLimit } from '@/core/limits';
import { ES, type Tr } from '@/core/schema/schemaTool';
import { findStep, type DataKind, type StepDefinition } from './steps';

export const MAX_STEPS = 20;
const RECIPE_FORMAT = 'workflow-recipe';
const RECIPE_VERSION = 1;

export interface RecipeStep {
  id: string;
  options: Record<string, string>;
}
export interface StepOutcome {
  kind: DataKind;
  text: string;
  warnings: string[];
}
export interface WorkflowRun {
  outcomes: StepOutcome[];
  /** Position and reason of the step that stopped the run; earlier results are kept */
  failure: { step: number; message: string } | null;
}

export function defaultOptions(step: StepDefinition): Record<string, string> {
  return Object.fromEntries((step.options ?? []).map((o) => [o.key, o.default]));
}

/** Returns the message for the first incompatible pair, checked before anything runs */
export function checkContracts(steps: RecipeStep[], tr: Tr = ES): { step: number; message: string } | null {
  let kind: DataKind = 'text';
  for (const [i, s] of steps.entries()) {
    const def = findStep(s.id);
    if (!def) return { step: i, message: tr(`Paso desconocido: ${s.id}.`, `Unknown step: ${s.id}.`) };
    if (def.accepts !== 'any' && !def.accepts.includes(kind)) {
      return { step: i, message: tr(`"${def.title[0]}" no acepta ${kind.toUpperCase()}, que es lo que entrega el paso anterior.`, `"${def.title[1]}" does not accept ${kind.toUpperCase()}, which is what the previous step produces.`) };
    }
    kind = def.produces;
  }
  return null;
}

export async function runWorkflow(input: string, steps: RecipeStep[], signal: AbortSignal, tr: Tr = ES): Promise<ToolResult<WorkflowRun>> {
  if (steps.length === 0) return fail('EMPTY', tr('Agrega al menos un paso.', 'Add at least one step.'));
  if (steps.length > MAX_STEPS) return fail('LIMIT', tr(`Máximo ${MAX_STEPS} pasos.`, `At most ${MAX_STEPS} steps.`));
  if (!input) return fail('INPUT', tr('Introduce el texto inicial.', 'Enter the initial text.'));
  const outcomes: StepOutcome[] = [];
  const conflict = checkContracts(steps, tr);
  if (conflict) return ok({ outcomes, failure: conflict });
  let text = input;
  let kind: DataKind = 'text';
  for (const [i, s] of steps.entries()) {
    // Yields to the browser so the cancel button can respond between steps
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (signal.aborted) return fail('CANCELLED', tr('Operación cancelada.', 'Operation cancelled.'));
    const def = findStep(s.id)!;
    let r: ToolResult<string>;
    try {
      r = checkTextSizeLimit(text).allowed ? await def.run(text, { ...defaultOptions(def), ...s.options }, tr) : fail('SIZE', tr('El texto supera 2 MiB.', 'Text exceeds 2 MiB.'));
    } catch {
      r = fail('UNEXPECTED', tr('El paso no pudo procesar el texto.', 'The step could not process the text.'));
    }
    if (!r.ok) return ok({ outcomes, failure: { step: i, message: r.message } });
    text = r.data;
    kind = def.produces;
    outcomes.push({ kind, text, warnings: r.warnings });
  }
  return ok({ outcomes, failure: null });
}

/** Contains only the steps and their settings, never input or results */
export function exportRecipe(name: string, steps: RecipeStep[]): string {
  return JSON.stringify({ format: RECIPE_FORMAT, version: RECIPE_VERSION, name: name.trim().slice(0, 80), steps: steps.map((s) => ({ id: s.id, options: s.options })) }, null, 2);
}

export function importRecipe(text: string, tr: Tr = ES): ToolResult<{ name: string; steps: RecipeStep[] }> {
  const bad = (es: string, en: string) => fail<{ name: string; steps: RecipeStep[] }>('RECIPE', tr(es, en));
  if (text.length > 100_000) return bad('La receta es demasiado grande.', 'The recipe is too large.');
  let raw: { format?: unknown; version?: unknown; name?: unknown; steps?: unknown } | null;
  try {
    raw = JSON.parse(text) as typeof raw;
  } catch {
    return bad('El archivo no es una receta válida.', 'The file is not a valid recipe.');
  }
  if (raw?.format !== RECIPE_FORMAT || !Array.isArray(raw.steps)) return bad('El archivo no es una receta válida.', 'The file is not a valid recipe.');
  if (raw.version !== RECIPE_VERSION) return bad('La receta usa una versión que no se admite.', 'The recipe uses an unsupported version.');
  if (raw.steps.length === 0 || raw.steps.length > MAX_STEPS) return bad(`La receta debe tener de 1 a ${MAX_STEPS} pasos.`, `The recipe must have 1 to ${MAX_STEPS} steps.`);
  const steps: RecipeStep[] = [];
  for (const [i, s] of (raw.steps as Array<{ id?: unknown; options?: unknown } | null>).entries()) {
    const def = typeof s?.id === 'string' ? findStep(s.id) : undefined;
    if (!def) return bad(`El paso ${i + 1} no existe en esta versión.`, `Step ${i + 1} does not exist in this version.`);
    const given = (typeof s?.options === 'object' && s.options !== null ? s.options : {}) as Record<string, unknown>;
    const options = defaultOptions(def);
    for (const key of Object.keys(given)) {
      const o = def.options?.find((x) => x.key === key);
      const value = given[key];
      if (!o || typeof value !== 'string' || value.length > 1000 || (o.choices && !o.choices.some(([v]) => v === value))) {
        return bad(`El paso ${i + 1} tiene una opción no válida.`, `Step ${i + 1} has an invalid option.`);
      }
      options[key] = value;
    }
    steps.push({ id: def.id, options });
  }
  return ok({ name: typeof raw.name === 'string' ? raw.name.slice(0, 80) : '', steps });
}
