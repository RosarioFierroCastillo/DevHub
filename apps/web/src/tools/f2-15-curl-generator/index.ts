import { defineSchemaTool, mapResult } from '@/core/schema/schemaTool';
import type { CurlShell } from './engine';

export const f215Tool = defineSchemaTool({
  id: 'F2-15', slug: 'generador-curl', category: 'ops-diagnostics', phase: 2,
  title: ['Generador cURL', 'cURL generator'],
  description: ['Arma comandos cURL con el escape correcto para cada consola. No envía solicitudes ni guarda tokens.', 'Builds cURL commands with correct escaping for each shell. It sends no requests and stores no tokens.'],
  keywords: ['curl', 'http', 'api', 'request', 'headers', 'postman'],
  icon: 'SquareTerminal', required: ['url'], sensitive: true, fileName: 'curl.txt',
  fields: [
    { key: 'shell', kind: 'select', label: ['Consola', 'Shell'], options: [['bash', ['Bash / Linux / macOS', 'Bash / Linux / macOS']], ['powershell5', ['Windows PowerShell 5.1', 'Windows PowerShell 5.1']], ['powershell7', ['PowerShell 7.3 o posterior', 'PowerShell 7.3 or later']], ['cmd', ['CMD de Windows', 'Windows CMD']]] },
    { key: 'method', kind: 'select', label: ['Método', 'Method'], options: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].map((m) => [m, [m, m]] as const) },
    { key: 'url', kind: 'text', label: ['URL', 'URL'], placeholder: 'https://api.example.com/v1/items' },
    { key: 'follow', kind: 'checkbox', label: ['Seguir redirecciones', 'Follow redirects'] },
    { key: 'headers', kind: 'textarea', label: ['Encabezados', 'Headers'], rows: 6, placeholder: 'Accept: application/json' },
    { key: 'body', kind: 'textarea', label: ['Cuerpo', 'Body'], rows: 6 },
  ],
  sample: () => ({ method: 'POST', url: 'https://api.example.com/v1/clientes?activo=true', headers: 'Content-Type: application/json\nAuthorization: Bearer TOKEN_DE_EJEMPLO', body: '{"nombre": "O\'Neil", "saldo": 50}' }),
  run: async (v, { tr }) => {
    const { generateCurl } = await import('./engine');
    return mapResult(generateCurl({ url: v.str('url'), method: v.str('method'), headers: v.str('headers'), body: v.str('body'), shell: v.str('shell') as CurlShell, followRedirects: v.bool('follow') }, tr), (text) => ({ text }));
  },
});
