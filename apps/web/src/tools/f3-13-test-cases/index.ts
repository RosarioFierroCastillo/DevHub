import { defineSchemaTool, mapResult } from '@/core/schema/schemaTool';
import type { CaseFormat } from './engine';

export const f313Tool = defineSchemaTool({
  id: 'F3-13', slug: 'casos-prueba', category: 'text-code', phase: 3,
  title: ['Casos de prueba y criterios de aceptación', 'Test cases and acceptance criteria'],
  description: ['Escribe un caso una vez y genera uno por cada fila de datos, en Markdown, CSV o Gherkin.', 'Write a case once and generate one per data row, in Markdown, CSV or Gherkin.'],
  keywords: ['qa', 'prueba', 'test', 'gherkin', 'given when then', 'criterios', 'aceptacion', 'calidad'],
  icon: 'ListChecks', required: ['title', 'when', 'then'], fileName: 'casos-prueba.txt',
  fields: [
    { key: 'format', kind: 'select', label: ['Formato', 'Format'], options: [['markdown', ['Casos en Markdown', 'Markdown cases']], ['criteria', ['Criterios de aceptación', 'Acceptance criteria']], ['gherkin', ['Gherkin', 'Gherkin']], ['csv', ['CSV', 'CSV']]] },
    { key: 'feature', kind: 'text', label: ['Función o módulo', 'Feature or module'] },
    { key: 'title', kind: 'text', label: ['Título', 'Title'] },
    { key: 'prefix', kind: 'text', label: ['Prefijo del ID', 'ID prefix'], default: 'CP' },
    { key: 'given', kind: 'textarea', label: ['Dado (condiciones, una por línea)', 'Given (conditions, one per line)'], rows: 3 },
    { key: 'when', kind: 'textarea', label: ['Cuando (pasos, uno por línea)', 'When (steps, one per line)'], rows: 3 },
    { key: 'then', kind: 'textarea', label: ['Entonces (resultado esperado)', 'Then (expected result)'], rows: 3 },
    { key: 'data', kind: 'textarea', label: ['Datos (CSV con encabezados, una fila por caso)', 'Data (CSV with headers, one row per case)'], rows: 6, upload: '.csv,.tsv,.txt', help: ['Usa {columna} en los textos para insertar cada valor.', 'Use {column} in the texts to insert each value.'] },
  ],
  sample: () => ({ feature: 'Inicio de sesión', title: 'Acceso con usuario {tipo}', given: 'existe un usuario {tipo}', when: 'escribe su correo y una contraseña {clave}\npresiona Entrar', then: 'el sistema {resultado}', data: 'tipo,clave,resultado\nactivo,correcta,muestra el inicio\nactivo,incorrecta,muestra un aviso\nbloqueado,correcta,niega el acceso' }),
  run: async (v, { tr }) => {
    const { buildTestCases } = await import('./engine');
    const s = (k: string) => v.str(k);
    return mapResult(buildTestCases({ feature: s('feature'), title: s('title'), prefix: s('prefix'), given: s('given'), when: s('when'), then: s('then'), data: s('data') }, s('format') as CaseFormat, tr), (r) => ({ text: r.text, stats: [[tr('Casos', 'Cases'), String(r.count)] as const] }));
  },
});
