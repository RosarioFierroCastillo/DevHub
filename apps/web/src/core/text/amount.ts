/**
 * Reads an amount of money as whole cents. Accepts "$1,250.50", "1250.5" or "1 250.50 MXN".
 * Null when it is not clear, such as "1.250,50" or an amount with three decimals.
 */
export function parseCents(text: string): bigint | null {
  const clean = text.trim().replace(/^(mxn|usd|eur|us|mx)?\s*[$€]?\s*/i, '').replace(/\s*(mxn|usd|eur|pesos?|d[oó]lares?|euros?|m\.?\s?n\.?)?\s*$/i, '');
  const m = /^(\d+|\d{1,3}(?:[, \u00a0]\d{3})+)(?:\.(\d{0,2})0*)?$/.exec(clean);
  if (!m || m[1]!.length > 25) return null;
  return BigInt(m[1]!.replace(/\D/g, '')) * 100n + BigInt((m[2] ?? '').padEnd(2, '0'));
}

export function formatCents(cents: bigint): string {
  const [sign, n] = cents < 0n ? ['-', -cents] : ['', cents];
  return `${sign}$${String(n / 100n).replace(/\B(?=(\d{3})+$)/g, ',')}.${String(n % 100n).padStart(2, '0')}`;
}

/** a × b ÷ c, rounded to the nearest cent */
export function share(a: bigint, b: bigint, c: bigint): bigint {
  return (a * b * 2n + c) / (c * 2n);
}
