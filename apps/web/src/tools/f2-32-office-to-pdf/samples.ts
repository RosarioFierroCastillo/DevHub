import { PackageWriter } from '@/core/office/package';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

export function sampleDocx(): Uint8Array {
  const w = new PackageWriter();
  const p = (text: string, props = '', run = '') => `<w:p><w:pPr>${props}</w:pPr><w:r><w:rPr>${run}</w:rPr><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
  const cell = (t: string, right = false, bold = false) => `<w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr>${p(t, right ? '<w:jc w:val="right"/>' : '', bold ? '<w:b/>' : '')}</w:tc>`;
  const line = (n: string) => `<w:${n} w:val="single" w:sz="4" w:space="0" w:color="808080"/>`;
  const rows = [['Concepto', 'Importe'], ['Diseño', '$4,500.00'], ['Instalación', '$2,300.00']].map((r, i) => `<w:tr>${cell(r[0]!, false, i === 0)}${cell(r[1]!, true, i === 0)}</w:tr>`).join('');
  w.relate('', 'officeDocument', 'word/document.xml');
  w.part('word/document.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml', `<w:document xmlns:w="${W}"><w:body>${p('Propuesta de trabajo', '<w:spacing w:after="200"/>', '<w:b/><w:sz w:val="40"/>')}${p('Este documento de ejemplo muestra un título, un párrafo justificado y una tabla con importes, para que veas cómo queda en PDF.', '<w:spacing w:after="160" w:line="276" w:lineRule="auto"/><w:jc w:val="both"/>', '<w:sz w:val="22"/>')}<w:tbl><w:tblPr><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(line).join('')}</w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid>${rows}</w:tbl>${p('')}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return w.build();
}

export function samplePptx(): Uint8Array {
  const w = new PackageWriter();
  const main = 'ppt/presentation.xml';
  const slide = 'ppt/slides/slide1.xml';
  const box = (id: number, text: string, y: number, h: number, size: number, extra = '') => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Texto ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="914400" y="${y}"/><a:ext cx="10363200" cy="${h}"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst/></a:prstGeom>${extra}</p:spPr><p:txBody><a:bodyPr anchor="ctr"/><a:lstStyle/><a:p><a:pPr algn="ctr"/><a:r><a:rPr lang="es-MX" sz="${size}" b="1"/><a:t>${text}</a:t></a:r></a:p></p:txBody></p:sp>`;
  w.relate('', 'officeDocument', main);
  w.part(slide, 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml', `<p:sld xmlns:a="${A}" xmlns:p="${P}" xmlns:r="${R}"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${box(2, 'Plan de trabajo', 1371600, 1371600, 4400, '<a:solidFill><a:srgbClr val="D9E6F7"/></a:solidFill>')}${box(3, 'Ejemplo de presentación', 3200400, 914400, 2400)}</p:spTree></p:cSld></p:sld>`);
  w.part(main, 'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml', `<p:presentation xmlns:a="${A}" xmlns:p="${P}" xmlns:r="${R}"><p:sldIdLst><p:sldId id="256" r:id="${w.relate(main, 'slide', 'slides/slide1.xml')}"/></p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`);
  return w.build();
}

export const SAMPLE_MARKDOWN = `# Minuta de la reunión

Asistieron **todas las áreas**. Se revisó el avance y se acordó lo siguiente:

1. Entregar los planos el lunes
2. Confirmar precios con el proveedor

| Tarea | Responsable | Fecha |
| --- | --- | --- |
| Planos | Diseño | 12 de enero |
| Compras | Administración | 15 de enero |

> Próxima reunión: viernes a las 10:00.
`;
