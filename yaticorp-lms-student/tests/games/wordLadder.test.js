/** Word Ladder: the word book is sound, every rung changes exactly one letter, and levels bring new words. */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const W = await import('../../src/career/data/bands/wordLadder.js');
const { seeded } = await import('../../src/career/data/seeded.js');

test('the word book: right length, a clue that does not give the word away, and a neighbour to climb to', () => {
  for (const n of [4, 5]) {
    for (const [word, clue] of Object.entries(W.WORD_BOOK[n])) {
      assert.match(word, new RegExp(`^[a-z]{${n}}$`), word);
      assert.ok(clue.length > 3, word);
      assert.ok(!new RegExp(`\\b${word}\\b`, 'i').test(clue), `the clue for ${word} uses the word`);
      assert.ok(W.neighbours(word).length >= 1, `${word} has no word one letter away`);
    }
  }
});

const check = (list, c) => {
  assert.equal(list.length, c.count);
  const words = W.levelWords(list);
  assert.equal(new Set(words).size, words.length, 'a word twice in one level');
  for (const L of list) {
    assert.ok(c.lengths.includes(L.start.length));
    assert.ok(L.steps.length >= 3);
    let prev = L.start;
    for (const s of L.steps) {
      assert.ok(W.changedAt(prev, s.word) >= 0, `${prev} → ${s.word}`);
      assert.ok(s.clue.length > 3);
      prev = s.word;
    }
    assert.equal(L.goal, prev);
  }
};

test('every level gets sound ladders of the allowed lengths', () => {
  for (const band of ['easy', 'intermediate', 'analytical']) {
    for (let d = 1; d <= 3; d += 1) {
      for (let lv = 1; lv <= 30; lv += 1) {
        const c = W.ladderConfig(band, d, lv);
        check(W.makeLadderLevel(seeded(lv * 31 + d), c), c);
        assert.ok(c.pass <= c.count);
      }
    }
  }
});

test('level after level brings words the student has not met', () => {
  for (const [lengths, atLeast] of [[[4], 30], [[5], 15]]) {
    const met = new Set();
    const c = { lengths, count: 3 };
    let levels = 0;
    for (let lv = 1; lv <= 200; lv += 1) {
      const list = W.makeLadderLevel(seeded(lv * 7919), c, (w) => met.has(w));
      check(list, c);
      const words = W.levelWords(list);
      if (words.some((w) => met.has(w))) break;
      words.forEach((w) => met.add(w));
      levels += 1;
    }
    console.log(`${lengths[0]}-letter: ${levels} levels of all-new words (${met.size} of ${Object.keys(W.WORD_BOOK[lengths[0]]).length} words)`);
    assert.ok(levels >= atLeast, `${lengths[0]}-letter words: only ${levels} levels before a word came back`);
  }
});

test('changedAt', () => {
  assert.equal(W.changedAt('cold', 'cord'), 2);
  assert.equal(W.changedAt('cold', 'cold'), -1);
  assert.equal(W.changedAt('cold', 'card'), -1);
  assert.equal(W.changedAt('cat', 'cats'), -1);
});
