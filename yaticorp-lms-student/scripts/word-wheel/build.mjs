/**
 * Builds Word Wheel Trek's levels ahead of time (2026-12-11, the user): node scripts/word-wheel/build.mjs
 *
 * For each level: a root word (5–7 letters) gives the wheel its letters; every word in the word book (./words.txt)
 * that those letters can spell is a candidate; a backtracking-free, many-tries crossword placer fits as many of them
 * as it can, crossing, on a board no bigger than 9 × 9 (a phone's width). The words left over are the level's bonus
 * words. Levels get harder as they go: more letters on the wheel and more words on the board.
 *
 * Writes src/career/data/bands/wordWheelLevels.js. tests/games/wordWheel.test.js checks every level it writes.
 */
import fs from 'node:fs';

const here = new URL('.', import.meta.url);
const OUT = new URL('../../src/career/data/bands/wordWheelLevels.js', here);
const MAX_SIDE = 9;

const WORDS = [...new Set(fs.readFileSync(new URL('words.txt', here), 'utf8').split('\n')
  .filter((l) => !l.startsWith('#')).join(' ').split(/\s+/).map((w) => w.trim().toLowerCase())
  .filter((w) => /^[a-z]{3,7}$/.test(w)))];

// A small seeded random (mulberry32), so a rebuild gives the same levels.
const rng = (() => { let a = 20261211; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
const shuffle = (xs) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const counts = (w) => { const m = {}; for (const ch of w) m[ch] = (m[ch] || 0) + 1; return m; };
const fits = (w, have) => { const m = counts(w); return Object.keys(m).every((k) => (have[k] || 0) >= m[k]); };

/** Lays `words` (the root first) on a crossword; returns the placed words or null. One randomised greedy pass. */
function layout(words) {
  const grid = new Map(); // "r,c" → { ch, a: bool, d: bool }
  const placed = [];
  const at = (r, c) => grid.get(`${r},${c}`);
  const put = (w, r, c, dir) => {
    for (let i = 0; i < w.length; i += 1) {
      const rr = dir === 'd' ? r + i : r; const cc = dir === 'a' ? c + i : c;
      const k = `${rr},${cc}`; const cell = grid.get(k) || { ch: w[i], a: false, d: false };
      cell[dir] = true; grid.set(k, cell);
    }
    placed.push([w, r, c, dir]);
  };
  const box = () => { let r0 = Infinity; let r1 = -Infinity; let c0 = Infinity; let c1 = -Infinity; for (const k of grid.keys()) { const [r, c] = k.split(',').map(Number); r0 = Math.min(r0, r); r1 = Math.max(r1, r); c0 = Math.min(c0, c); c1 = Math.max(c1, c); } return { r0, r1, c0, c1 }; };
  const ok = (w, r, c, dir) => {
    const dr = dir === 'd' ? 1 : 0; const dc = dir === 'a' ? 1 : 0;
    if (at(r - dr, c - dc) || at(r + dr * w.length, c + dc * w.length)) return false; // nothing touching either end
    let crosses = 0;
    for (let i = 0; i < w.length; i += 1) {
      const rr = r + dr * i; const cc = c + dc * i; const cell = at(rr, cc);
      if (cell) {
        if (cell.ch !== w[i] || cell[dir]) return false;
        crosses += 1;
      } else if (at(rr + dc, cc + dr) || at(rr - dc, cc - dr)) return false; // no side-by-side letters
    }
    if (!crosses) return false;
    // Stays within MAX_SIDE × MAX_SIDE.
    const b = box();
    const r0 = Math.min(b.r0, r); const r1 = Math.max(b.r1, r + dr * (w.length - 1));
    const c0 = Math.min(b.c0, c); const c1 = Math.max(b.c1, c + dc * (w.length - 1));
    return r1 - r0 < MAX_SIDE && c1 - c0 < MAX_SIDE;
  };
  put(words[0], 0, 0, rng() < 0.5 ? 'a' : 'd');
  for (const w of words.slice(1)) {
    const spots = [];
    for (const [pw, pr, pc, pdir] of placed) {
      for (let i = 0; i < pw.length; i += 1) {
        for (let j = 0; j < w.length; j += 1) {
          if (pw[i] !== w[j]) continue;
          const dir = pdir === 'a' ? 'd' : 'a';
          const xr = pdir === 'a' ? pr : pr + i; const xc = pdir === 'a' ? pc + i : pc;
          const r = dir === 'd' ? xr - j : xr; const c = dir === 'a' ? xc - j : xc;
          if (ok(w, r, c, dir)) spots.push([r, c, dir]);
        }
      }
    }
    if (spots.length) { const [r, c, dir] = spots[Math.floor(rng() * spots.length)]; put(w, r, c, dir); }
  }
  const b = box();
  return { rows: b.r1 - b.r0 + 1, cols: b.c1 - b.c0 + 1, words: placed.map(([w, r, c, dir]) => [w, r - b.r0, c - b.c0, dir]) };
}

/** The level plan: wheel size and how many words the board wants, by level. */
// 2026-12-11 (the user): an easy start — level 1 is a 4-letter wheel with two or three short words (B E N D → END,
// DEN, BEND) — then the wheel and the board grow a little at a time.
const TIERS = [
  { count: 12, len: 4, min: 2, max: 3 },
  { count: 18, len: 4, min: 3, max: 4 },
  { count: 30, len: 5, min: 3, max: 4 },
  { count: 50, len: 5, min: 4, max: 6 },
  { count: 120, len: 6, min: 5, max: 7 },
  { count: 270, len: 7, min: 6, max: 9 }
];

const used = new Set();
const levels = [];
for (const tier of TIERS) {
  const roots = shuffle(WORDS.filter((w) => w.length === tier.len));
  const made = [];
  for (const root of roots) {
    const key = [...root].sort().join('');
    if (used.has(key)) continue;
    const have = counts(root);
    const subs = WORDS.filter((w) => w !== root && fits(w, have));
    if (subs.length < tier.min - 1) continue;
    let best = null;
    for (let t = 0; t < 60; t += 1) {
      // Longer words first (they make the frame), a few short ones mixed in.
      const pick = shuffle(subs).sort((a, b) => b.length - a.length + (rng() - 0.5) * 3).slice(0, tier.max - 1);
      const lay = layout([root, ...pick]);
      const n = lay.words.length;
      if (n < tier.min) continue;
      const score = n * 100 - lay.rows * lay.cols;
      if (!best || score > best.score) best = { ...lay, score };
    }
    if (!best) continue;
    used.add(key);
    const onBoard = new Set(best.words.map((x) => x[0]));
    const bonus = [root, ...subs].filter((w) => !onBoard.has(w));
    let letters = shuffle([...root]).join('');
    while (letters === root) letters = shuffle([...root]).join('');
    made.push({ l: letters, rows: best.rows, cols: best.cols, w: best.words, b: bonus.join(' '), n: best.words.length });
    if (made.length >= tier.count) break;
  }
  // Inside a tier, boards with fewer words first.
  made.sort((a, b) => a.n - b.n);
  levels.push(...made.map(({ n: _n, ...lv }) => lv));
  console.log(`${tier.len} letters: ${made.length} levels`);
}

const body = levels.map((lv) => `  ${JSON.stringify(lv)}`).join(',\n');
fs.writeFileSync(OUT, `/* Word Wheel Trek's levels — made by scripts/word-wheel/build.mjs from scripts/word-wheel/words.txt. Do not edit by
   hand: change the word book or the builder and run it again. Each level: l = the wheel's letters; rows × cols = the
   board; w = [word, row, col, 'a' across | 'd' down]; b = bonus words (spellable from the wheel, not on the board). */
export const WHEEL_LEVELS = [
${body}
];
`);
console.log(`${levels.length} levels → ${OUT.pathname}`);
