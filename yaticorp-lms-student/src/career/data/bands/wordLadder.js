/**
 * Word Ladder (2026-11-16, Rising Brains · Vocabulary; id "word-ladder"). Pure and seeded.
 *
 * Climb from the start word to the goal word, changing ONE letter at a time. Each rung has a clue, so the next word is
 * known, not guessed: COLD → CORD (a thick string) → CARD → WARD → WARM.
 *
 * 2026-12-09 (the user: "every level repeats the same words — different words every level, so they learn new ones"):
 * the ladders are no longer a short hand-written list. They are built from the word book (./wordLadderWords.js) by
 * walking from word to word one letter apart, and a level is built from words the student has not met yet.
 */
import { pick, shuffle } from '../seeded.js';
import { WORDS4, WORDS5 } from './wordLadderWords.js';

export const WORD_BOOK = { 4: WORDS4, 5: WORDS5 };

/** Which letter changes between two words (index), or -1 if not exactly one. */
export const changedAt = (a, b) => {
  if (a.length !== b.length) return -1;
  const diff = [...a].map((ch, i) => (ch !== b[i] ? i : -1)).filter((i) => i >= 0);
  return diff.length === 1 ? diff[0] : -1;
};

// word → the words one letter away, per word length; built once.
const graphs = {};
const graphOf = (length) => {
  if (graphs[length]) return graphs[length];
  const words = Object.keys(WORD_BOOK[length]);
  const groups = new Map();
  for (const w of words) {
    for (let i = 0; i < length; i += 1) {
      const k = `${w.slice(0, i)}_${w.slice(i + 1)}`;
      groups.set(k, [...(groups.get(k) || []), w]);
    }
  }
  const near = new Map(words.map((w) => [w, []]));
  for (const g of groups.values()) for (const w of g) near.get(w).push(...g.filter((x) => x !== w));
  graphs[length] = { words, near };
  return graphs[length];
};
/** The words one letter away from `word` in the word book. */
export const neighbours = (word) => graphOf(word.length).near.get(word) || [];

/**
 * One ladder of `steps` rungs, using none of the `taken` words. A rung never changes the same letter as the rung
 * before it, and no word is one letter from an earlier word other than the one just below — so the ladder is a real
 * climb, with no short cut. `fresh(word)` false = a word to leave out; null when no such ladder exists.
 */
const climbLadder = (rng, length, steps, taken, fresh) => {
  const { words, near } = graphOf(length);
  const free = (w) => !taken.has(w) && fresh(w);
  // Words with the fewest ways on go first (ties in random order): the well-connected words are then still there
  // for later levels, so far more of the book is used before any word has to come back.
  const ways = (w) => near.get(w).filter(free).length;
  const tightFirst = (list) => shuffle(rng, list).map((w) => [w, ways(w)]).sort((x, y) => x[1] - y[1]).map(([w]) => w);
  const climb = (path, lastAt) => {
    if (path.length === steps + 1) return path;
    const here = path[path.length - 1];
    const below = path.slice(0, -1);
    const next = tightFirst(near.get(here).filter((w) => free(w) && changedAt(here, w) !== lastAt
      && !path.includes(w) && below.every((p) => changedAt(p, w) < 0)));
    for (const w of next) {
      const done = climb([...path, w], changedAt(here, w));
      if (done) return done;
    }
    return null;
  };
  for (const start of tightFirst(words.filter(free))) {
    const path = climb([start], -1);
    if (path) return path;
  }
  return null;
};

const clampN = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

/** Letters per word, ladders per level, tries per rung before a letter is shown. */
export const ladderConfig = (ageBand, difficulty = 1, levelNo = 1) => {
  const s = clampN(Math.ceil(levelNo / 3) + ((difficulty || 1) - 1) * 2 + (ageBand === 'analytical' ? 3 : 0), 1, 14);
  // 2026-11-19 (the user): no three-letter ladders — four letters from the first level.
  const lengths = s <= 7 ? [4] : s <= 9 ? [4, 5] : [5];
  return { lengths, count: 3, pass: 2, tries: s <= 4 ? 3 : 2 };
};

/**
 * A level: `count` ladders of the allowed lengths, no word twice. `met(word)` (optional) says which words the student
 * has already climbed: the level is built from the others, and only when the book has too few left does a met word
 * come back.
 */
export const makeLadderLevel = (rng, config, met) => {
  const taken = new Set();
  const list = [];
  for (let i = 0; i < config.count; i += 1) {
    const length = pick(rng, config.lengths);
    const steps = rng() < 0.5 ? 3 : 4;
    const unmet = met ? (w) => !met(w) : () => true;
    const path = climbLadder(rng, length, steps, taken, unmet) || climbLadder(rng, length, 3, taken, unmet)
      || climbLadder(rng, length, steps, taken, () => true) || climbLadder(rng, length, 3, taken, () => true);
    path.forEach((w) => taken.add(w));
    const [start, ...rest] = path;
    list.push({ start, steps: rest.map((word) => ({ word, clue: WORD_BOOK[length][word] })), goal: rest[rest.length - 1] });
  }
  return list;
};

/** Every word of a built level. */
export const levelWords = (list) => list.flatMap((l) => [l.start, ...l.steps.map((s) => s.word)]);
