import { lab, pick, ri } from './util.js';

/**
 * Math Runner 3D's one shared question bank (2026-12-19, the user's final syllabus). Every player gets these,
 * whatever their class: fun mental maths, Easy (d = 1) and Medium (d = 2) only.
 *
 * The approved topics, exactly as listed — nothing else. No negative numbers, no algebra or variables, no ratios,
 * trigonometry, quadratics or complex fractions.
 *
 * A template is { id, topic, time: [easy s, medium s], make(rng, d) → { q, a, wrong: [...], explain, pre?, post? } }.
 * `a` and the wrong answers are numbers; `pre` / `post` are a unit shown with every option (₹75, 90°).
 * Each topic has several kinds of question, so a run rarely sees the same one twice.
 */
export const TOPICS = [
  'Addition and subtraction',
  'Multiplication and division',
  'Simple percentages',
  'Basic decimals',
  'Squares and cubes',
  'Basic geometry',
  'Number patterns',
  'BODMAS',
  'Time, money and measurements'
];

const five = (r, a, b) => ri(r, a, b) * 5;

export default [
  /* ── 1. Addition and subtraction ── */
  { id: 'add-sub', topic: TOPICS[0], time: [7, 9], make: (r, d) => {
    const add = r() < 0.5;
    if (d === 1) {
      if (add) { const a = five(r, 4, 30), b = five(r, 3, 20); return { q: `${a} + ${b} = ?`, a: a + b, wrong: [a + b + 10, a + b - 10, a + b + 5], explain: `${a} + ${b} = ${a + b}.` }; }
      const a = five(r, 10, 40), b = five(r, 2, a / 5 - 2);
      return { q: `${a} − ${b} = ?`, a: a - b, wrong: [a - b + 10, a - b - 10, a - b + 5], explain: `${a} − ${b} = ${a - b}.` };
    }
    if (add) { const a = ri(r, 105, 480), b = ri(r, 105, 480); return { q: `${a} + ${b} = ?`, a: a + b, wrong: [a + b - 10, a + b + 10, a + b - 100], explain: `${a} + ${b} = ${a + b} (remember to carry).` }; }
    const a = ri(r, 320, 900), b = ri(r, 115, a - 60);
    return { q: `${a} − ${b} = ?`, a: a - b, wrong: [a - b + 10, a - b - 10, a - b + 100], explain: `${a} − ${b} = ${a - b} (remember to borrow).` };
  } },

  /* ── 2. Multiplication and division ── */
  { id: 'mul-div', topic: TOPICS[1], time: [7, 9], make: (r, d) => {
    const mul = r() < 0.55;
    if (d === 1) {
      const a = ri(r, 2, 10), b = ri(r, 3, 10);
      if (mul) return { q: `${a} × ${b} = ?`, a: a * b, wrong: [a * (b + 1), a * (b - 1), a * b + 2], explain: `${a} × ${b} = ${a * b}.` };
      return { q: `${a * b} ÷ ${b} = ?`, a, wrong: [a + 1, a - 1, b], explain: `${b} × ${a} = ${a * b}, so ${a * b} ÷ ${b} = ${a}.` };
    }
    const a = ri(r, 11, 15), b = ri(r, 3, 12);
    if (mul) return { q: `${a} × ${b} = ?`, a: a * b, wrong: [a * b + 10, a * b - 10, a * (b + 1)], explain: `${a} × ${b} = ${a * b}.` };
    return { q: `${a * b} ÷ ${a} = ?`, a: b, wrong: [b + 1, b - 1, b + 2], explain: `${a} × ${b} = ${a * b}, so ${a * b} ÷ ${a} = ${b}.` };
  } },

  /* ── 3. Simple percentages ── */
  { id: 'pct', topic: TOPICS[2], time: [7, 9], make: (r, d) => {
    const p = d === 1 ? pick(r, [10, 50, 25, 100]) : pick(r, [20, 75, 5, 15, 30, 40]);
    const bases = { 10: [50, 80, 100, 120, 200, 300, 400, 500], 50: [20, 40, 60, 80, 100, 120, 200, 500], 25: [40, 80, 100, 200, 400], 100: [35, 60, 75, 150],
      20: [50, 100, 150, 200, 250, 300], 75: [40, 80, 100, 200, 400], 5: [100, 200, 300, 400, 600], 15: [100, 200, 300, 400], 30: [50, 100, 200, 300], 40: [50, 100, 150, 200] }[p];
    const base = pick(r, bases);
    const a = (base * p) / 100;
    return { q: `What is ${p}% of ${base}?`, a, wrong: [a * 10, a + 10, Math.max(1, a - 5), a * 2], explain: `${p}% means ${p} out of 100: ${base} × ${p} ÷ 100 = ${a}.` };
  } },

  /* ── 4. Basic decimals ── */
  { id: 'dec', topic: TOPICS[3], time: [7, 9], make: (r, d) => {
    const kind = ri(r, 0, 2);
    if (d === 1) {
      if (kind === 0) { const x = ri(r, 1, 6) + 0.5, y = ri(r, 1, 6) + 0.5; return { q: `${lab(x)} + ${lab(y)} = ?`, a: x + y, wrong: [x + y + 1, x + y - 1, x + y + 0.5], explain: `${lab(x)} + ${lab(y)} = ${lab(x + y)}.` }; }
      if (kind === 1) { const x = ri(r, 3, 9), y = ri(r, 1, x - 1) + 0.5; return { q: `${lab(x)}.0 − ${lab(y)} = ?`, a: x - y, wrong: [x - y + 1, x - y - 0.5, x - y + 0.5], explain: `${x}.0 − ${lab(y)} = ${lab(x - y)}.` }; }
      const x = ri(r, 1, 9) / 10;
      return { q: `${lab(x)} × 10 = ?`, a: x * 10, wrong: [x * 100, x, x * 10 + 1], explain: `× 10 moves the decimal point one place right: ${lab(x * 10)}.` };
    }
    if (kind === 0) { const x = ri(r, 11, 45) / 10, y = ri(r, 11, 45) / 10; const s = Math.round((x + y) * 10) / 10; return { q: `${lab(x)} + ${lab(y)} = ?`, a: s, wrong: [s + 1, Math.round((s + 0.1) * 10) / 10, Math.round((s - 0.1) * 10) / 10], explain: `Line up the decimal points: ${lab(x)} + ${lab(y)} = ${lab(s)}.` }; }
    if (kind === 1) { const x = ri(r, 2, 9) + 0.25, y = ri(r, 1, 6) / 10 + 0.5; if (y >= x) return null; const s = Math.round((x - y) * 100) / 100; return { q: `${lab(x)} − ${lab(y)} = ?`, a: s, wrong: [Math.round((s + 0.1) * 100) / 100, Math.round((s + 1) * 100) / 100, Math.round((s - 0.05) * 100) / 100], explain: `${lab(x)} − ${lab(y)} = ${lab(s)}.` }; }
    const x = ri(r, 12, 95) / 10; const k = pick(r, [10, 100]); const s = Math.round(x * k);
    return { q: `${lab(x)} × ${k} = ?`, a: s, wrong: [k === 10 ? s * 10 : s / 10, s + k, Math.round(x * 10 + k)], explain: `× ${k} moves the decimal point ${k === 10 ? 'one place' : 'two places'} right: ${s}.` };
  } },

  /* ── 5. Squares and cubes ── */
  { id: 'sq-cube', topic: TOPICS[4], time: [7, 9], make: (r, d) => {
    const kind = d === 1 ? (r() < 0.75 ? 'sq' : 'cube') : pick(r, ['sq', 'cube', 'root']);
    if (kind === 'sq') { const n = d === 1 ? ri(r, 2, 10) : ri(r, 11, 15); return { q: `What is ${n}²?`, a: n * n, wrong: [2 * n, (n + 1) * (n + 1), n * n - n], explain: `${n}² means ${n} × ${n} = ${n * n}.` }; }
    if (kind === 'cube') { const n = d === 1 ? ri(r, 1, 3) : ri(r, 4, 6); return { q: `What is ${n}³?`, a: n ** 3, wrong: [3 * n, n * n, (n + 1) ** 3], explain: `${n}³ means ${n} × ${n} × ${n} = ${n ** 3}.` }; }
    const n = ri(r, 4, 15);
    return { q: `What is the square root of ${n * n}?`, a: n, wrong: [n + 1, n - 1, (n * n) / 2], explain: `${n} × ${n} = ${n * n}, so the square root of ${n * n} is ${n}.` };
  } },

  /* ── 6. Basic geometry ── */
  { id: 'geo', topic: TOPICS[5], time: [7, 9], make: (r, d) => {
    if (d === 1) {
      if (r() < 0.6) {
        const [shape, n] = pick(r, [['triangle', 3], ['square', 4], ['rectangle', 4], ['pentagon', 5], ['hexagon', 6], ['octagon', 8]]);
        return { q: `How many sides does ${shape === 'octagon' ? 'an' : 'a'} ${shape} have?`, a: n, wrong: [n + 1, n - 1, n + 2], explain: `${shape === 'octagon' ? 'An' : 'A'} ${shape} has ${n} sides.` };
      }
      const [name, deg] = pick(r, [['a right angle', 90], ['a straight line', 180], ['a full turn', 360], ['a half turn', 180], ['a quarter turn', 90]]);
      return { q: `How many degrees are in ${name}?`, a: deg, post: '°', wrong: deg === 90 ? [180, 45, 100] : deg === 180 ? [90, 360, 120] : [180, 270, 300], explain: `${name[0].toUpperCase()}${name.slice(1)} is ${deg}°.` };
    }
    const kind = ri(r, 0, 3);
    if (kind === 0) { const s = ri(r, 3, 15); return { q: `A square has sides of ${s} cm. What is its perimeter?`, a: 4 * s, post: ' cm', wrong: [s * s, 2 * s, 4 * s + 4], explain: `Perimeter = 4 × ${s} = ${4 * s} cm.` }; }
    if (kind === 1) { const l = ri(r, 4, 12), w = ri(r, 2, l - 1); return { q: `A rectangle is ${l} cm by ${w} cm. What is its area?`, a: l * w, post: ' cm²', wrong: [2 * (l + w), l + w, l * w + l], explain: `Area = length × width = ${l} × ${w} = ${l * w} cm².` }; }
    if (kind === 2) { const l = ri(r, 4, 15), w = ri(r, 2, l - 1); return { q: `A rectangle is ${l} cm by ${w} cm. What is its perimeter?`, a: 2 * (l + w), post: ' cm', wrong: [l * w, l + w, 2 * l + w], explain: `Perimeter = 2 × (${l} + ${w}) = ${2 * (l + w)} cm.` }; }
    const a = five(r, 6, 16), b = five(r, 6, 34 - a / 5 - 2); const c = 180 - a - b;
    if (c <= 0) return null;
    return { q: `Two angles of a triangle are ${a}° and ${b}°. What is the third?`, a: c, post: '°', wrong: [360 - a - b, c + 10, 90 - Math.min(c, 80)], explain: `Angles in a triangle add to 180°: 180 − ${a} − ${b} = ${c}°.` };
  } },

  /* ── 7. Number patterns ── */
  { id: 'pattern', topic: TOPICS[6], time: [7, 9], make: (r, d) => {
    let seq, next, rule;
    if (d === 1) {
      const step = pick(r, [2, 3, 5, 10]); const start = step * ri(r, 1, 4);
      seq = [0, 1, 2, 3].map((i) => start + i * step); next = start + 4 * step; rule = `add ${step} each time`;
      return { q: `${seq.join(', ')}, ?`, a: next, wrong: [next + step, next - 1, next + 1], explain: `The pattern is to ${rule}: ${seq[3]} + ${step} = ${next}.` };
    }
    const kind = ri(r, 0, 3);
    if (kind === 0) { const s = ri(r, 2, 5); seq = [s, s * 2, s * 4, s * 8]; next = s * 16; return { q: `${seq.join(', ')}, ?`, a: next, wrong: [s * 12, s * 10, next + s], explain: `Each number doubles: ${seq[3]} × 2 = ${next}.` }; }
    if (kind === 1) { const n = ri(r, 1, 4); seq = [0, 1, 2, 3].map((i) => (n + i) ** 2); next = (n + 4) ** 2; return { q: `${seq.join(', ')}, ?`, a: next, wrong: [next - 1, seq[3] + (seq[3] - seq[2]), next + n + 4], explain: `These are square numbers: ${n + 4} × ${n + 4} = ${next}.` }; }
    if (kind === 2) { const step = pick(r, [4, 5, 6, 7, 9]); const start = step * ri(r, 6, 10); seq = [0, 1, 2, 3].map((i) => start - i * step); next = start - 4 * step; return { q: `${seq.join(', ')}, ?`, a: next, wrong: [next + 1, next - 1, next - step], explain: `Take away ${step} each time: ${seq[3]} − ${step} = ${next}.` }; }
    const s = ri(r, 1, 5); seq = [s, s + 1, s + 3, s + 6]; next = s + 10;
    return { q: `${seq.join(', ')}, ?`, a: next, wrong: [s + 9, s + 12, s + 8], explain: `The gaps grow by one each time (+1, +2, +3, +4): ${seq[3]} + 4 = ${next}.` };
  } },

  /* ── 8. BODMAS ── */
  { id: 'bodmas', topic: TOPICS[7], time: [8, 10], make: (r, d) => {
    if (d === 1) {
      const a = ri(r, 2, 9), b = ri(r, 2, 6), c = ri(r, 2, 6);
      if (r() < 0.5) return { q: `${a} + ${b} × ${c} = ?`, a: a + b * c, wrong: [(a + b) * c, a + b + c, a + b * c + 1], explain: `Multiply first: ${b} × ${c} = ${b * c}, then ${a} + ${b * c} = ${a + b * c}.` };
      return { q: `${b} × ${c} + ${a} = ?`, a: b * c + a, wrong: [b * (c + a), b + c + a, b * c + a - 1], explain: `Multiply first: ${b} × ${c} = ${b * c}, then add ${a}: ${b * c + a}.` };
    }
    const kind = ri(r, 0, 2);
    if (kind === 0) { const c = ri(r, 2, 6), q0 = ri(r, 2, 8), a = ri(r, 1, c * q0 - 1), b = c * q0 - a; return { q: `(${a} + ${b}) ÷ ${c} = ?`, a: q0, wrong: [a + b / c, q0 + 1, a + b], explain: `Brackets first: ${a} + ${b} = ${a + b}, then ${a + b} ÷ ${c} = ${q0}.` }; }
    if (kind === 1) { const b = ri(r, 2, 6), q0 = ri(r, 2, 9), c = ri(r, 2, 9); const a = b * q0; return { q: `${a} ÷ ${b} + ${c} = ?`, a: q0 + c, wrong: [a / (b + c) === Math.floor(a / (b + c)) ? a / (b + c) : q0 + c + 2, q0 + c - 1, q0 * c], explain: `Divide first: ${a} ÷ ${b} = ${q0}, then ${q0} + ${c} = ${q0 + c}.` }; }
    const a = ri(r, 2, 6), b = ri(r, 6, 12), c = ri(r, 1, b - 2);
    return { q: `${a} × (${b} − ${c}) = ?`, a: a * (b - c), wrong: [a * b - c, a * (b - c) + a, a * b], explain: `Brackets first: ${b} − ${c} = ${b - c}, then ${a} × ${b - c} = ${a * (b - c)}.` };
  } },

  /* ── 9. Time, money and measurements ── */
  { id: 'measure', topic: TOPICS[8], time: [7, 9], make: (r, d) => {
    if (d === 1) {
      const kind = ri(r, 0, 5); const n = ri(r, 2, 5);
      if (kind === 0) return { q: `How many minutes are in ${n} hours?`, a: 60 * n, wrong: [100 * n, 60 * n + 30, 60 * (n - 1)], explain: `1 hour = 60 minutes, so ${n} hours = ${60 * n} minutes.` };
      if (kind === 1) return { q: `How many days are in ${n} weeks?`, a: 7 * n, wrong: [5 * n, 7 * n + 7, 7 * n - 1], explain: `1 week = 7 days, so ${n} weeks = ${7 * n} days.` };
      if (kind === 2) return { q: `How many centimetres are in ${n} metres?`, a: 100 * n, wrong: [10 * n, 1000 * n, 100 * n + 10], explain: `1 metre = 100 cm, so ${n} metres = ${100 * n} cm.` };
      if (kind === 3) { const a = five(r, 4, 20), b = five(r, 2, 15); return { q: `₹${a} + ₹${b} = ?`, a: a + b, pre: '₹', wrong: [a + b + 10, a + b - 5, a + b + 5], explain: `₹${a} + ₹${b} = ₹${a + b}.` }; }
      if (kind === 4) return { q: `How many grams are in ${n} kilograms?`, a: 1000 * n, wrong: [100 * n, 10000 * n, 1000 * n + 100], explain: `1 kg = 1000 g, so ${n} kg = ${1000 * n} g.` };
      return { q: `How many months are in ${n} years?`, a: 12 * n, wrong: [10 * n, 12 * n + 12, 12 * n - 2], explain: `1 year = 12 months, so ${n} years = ${12 * n} months.` };
    }
    const kind = ri(r, 0, 4);
    if (kind === 0) { const h = ri(r, 1, 4) + 0.5; return { q: `How many minutes are in ${lab(h)} hours?`, a: h * 60, wrong: [h * 100, Math.floor(h) * 60 + 50, h * 60 + 30], explain: `${lab(h)} × 60 = ${h * 60} minutes.` }; }
    if (kind === 1) { const pay = pick(r, [100, 200, 500]); const cost = ri(r, 11, pay / 5 - 1) * 5 - pick(r, [0, 2, 3]); return { q: `You pay ₹${pay} for something that costs ₹${cost}. How much change?`, a: pay - cost, pre: '₹', wrong: [pay - cost + 10, pay - cost - 10, pay - cost + 1], explain: `Change = ₹${pay} − ₹${cost} = ₹${pay - cost}.` }; }
    if (kind === 2) { const price = five(r, 2, 9), qty = ri(r, 3, 8); return { q: `One pen costs ₹${price}. How much do ${qty} pens cost?`, a: price * qty, pre: '₹', wrong: [price * qty + price, price + qty, price * qty - 5], explain: `${qty} × ₹${price} = ₹${price * qty}.` }; }
    if (kind === 3) { const a = five(r, 5, 11), b = five(r, 5, 11); return { q: `A film is ${a} minutes, then ${b} minutes of adverts. How many minutes in all?`, a: a + b, wrong: [a + b + 10, a + b - 5, a + b + 15], explain: `${a} + ${b} = ${a + b} minutes.` }; }
    const km = ri(r, 1, 4) + 0.5;
    return { q: `How many metres are in ${lab(km)} km?`, a: km * 1000, wrong: [km * 100, km * 10000, km * 1000 + 100], explain: `1 km = 1000 m, so ${lab(km)} km = ${km * 1000} m.` };
  } }
];
