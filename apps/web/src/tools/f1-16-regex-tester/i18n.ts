import type { SupportedLocale } from '@/core/contracts';

export const f116Messages: Record<SupportedLocale, Record<string, string>> = {
  'es-MX': {
    'f116.title': 'Probador Regex',
    'f116.description':
      'Evalúa expresiones regulares ECMAScript en un Web Worker aislado con control de timeout, grupos nombrados y vista previa de reemplazo.',
    'f116.dialectBadge': 'Dialecto: ECMAScript (RegExp) · Worker aislado (timeout 1000 ms)',
    'f116.pattern': 'Expresión regular (sin barras / /)',
    'f116.flags': 'Banderas (g, i, m, s, u, y, d)',
    'f116.testText': 'Texto de prueba',
    'f116.enableReplace': 'Habilitar vista previa de reemplazo',
    'f116.replaceTemplate': 'Plantilla de reemplazo ($1, $<nombre>, $$)',
    'f116.runBtn': 'Evaluar patrón',
    'f116.cancelBtn': 'Cancelar evaluación',
    'f116.matchesTitle': 'Coincidencias encontradas ({count})',
    'f116.noMatches': '0 coincidencias para el patrón actual.',
    'f116.colIndex': 'Índice',
    'f116.colMatch': 'Coincidencia',
    'f116.colGroups': 'Grupos capturados',
    'f116.replaceResult': 'Resultado del reemplazo',
  },
  en: {
    'f116.title': 'Regex Tester',
    'f116.description':
      'Evaluates ECMAScript regular expressions inside an isolated Web Worker with timeout protection, named capture groups, and replacement preview.',
    'f116.dialectBadge': 'Dialect: ECMAScript (RegExp) · Isolated Worker (1000 ms timeout)',
    'f116.pattern': 'Regular expression (without / / slashes)',
    'f116.flags': 'Flags (g, i, m, s, u, y, d)',
    'f116.testText': 'Test string',
    'f116.enableReplace': 'Enable replacement preview',
    'f116.replaceTemplate': 'Replacement template ($1, $<name>, $$)',
    'f116.runBtn': 'Evaluate pattern',
    'f116.cancelBtn': 'Cancel evaluation',
    'f116.matchesTitle': 'Matches found ({count})',
    'f116.noMatches': '0 matches for the current pattern.',
    'f116.colIndex': 'Range',
    'f116.colMatch': 'Match',
    'f116.colGroups': 'Capture groups',
    'f116.replaceResult': 'Replacement preview',
  },
};
