/** Chef's Memory (2026-11-16): every order and every board is answerable, with one right answer. */
import test from 'node:test';
import assert from 'node:assert/strict';

const cm = await import('../../src/career/data/bands/chefMemory.js');
const { seeded } = await import('../../src/career/data/seeded.js');

test("Chef's Memory: every order can be cooked from the pantry, twists applied", () => {
  for (const band of ['intermediate', 'analytical']) {
    for (const d of [1, 2, 3]) {
      for (let level = 1; level <= 30; level += 4) {
        const cfg = cm.chefConfig(band, d, level);
        for (const o of cm.makeChefLevel(seeded(level * 17 + d), cfg)) {
          const want = cm.unitsOf(o.answer);
          assert.ok(want.length > 0);
          assert.ok(want.every((e) => o.pantry.includes(e)), 'every ingredient is in the pantry');
          assert.ok(cm.cooks(o, want, cfg.ordered), 'the answer cooks');
          assert.ok(!cm.cooks(o, want.slice(1), cfg.ordered), 'one missing does not');
          if (!o.twist) assert.deepEqual(o.answer, o.shown);
          else assert.ok(o.twist.text.length > 8);
          assert.equal(new Set(o.pantry).size, o.pantry.length);
        }
      }
    }
  }
});
