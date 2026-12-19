/**
 * Math Runner 3D question helpers (Part 2, 2026-12-18; the shared bank 2026-12-19): labels and the validator every
 * question passes before it reaches a gate. Templates are in ./bank.js.
 */
export const ri = (r, a, b) => a + Math.floor(r() * (b - a + 1));
export const pick = (r, list) => list[Math.floor(r() * list.length)];
export const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
export const lcm = (a, b) => Math.abs(a * b) / gcd(a, b);

/** A number as shown on a gate: a true minus sign, no float noise (0.1 + 0.2 → 0.3). */
export const lab = (v) => {
  if (typeof v === 'string') return v.replace(/^-/, '−');
  const n = Math.round(v * 1e6) / 1e6;
  return (n < 0 ? '−' : '') + String(Math.abs(n));
};

/** a/b in lowest terms, as a label: '3/4', '−1/2', or a whole number '2'. */
export const frac = (n, d) => {
  if (d < 0) { n = -n; d = -d; }
  const g = gcd(n, d);
  n /= g; d /= g;
  return d === 1 ? lab(n) : `${n < 0 ? '−' : ''}${Math.abs(n)}/${d}`;
};

/** The value of a label, where it has one (whole, decimal or fraction); otherwise null. */
export const valueOf = (label) => {
  const s = String(label).replace('−', '-').trim();
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  const m = s.match(/^(-?\d+)\/(\d+)$/);
  return m ? Number(m[1]) / Number(m[2]) : null;
};

/** An option as shown on a gate: an optional ₹ in front, a whole or decimal number, an optional unit after. */
export const OPTION = /^₹?\d+(\.\d+)?(°| cm²| cm)?$/;

/** Why a question cannot be used (empty list: it can). The 2026-12-19 rules: non-negative numbers only, no algebra. */
export const problems = (q) => {
  const out = [];
  if (!q || typeof q.q !== 'string' || q.q.length < 3) out.push('no question text');
  if (!Array.isArray(q?.options) || q.options.length !== 3) out.push('not three options');
  else {
    if (new Set(q.options).size !== 3) out.push('repeated option');
    if (q.options.filter((o) => o === q.answer).length !== 1) out.push('answer not exactly once');
    if (q.options[q.right] !== q.answer) out.push('right lane does not hold the answer');
    if (q.options.some((o) => !OPTION.test(String(o)))) out.push('an option is not a plain non-negative number');
  }
  if (/(^|[^\d)\s])\s*[−-]\s*\d/.test(q?.q || '')) out.push('a negative number in the question');
  if (/\b[a-wyz]\s*[=+]|\bx\s*[=+−]|[0-9]x\b/i.test(q?.q || '')) out.push('algebra in the question');
  if (!q?.explain || !q.explain.includes(q.answer)) out.push('explanation does not give the answer');
  if (!(q?.time >= 3.5 && q.time <= 10)) out.push('time out of range');
  if (![1, 2].includes(q?.difficulty)) out.push('not easy or medium');
  if (!q?.topic) out.push('no topic');
  return out;
};
