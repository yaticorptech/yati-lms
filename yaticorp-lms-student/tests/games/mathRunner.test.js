/** Math Runner 3D (2026-12-18): every gate, for every class band, difficulty and level, has exactly one right lane. */
import test from 'node:test';
import assert from 'node:assert/strict';

const R = await import('../../src/career/data/bands/mathRunner.js');
const { seeded } = await import('../../src/career/data/seeded.js');

// Work a question out independently of its maker, where the text is a plain expression.
const evaluate = (q) => {
  if (/x = \?|ratio|mean/.test(q)) return null;
  const js = q
    .replace(/(\d+)% of (\d+)/g, '($1*$2/100)')
    .replace(/(\d+)\/(\d+) of (\d+)/g, '($1/$2*$3)')
    .replace(/√(\d+)/g, 'Math.sqrt($1)')
    .replace(/\)²/g, ')**2').replace(/(\d+)²/g, '($1**2)')
    .replace(/(\d+)\^(\d+)/g, '($1**$2)')
    .replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  assert.match(js, /^[\d\s+\-*/().Mathsqrt]+$/, `unexpected question text: ${q}`);
  return Math.round(Function(`return (${js});`)() * 1e6) / 1e6;
};

test('Math Runner: every gate has one right lane among three different whole numbers', () => {
  let checked = 0;
  for (const band of ['intermediate', 'analytical']) {
    for (const d of [1, 2, 3]) {
      for (const level of [1, 10, 20, 30]) {
        const cfg = R.runnerConfig(band, d, level);
        assert.ok(cfg.gateSeconds >= 3.4 && cfg.gateSeconds <= 7.2);
        for (let seed = 1; seed <= 40; seed += 1) {
          const gates = R.makeRunnerLevel(seeded(seed * 7919 + d * 31 + level), cfg);
          assert.equal(gates.length, cfg.gates);
          for (const g of gates) {
            assert.equal(g.lanes.length, 3);
            assert.equal(new Set(g.lanes).size, 3, `lanes repeat: ${g.q} ${g.lanes}`);
            assert.ok(g.lanes.every(Number.isInteger));
            assert.equal(g.lanes.filter((v) => v === g.answer).length, 1);
            assert.equal(g.lanes[g.right], g.answer);
            const v = evaluate(g.q);
            if (v !== null) assert.equal(v, g.answer, `${g.q} should be ${v}`);
            checked += 1;
          }
        }
      }
    }
  }
  assert.ok(checked > 10000);
});

test('Math Runner: older classes get harder maths, and later levels a faster track', () => {
  assert.ok(R.runnerConfig('analytical', 3, 1).makers.includes('linear'));
  assert.ok(!R.runnerConfig('intermediate', 3, 1).makers.includes('linear'));
  assert.ok(R.runnerConfig('intermediate', 1, 30).gateSeconds < R.runnerConfig('intermediate', 1, 1).gateSeconds);
  assert.equal(R.maxPoints(3), 10 + 12 + 14);
});
