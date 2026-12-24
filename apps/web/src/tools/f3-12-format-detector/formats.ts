import type { L } from '@/core/schema/schemaTool';

/** Label and suggested tools (slugs) for each format */
export const FORMATS = {
  json: { label: ['JSON', 'JSON'], tools: ['json-formatter', 'json-viewer', 'json-a-sql', 'json-a-excel', 'json-a-clases-csharp', 'conversor-json-xml'] },
  jsonl: { label: ['JSON por líneas', 'JSON Lines'], tools: ['analizador-logs', 'json-formatter'] },
  xml: { label: ['XML', 'XML'], tools: ['xml-formatter', 'conversor-json-xml'] },
  html: { label: ['HTML', 'HTML'], tools: ['minificador', 'escapador-cadenas'] },
  sql: { label: ['SQL', 'SQL'], tools: ['formateador-sql', 'comparador-estructuras-sql'] },
  csv: { label: ['Tabla (CSV)', 'Table (CSV)'], tools: ['excel-csv-a-insert-sql', 'csv-a-excel', 'comparador-tablas', 'reparador-csv'] },
  base64: { label: ['Base64', 'Base64'], tools: ['base64'] },
  hex: { label: ['Hexadecimal o hash', 'Hexadecimal or hash'], tools: ['hash-archivos'] },
  jwt: { label: ['Token JWT', 'JWT token'], tools: ['jwt-decoder'] },
  certificate: { label: ['Certificado', 'Certificate'], tools: ['analizador-certificados'] },
  date: { label: ['Fechas', 'Dates'], tools: ['fechas-sql', 'dias-habiles', 'conversor-utc-zonas'] },
  timestamp: { label: ['Unix timestamp', 'Unix timestamp'], tools: ['unix-timestamp'] },
  guid: { label: ['GUID', 'GUID'], tools: ['generador-in-sql', 'generador-guid'] },
  cron: { label: ['Expresión cron', 'Cron expression'], tools: ['cron-builder'] },
  ip: { label: ['Direcciones IP', 'IP addresses'], tools: ['calculadora-subredes', 'ordenar-lineas'] },
  url: { label: ['Direcciones web', 'Web addresses'], tools: ['generador-curl', 'ordenar-lineas'] },
  log: { label: ['Log', 'Log'], tools: ['analizador-logs', 'analizador-errores', 'limpiador-logs', 'anonimizador'] },
  list: { label: ['Lista de valores', 'List of values'], tools: ['generador-in-sql', 'eliminar-duplicados', 'comparador-listas', 'ordenar-lineas'] },
} as const satisfies Record<string, { label: L; tools: readonly string[] }>;

export type DetectedFormat = keyof typeof FORMATS;
