import { defineSchemaTool, fileFrom, mapResult } from '@/core/schema/schemaTool';

const ACCEPT = '.docx,.pptx,.xlsx,.odt,.ods,.odp,.txt,.md,.csv,.json,.xml,.html,.sql,.log';
const SHOWN = 300;

export const f315Tool = defineSchemaTool({
  id: 'F3-15', slug: 'comparador-documentos', category: 'lists-tables', phase: 3, mode: 'manual',
  title: ['Comparador de documentos', 'Document compare'],
  description: ['Encuentra qué texto cambió entre dos versiones de un documento de Word, Excel, PowerPoint u OpenDocument.', 'Finds which text changed between two versions of a Word, Excel, PowerPoint or OpenDocument file.'],
  keywords: ['comparar', 'word', 'docx', 'xlsx', 'pptx', 'odt', 'versiones', 'diferencias', 'documento'],
  icon: 'FileDiff', fileName: 'cambios.txt',
  fields: [
    { key: 'a', kind: 'files', accept: ACCEPT, label: ['Versión anterior', 'Previous version'] },
    { key: 'b', kind: 'files', accept: ACCEPT, label: ['Versión nueva', 'New version'] },
    { key: 'spaces', kind: 'checkbox', label: ['Ignorar espacios', 'Ignore spaces'], default: true },
    { key: 'case', kind: 'checkbox', label: ['Ignorar mayúsculas', 'Ignore case'] },
  ],
  sample: async () => {
    const { sampleDocx } = await import('./samples');
    const type = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    return {
      a: [fileFrom('contrato-v1.docx', sampleDocx(['Contrato de servicio', 'El plazo es de 30 días.', 'El pago se hace por transferencia.']), type)],
      b: [fileFrom('contrato-v2.docx', sampleDocx(['Contrato de servicio', 'El plazo es de 45 días.', 'El pago se hace por transferencia.', 'Incluye soporte por correo.']), type)],
    };
  },
  run: async (v, { tr }) => {
    const { compareDocuments } = await import('./engine');
    const r = mapResult(compareDocuments(v.files('a')[0], v.files('b')[0], { ignoreCase: v.bool('case'), ignoreSpaces: v.bool('spaces') }, tr), (d) => ({
      stats: [
        [tr('Resultado', 'Result'), d.changes.length ? tr(`${d.changes.length} cambio(s)`, `${d.changes.length} change(s)`) : tr('Sin cambios en el texto', 'No text changes')] as const,
        [tr('Líneas agregadas', 'Lines added'), String(d.added)] as const,
        [tr('Líneas quitadas', 'Lines removed'), String(d.removed)] as const,
      ],
      tables: d.changes.length ? [{ title: d.changes.length > SHOWN ? tr(`Primeros ${SHOWN} cambios (el texto los incluye todos)`, `First ${SHOWN} changes (the text includes them all)`) : tr('Cambios', 'Changes'), headers: [tr('Antes', 'Before'), tr('Después', 'After')], rows: d.changes.slice(0, SHOWN).map((c) => [c.before || '—', c.after || '—']) }] : [],
      text: d.report,
    }));
    return r;
  },
});
