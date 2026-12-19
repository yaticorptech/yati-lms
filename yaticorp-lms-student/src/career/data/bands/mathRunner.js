/**
 * Math Runner 3D (2026-12-18, the user's pick for Rising Brains · Math & Speed): a runner speeds down a three-lane
 * track; every gate carries a question and three answers, and the runner must be in the right lane when it arrives.
 *
 * Pure and seeded, like the other band files: `runnerConfig` sets a level, `makeRunnerLevel(rng, cfg)` deals its gates,
 * and a test checks every gate has exactly one right lane. Every answer is a whole number.
 *
 * Age based: 'intermediate' (Classes 6–8) and 'analytical' (Classes 9–10), each harder with difficulty and level.
 */
import { intBetween, pick, shuffle } from '../seeded.js';

const clampN = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const t01 = (levelNo) => clampN(((levelNo || 1) - 1) / 29, 0, 1);
const diffOf = (d) => clampN(d || 1, 1, 3);

export const runnerBand = (ageBand) => (ageBand === 'analytical' || ageBand === 'advanced' ? 'analytical' : 'intermediate');

/* Question makers: each returns { q, answer, near } — near is a list of tempting wrong answers (common slips). */
const M = {
  // Classes 6–8
  times: (r, hard) => { const a = intBetween(r, hard ? 6 : 3, hard ? 15 : 12), b = intBetween(r, hard ? 6 : 3, 12); return { q: `${a} × ${b}`, answer: a * b, near: [a * b + a, a * b - b, a * (b + 1) - 1] }; },
  divide: (r, hard) => { const b = intBetween(r, 3, hard ? 15 : 12), a = intBetween(r, 3, 12); return { q: `${a * b} ÷ ${b}`, answer: a, near: [a + 1, a - 1, a + 2] }; },
  addBig: (r, hard) => { const a = intBetween(r, hard ? 120 : 25, hard ? 480 : 95), b = intBetween(r, hard ? 60 : 15, hard ? 390 : 85); return { q: `${a} + ${b}`, answer: a + b, near: [a + b + 10, a + b - 10, a + b + 1] }; },
  subBig: (r, hard) => { const b = intBetween(r, hard ? 60 : 15, hard ? 290 : 75), a = b + intBetween(r, 12, hard ? 300 : 80); return { q: `${a} − ${b}`, answer: a - b, near: [a - b + 10, a - b - 10, a - b + 2] }; },
  fractionOf: (r, hard) => { const d = pick(r, hard ? [3, 4, 5, 6, 8] : [2, 3, 4, 5]), n = hard ? intBetween(r, 2, d - 1) : 1, k = intBetween(r, 2, 12); return { q: `${n}/${d} of ${d * k}`, answer: n * k, near: [k, n * k + k, d * k - n * k] }; },
  percentEasy: (r) => { const p = pick(r, [10, 20, 25, 50, 75]), base = pick(r, [20, 40, 60, 80, 120, 160, 200, 240]); return { q: `${p}% of ${base}`, answer: (p * base) / 100, near: [(p * base) / 100 + 10, base - (p * base) / 100, (p * base) / 100 + 5] }; },
  squares: (r, hard) => { const a = intBetween(r, 4, hard ? 20 : 13); return { q: `${a}²`, answer: a * a, near: [a * 2, a * a + a, (a + 1) * (a + 1)] }; },
  bodmas: (r, hard) => { const a = intBetween(r, 2, 9), b = intBetween(r, 2, 9), c = intBetween(r, 2, hard ? 12 : 9); return { q: `${a} + ${b} × ${c}`, answer: a + b * c, near: [(a + b) * c, a + b + c, a * b + c] }; },
  negatives: (r) => { const a = intBetween(r, 3, 15), b = intBetween(r, a + 2, a + 20); return { q: `${a} − ${b}`, answer: a - b, near: [b - a, a - b - 2, a - b + 2] }; },
  decimals10: (r) => { const a = intBetween(r, 12, 99) / 10, k = pick(r, [10, 100]); return { q: `${a} × ${k}`, answer: Math.round(a * k), near: [Math.round(a * k * 10), Math.round(a * k / 10), Math.round(a * k) + 1] }; },
  // Classes 9–10
  percent: (r, hard) => { const p = pick(r, hard ? [12, 15, 35, 45, 65, 120] : [5, 15, 30, 40, 60]), base = pick(r, [20, 40, 60, 80, 120, 140, 180, 200, 300]); const ans = (p * base) / 100; return Number.isInteger(ans) ? { q: `${p}% of ${base}`, answer: ans, near: [ans + 6, ans - 3, base - ans] } : null; },
  powers: (r, hard) => { const b = pick(r, hard ? [2, 3, 4, 5] : [2, 3, 10]), e = b === 2 ? intBetween(r, 4, hard ? 9 : 7) : b === 10 ? intBetween(r, 2, 4) : intBetween(r, 2, hard ? 4 : 3); return { q: `${b}^${e}`, answer: b ** e, near: [b * e, b ** (e - 1), b ** e + b] }; },
  roots: (r, hard) => { const a = intBetween(r, 4, hard ? 25 : 15); return { q: `√${a * a}`, answer: a, near: [a + 1, a - 1, a * 2] }; },
  linear: (r, hard) => { const x = intBetween(r, 2, 12), a = intBetween(r, 2, hard ? 9 : 6), b = intBetween(r, 1, 20); return { q: `${a}x + ${b} = ${a * x + b}, x = ?`, answer: x, near: [x + 1, x - 1, a * x] }; },
  ratio: (r) => { const a = intBetween(r, 1, 5), b = intBetween(r, 1, 5), k = intBetween(r, 3, 12); if (a === b) return null; return { q: `${a * k + b * k} in ratio ${a}:${b}, bigger part`, answer: Math.max(a, b) * k, near: [Math.min(a, b) * k, Math.max(a, b) * k + k, (a + b) * k / 2] }; },
  negMul: (r) => { const a = intBetween(r, 2, 12), b = intBetween(r, 2, 12); return pick(r, [0, 1]) ? { q: `−${a} × ${b}`, answer: -a * b, near: [a * b, -a * b - a, -(a + b)] } : { q: `−${a} × −${b}`, answer: a * b, near: [-a * b, a * b + b, a + b] }; },
  bodmas2: (r, hard) => { const a = intBetween(r, 2, 9), b = intBetween(r, 2, 9), c = intBetween(r, 2, 6); return hard ? { q: `(${a} + ${b})² − ${c}`, answer: (a + b) ** 2 - c, near: [a * a + b * b - c, (a + b) * 2 - c, (a + b) ** 2 + c] } : { q: `${a * c} ÷ ${c} + ${b} × 2`, answer: a + b * 2, near: [(a + b) * 2, a + b, a * 2 + b] }; },
  mean: (r) => { const n = 4, m = intBetween(r, 5, 30); const xs = Array.from({ length: n - 1 }, () => m + intBetween(r, -6, 6)); xs.push(m * n - xs.reduce((s, v) => s + v, 0)); if (xs[3] < 0) return null; return { q: `mean of ${xs.join(', ')}`, answer: m, near: [m + 1, m - 1, m * 2] }; }
};

