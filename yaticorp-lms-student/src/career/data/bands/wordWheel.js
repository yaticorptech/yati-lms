/**
 * Word Wheel Trek (2026-12-11, Master Minds · Vocabulary): swipe the letters on a wheel to spell words and fill a
 * small crossword. Our own game in the word-wheel crossword family: our own name, trek scenes and word book.
 *
 * The levels are made ahead of time (scripts/word-wheel/build.mjs → ./wordWheelLevels.js) and checked by
 * tests/games/wordWheel.test.js. Pure — no React — so the tests load it under node.
 */
import { WHEEL_LEVELS } from './wordWheelLevels.js';

/**
 * The trek: a tour of India's landmarks (2026-12-11, the user), a new one every 10 levels, round the list again after
 * the last. `key` picks the drawing (components/games/WheelScene.jsx) or a photograph at public/games/wheel/<key>.jpg.
 * sky: top → horizon; front: the water or ground before the monument; accent: the filled squares and the swipe line.
 */
export const CHAPTERS = [
  { key: 'taj', name: 'Taj Mahal · Agra', sky: ['#f7b7a3', '#fbd9b5', '#fdeed8'], front: ['#8fb7c9', '#3f6f8a'], haze: '#7fa37a', sun: '#fff1c1', sunAt: [300, 250], water: true, accent: '#c2410c' },
  { key: 'hawa', name: 'Hawa Mahal · Jaipur', sky: ['#7cc4f2', '#bfe3f7', '#fde6d2'], front: ['#e7c9a0', '#b98b5e'], haze: '#d9a07f', sun: '#fff7d6', sunAt: [70, 150], water: false, accent: '#be185d' },
  { key: 'gateway', name: 'Gateway of India · Mumbai', sky: ['#5fa8dd', '#a9d6f2', '#e6f4fb'], front: ['#4f9fc4', '#1f5f8a'], haze: '#8fb0c4', sun: '#ffffff', sunAt: [320, 130], water: true, accent: '#1d4ed8' },
  { key: 'qutub', name: 'Qutub Minar · Delhi', sky: ['#f59e6b', '#fbc98f', '#fde9c9'], front: ['#9fbf74', '#5f8a43'], haze: '#6f9a58', sun: '#fff0b8', sunAt: [90, 280], water: false, accent: '#9a3412' },
  { key: 'charminar', name: 'Charminar · Hyderabad', sky: ['#f08aa0', '#f7b99a', '#fde2c4'], front: ['#c9b08a', '#8f7650'], haze: '#b78f7f', sun: '#ffe9b0', sunAt: [320, 300], water: false, accent: '#7c2d12' },
  { key: 'golden', name: 'Golden Temple · Amritsar', sky: ['#1f2f6b', '#4a4f9a', '#e8936a'], front: ['#35508f', '#15244f'], haze: '#2b3a70', sun: '#ffe7a3', sunAt: [80, 120], water: true, night: true, accent: '#b45309' },
  { key: 'meenakshi', name: 'Meenakshi Temple · Madurai', sky: ['#4fb3e8', '#a6dcf5', '#f0faff'], front: ['#d9c7a3', '#a88f66'], haze: '#5fa36a', sun: '#fffbe0', sunAt: [330, 110], water: false, accent: '#0f766e' },
  { key: 'mysore', name: 'Mysore Palace · Mysuru', sky: ['#141a45', '#2c2f73', '#8a4f8f'], front: ['#3f5f4a', '#1f3528'], haze: '#28305f', sun: '#fdf6d8', sunAt: [320, 110], water: false, night: true, accent: '#a21caf' }
];
export const chapterOf = (level) => CHAPTERS[Math.floor((Math.max(1, level) - 1) / 10) % CHAPTERS.length];
export const LEVEL_COUNT = WHEEL_LEVELS.length;

/** The level the student is on. Past the last built level the list goes round again, the wheel turned. */
export const wheelLevel = (level) => {
  const n = Math.max(1, Number(level) || 1);
  const lv = WHEEL_LEVELS[(n - 1) % WHEEL_LEVELS.length];
  const turn = Math.floor((n - 1) / WHEEL_LEVELS.length) % lv.l.length;
  const letters = lv.l.slice(turn) + lv.l.slice(0, turn);
  return {
    letters: [...letters],
    rows: lv.rows,
    cols: lv.cols,
    words: lv.w.map(([word, r, c, dir]) => ({ word, r, c, dir })),
    bonus: lv.b ? lv.b.split(' ') : []
  };
};

/** The squares a word covers, as "r,c" keys. */
export const cellsOf = ({ word, r, c, dir }) => [...word].map((_, i) => `${dir === 'd' ? r + i : r},${dir === 'a' ? c + i : c}`);

/** Every square on the board: key → its letter. */
export const boardCells = (lv) => {
  const m = new Map();
  for (const w of lv.words) cellsOf(w).forEach((k, i) => m.set(k, w.word[i]));
  return m;
};

/** What a swiped word is: 'grid' (a new board word), 'bonus' (a new bonus word), 'again' (found already) or 'none'. */
export const judge = (lv, word, found, bonusFound) => {
  const w = String(word || '').toLowerCase();
  if (w.length < 3) return 'none';
  if (lv.words.some((x) => x.word === w)) return found.includes(w) ? 'again' : 'grid';
  if (lv.bonus.includes(w)) return bonusFound.includes(w) ? 'again' : 'bonus';
  return 'none';
};

/** The squares showing a letter: those of the found words, and those opened with a hint. */
export const shownCells = (lv, found, hinted) => {
  const s = new Set(hinted);
  for (const w of lv.words) if (found.includes(w.word)) cellsOf(w).forEach((k) => s.add(k));
  return s;
};

/** A board word counts as found once every one of its squares shows (hints can finish a word). */
export const completeWords = (lv, shown) => lv.words.filter((w) => cellsOf(w).every((k) => shown.has(k))).map((w) => w.word);
