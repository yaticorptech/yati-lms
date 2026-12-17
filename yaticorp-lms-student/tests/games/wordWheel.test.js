/** Word Wheel Trek (2026-12-11): every made level is a real, fair crossword. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const W = await import('../../src/career/data/bands/wordWheel.js');
const { WHEEL_LEVELS } = await import('../../src/career/data/bands/wordWheelLevels.js');
const BOOK = new Set(fs.readFileSync(new URL('../../scripts/word-wheel/words.txt', import.meta.url), 'utf8')
  .split('\n').filter((l) => !l.startsWith('#')).join(' ').split(/\s+/).filter(Boolean));

const counts = (w) => { const m = {}; for (const ch of w) m[ch] = (m[ch] || 0) + 1; return m; };
const spellable = (w, letters) => { const have = counts(letters); return Object.entries(counts(w)).every(([k, n]) => (have[k] || 0) >= n); };

test('there are plenty of levels, and they get bigger', () => {
  assert.ok(WHEEL_LEVELS.length >= 200, `${WHEEL_LEVELS.length} levels`);
  assert.equal(W.wheelLevel(1).letters.length, 4); // an easy start (2026-12-11)
  assert.ok(W.wheelLevel(1).words.length <= 3);
  assert.equal(W.wheelLevel(WHEEL_LEVELS.length).letters.length, 7);
});

test('every level: words from the wheel and the word book, on a consistent board no bigger than 9 × 9', () => {
  for (let i = 1; i <= WHEEL_LEVELS.length; i += 1) {
    const lv = W.wheelLevel(i);
    const tag = `level ${i}`;
    assert.ok(lv.rows <= 9 && lv.cols <= 9, `${tag}: ${lv.rows}×${lv.cols}`);
    const grid = new Map();
    for (const w of lv.words) {
      assert.ok(BOOK.has(w.word), `${tag}: ${w.word} not in the word book`);
      assert.ok(w.word.length >= 3 && spellable(w.word, lv.letters.join('')), `${tag}: ${w.word} from ${lv.letters.join('')}`);
      W.cellsOf(w).forEach((k, j) => {
        const [r, c] = k.split(',').map(Number);
        assert.ok(r >= 0 && c >= 0 && r < lv.rows && c < lv.cols, `${tag}: ${w.word} off the board`);
        if (grid.has(k)) assert.equal(grid.get(k), w.word[j], `${tag}: ${w.word} crosses a different letter`);
        grid.set(k, w.word[j]);
      });
    }
    assert.equal(new Set(lv.words.map((w) => w.word)).size, lv.words.length, `${tag}: a word twice`);
    // Every run of two or more letters on the board, across or down, is one of the level's words: no accidental words.
    const across = new Set(lv.words.filter((w) => w.dir === 'a').map((w) => `${w.r},${w.c},${w.word}`));
    const down = new Set(lv.words.filter((w) => w.dir === 'd').map((w) => `${w.r},${w.c},${w.word}`));
    for (let r = 0; r < lv.rows; r += 1) {
      for (let c = 0; c < lv.cols; c += 1) {
        if (grid.has(`${r},${c}`) && !grid.has(`${r},${c - 1}`) && grid.has(`${r},${c + 1}`)) {
          let s = ''; for (let x = c; grid.has(`${r},${x}`); x += 1) s += grid.get(`${r},${x}`);
          assert.ok(across.has(`${r},${c},${s}`), `${tag}: stray across run ${s}`);
        }
        if (grid.has(`${r},${c}`) && !grid.has(`${r - 1},${c}`) && grid.has(`${r + 1},${c}`)) {
          let s = ''; for (let y = r; grid.has(`${y},${c}`); y += 1) s += grid.get(`${y},${c}`);
          assert.ok(down.has(`${r},${c},${s}`), `${tag}: stray down run ${s}`);
        }
      }
    }
    // The board holds together: every word reachable from the first through crossings.
    const seen = new Set([0]); const queue = [0];
    while (queue.length) {
      const a = lv.words[queue.shift()]; const ka = new Set(W.cellsOf(a));
      lv.words.forEach((b, j) => { if (!seen.has(j) && W.cellsOf(b).some((k) => ka.has(k))) { seen.add(j); queue.push(j); } });
    }
    assert.equal(seen.size, lv.words.length, `${tag}: words not all joined`);
    for (const b of lv.bonus) {
      assert.ok(BOOK.has(b) && spellable(b, lv.letters.join('')), `${tag}: bonus ${b}`);
      assert.ok(!lv.words.some((w) => w.word === b), `${tag}: bonus ${b} is on the board`);
    }
  }
});

test('judging a swiped word', () => {
  const lv = W.wheelLevel(1);
  const first = lv.words[0].word;
  assert.equal(W.judge(lv, first, [], []), 'grid');
  assert.equal(W.judge(lv, first.toUpperCase(), [first], []), 'again');
  assert.equal(W.judge(lv, 'zz', [], []), 'none');
  assert.equal(W.judge(lv, 'qqqq', [], []), 'none');
  if (lv.bonus[0]) {
    assert.equal(W.judge(lv, lv.bonus[0], [], []), 'bonus');
    assert.equal(W.judge(lv, lv.bonus[0], [], [lv.bonus[0]]), 'again');
  }
});

test('hints can finish a word', () => {
  const lv = W.wheelLevel(3);
  const all = [...W.boardCells(lv).keys()];
  assert.equal(W.completeWords(lv, W.shownCells(lv, [], all)).length, lv.words.length);
  assert.equal(W.completeWords(lv, W.shownCells(lv, [], [])).length, 0);
});

test('past the last level the trek goes round, and each 10 levels is a new scene', () => {
  const n = WHEEL_LEVELS.length;
  assert.deepEqual([...W.wheelLevel(n + 1).letters].sort(), [...W.wheelLevel(1).letters].sort());
  assert.notEqual(W.chapterOf(1).name, W.chapterOf(11).name);
  assert.equal(W.chapterOf(1).name, W.chapterOf(10).name);
});
