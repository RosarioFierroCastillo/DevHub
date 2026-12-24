import { fail, ok, type ToolResult } from '@/core/contracts';
import { toBase64, toHex } from '@/core/files/binary';
import { ES, type Tr } from '@/core/schema/schemaTool';

const COMMON = new Set('password contraseña contrasena 123456 12345678 123456789 qwerty abc123 111111 admin administrador welcome bienvenido letmein iloveyou tequiero monkey dragon master secreto usuario root test prueba mexico futbol america chivas sunshine princesa princess football baseball superman batman pokemon default changeme login hola teamo'.split(' '));
const RUNS = ['abcdefghijklmnopqrstuvwxyz', '01234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

export interface PasswordReport {
  score: 0 | 1 | 2 | 3 | 4;
  bits: number;
  length: number;
  findings: string[];
}

/** Documented heuristic: pool entropy counted once per predictable segment. An estimate, not a guarantee. */
export function evaluatePassword(password: string, tr: Tr = ES): ToolResult<PasswordReport> {
  if (!password) return fail('EMPTY', tr('Escribe una contraseña.', 'Enter a password.'));
  const chars = [...password];
  if (chars.length > 512) return fail('SIZE', tr('Máximo 512 caracteres.', 'At most 512 characters.'));
  const findings: string[] = [];
  const pool = (/[a-z]/.test(password) ? 26 : 0) + (/[A-Z]/.test(password) ? 26 : 0) + (/\d/.test(password) ? 10 : 0) + (/[ -/:-@[-`{-~]/.test(password) ? 33 : 0) + (/[^ -~]/.test(password) ? 60 : 0);
  const perChar = Math.log2(Math.max(pool, 2));
  const lower = password.toLowerCase();
  const plain = lower.replace(/[@4]/g, 'a').replace(/3/g, 'e').replace(/[1!]/g, 'i').replace(/0/g, 'o').replace(/[5$]/g, 's').replace(/7/g, 't');
  // Characters explained by a pattern contribute almost no entropy
  const covered = new Array<boolean>(password.length).fill(false);
  let patternBits = 0;
  const cover = (at: number, len: number, bits: number): boolean => {
    let fresh = false;
    for (let i = at; i < at + len; i++) {
      if (!covered[i]) fresh = true;
      covered[i] = true;
    }
    if (fresh) patternBits += bits;
    return fresh;
  };
  let word = false;
  for (const w of COMMON) {
    for (const src of [lower, plain]) {
      const at = src.indexOf(w);
      if (at >= 0 && w.length >= 4 && cover(at, w.length, 8)) word = true;
    }
  }
  if (word) findings.push(tr('Contiene una palabra o clave muy común.', 'Contains a very common word or password.'));
  let sequence = false;
  for (const run of [...RUNS, ...RUNS.map((r) => [...r].reverse().join(''))]) {
    for (let i = 0; i < lower.length - 2; i++) {
      let n = 3;
      if (!run.includes(lower.slice(i, i + n))) continue;
      while (i + n < lower.length && run.includes(lower.slice(i, i + n + 1))) n++;
      if (cover(i, n, 6)) sequence = true;
      i += n - 1;
    }
  }
  if (sequence) findings.push(tr('Tiene secuencias predecibles, como abc o 123.', 'Has predictable sequences such as abc or 123.'));
  let repeated = false;
  for (const m of lower.matchAll(/(.)\1{2,}/gs)) repeated = cover(m.index, m[0].length, 6) || repeated;
  for (const m of lower.matchAll(/(.{2,64}?)\1+/gs)) repeated = cover(m.index + m[1]!.length, m[0].length - m[1]!.length, 2) || repeated;
  if (repeated) findings.push(tr('Repite caracteres o bloques.', 'Repeats characters or blocks.'));
  let year = false;
  for (const m of password.matchAll(/(?:19|20)\d{2}/g)) year = cover(m.index, 4, 6) || year;
  if (year) findings.push(tr('Incluye un año.', 'Includes a year.'));
  const free = covered.filter((c) => !c).length;
  const bits = Math.round(Math.min(free * perChar + patternBits, chars.length * perChar));
  if (chars.length < 12) findings.push(tr('Es corta: usa 14 caracteres o más.', 'It is short: use 14 characters or more.'));
  if (findings.length === 0) findings.push(tr('No se detectaron patrones comunes.', 'No common patterns detected.'));
  const score = bits < 28 ? 0 : bits < 40 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4;
  return ok({ score, bits, length: chars.length, findings }, [tr('Es una estimación, no una garantía. No comprueba filtraciones conocidas. Usa una contraseña distinta en cada sitio.', 'This is an estimate, not a guarantee. It does not check known breaches. Use a different password on each site.')]);
}

export type KeyEncoding = 'hex' | 'base64' | 'base64url';

export function generateKeys(bits: number, count: number, encoding: KeyEncoding, tr: Tr = ES): ToolResult<string[]> {
  if (![128, 192, 256, 384, 512].includes(bits)) return fail('BITS', tr('Tamaño de clave no admitido.', 'Unsupported key size.'));
  if (!Number.isInteger(count) || count < 1 || count > 1000) return fail('COUNT', tr('Genera entre 1 y 1000 claves.', 'Generate between 1 and 1000 keys.'));
  return ok(Array.from({ length: count }, () => {
    const b = crypto.getRandomValues(new Uint8Array(bits / 8));
    if (encoding === 'hex') return toHex(b);
    const s = toBase64(b);
    return encoding === 'base64' ? s : s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }), [tr('Guárdalas en un gestor de secretos. Aquí no se conservan.', 'Store them in a secrets manager. They are not kept here.')]);
}