const MIX = {
  intermediate: [
    ['times', 'divide', 'addBig', 'subBig', 'percentEasy', 'squares'],
    ['times', 'divide', 'fractionOf', 'percentEasy', 'squares', 'bodmas', 'decimals10'],
    ['times', 'fractionOf', 'percentEasy', 'bodmas', 'negatives', 'decimals10', 'squares']
  ],
  analytical: [
    ['times', 'squares', 'percent', 'roots', 'bodmas', 'negMul'],
    ['percent', 'powers', 'roots', 'linear', 'negMul', 'bodmas2', 'fractionOf'],
    ['percent', 'powers', 'linear', 'ratio', 'bodmas2', 'mean', 'negMul']
  ]
};

/** A level: how many gates, how fast the track runs, and which questions come up. */
export const runnerConfig = (ageBand, difficulty = 1, levelNo = 1) => {
  const band = runnerBand(ageBand);
  const d = diffOf(difficulty);
  const t = t01(levelNo);
  const older = band === 'analytical';
  return {
    band, difficulty: d,
    gates: 10 + d * 2,                                   // 12, 14, 16
    hearts: 3,
    // seconds a gate takes to reach the runner: less with level and difficulty, more for the harder older-band maths
    gateSeconds: +(Math.max(3.4, (older ? 7.2 : 6.6) - t * 1.6 - (d - 1) * 0.7)).toFixed(2),
    makers: MIX[band][d - 1],
    hard: t >= 0.5 || d === 3
  };
};

/** Three lanes; the right answer sits in one of them, the other two are the nearest tempting slips. */
export const makeGate = (rng, cfg) => {
  for (let tries = 0; tries < 40; tries += 1) {
    const g = M[pick(rng, cfg.makers)](rng, cfg.hard);
    if (!g || !Number.isInteger(g.answer)) continue;
    const wrong = [...new Set(g.near.filter((v) => Number.isInteger(v) && v !== g.answer))];
    let spread = 2;
    while (wrong.length < 2) { const v = g.answer + (rng() < 0.5 ? -spread : spread); if (v !== g.answer && !wrong.includes(v)) wrong.push(v); spread += 1; }
    const lanes = shuffle(rng, [g.answer, ...shuffle(rng, wrong).slice(0, 2)]);
    return { q: g.q, answer: g.answer, lanes, right: lanes.indexOf(g.answer) };
  }
  throw new Error('math-runner: could not build a gate');
};

export const makeRunnerLevel = (rng, cfg) => {
  const out = [];
  while (out.length < cfg.gates) {
    const g = makeGate(rng, cfg);
    if (out.length && out[out.length - 1].q === g.q) continue;
    out.push(g);
  }
  return out;
};

/** Points for a right gate: 10, plus 2 per gate of streak (up to +10). */
export const gatePoints = (streak) => 10 + Math.min(10, 2 * Math.max(0, streak - 1));
export const maxPoints = (gates) => Array.from({ length: gates }, (_, i) => gatePoints(i + 1)).reduce((s, v) => s + v, 0);
