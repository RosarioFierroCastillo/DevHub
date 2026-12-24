import { describe, expect, it } from 'vitest';
import { createContext, defaultValues, ToolValues } from '@/core/schema/schemaTool';
import { phase2Tools } from '@/tools/phase2';
import { phase3Tools } from '@/tools/phase3';

const tools = [...phase2Tools, ...phase3Tools];

describe('Schema tool catalog', () => {
  it('has unique ids and slugs that favorites can store', () => {
    expect(new Set(tools.map((t) => t.manifest.id)).size).toBe(tools.length);
    expect(new Set(tools.map((t) => t.manifest.slug)).size).toBe(tools.length);
    for (const { manifest } of tools) {
      expect(manifest.id).toMatch(/^F[23]-\d{2}[A-Z]?$/);
      expect(manifest.slug).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it.each(tools.map((t) => [t.manifest.id, t] as const))('%s is bilingual and its sample succeeds deterministically', async (_, tool) => {
    const def = tool.definition;
    const labels = [def.title, def.description, ...def.fields.flatMap((f) => [f.label, ...(f.help ? [f.help] : []), ...(f.options ?? []).map((o) => o[1])])];
    for (const [es, en] of labels) {
      expect(es.trim().length).toBeGreaterThan(0);
      expect(en.trim().length).toBeGreaterThan(0);
    }
    const keys = def.fields.map((f) => f.key);
    expect(new Set(keys).size).toBe(keys.length);
    const sample = await def.sample();
    for (const key of [...Object.keys(sample), ...(def.required ?? [])]) expect(keys).toContain(key);
    if (def.execution === 'server' || def.browserOnly) return;
    const values = new ToolValues({ ...defaultValues(def), ...sample });
    for (const locale of ['es-MX', 'en'] as const) {
      const res = await def.run(values, createContext(locale));
      if (!res.ok) throw new Error(`${def.id}: ${res.message}`);
      const d = res.data;
      expect(Boolean(d.text || d.stats?.length || d.tables?.length || d.files?.length || d.tree || d.html)).toBe(true);
    }
  });
});
