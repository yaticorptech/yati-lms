/** Math Runner 3D, Part 1 (2026-12-18): the runner's simulation, played headless. */
import test from 'node:test';
import assert from 'node:assert/strict';

const S = await import('../../src/career/components/games/runner/sim.js');
const { default: RunnerSim, KINDS, LANE_X, isRowSafe, makeRow, rngFrom } = S;

const DT = 1 / 60;
const play = (sim, seconds, brain = () => {}) => {
  for (let i = 0; i < seconds / DT && sim.phase === 'running'; i += 1) { brain(sim); sim.update(DT); }
};

/** One clear row standing alone, placed in front of the runner. */
const lone = (row, z = 30) => {
  const sim = new RunnerSim({ seed: 1, rowSource: () => null });
  sim.start();
  sim.nextRowZ = 1e9; // no random rows
  row.forEach((o, i) => sim.obstacles.push({ id: 100 + i, kind: o.kind, lane: o.lane, z, hit: false, row: 99 }));
  sim.rows.push({ id: 99, z, passed: false });
  return sim;
};

test('every generated row leaves a way through, at every pace', () => {
  const rng = rngFrom(7);
  for (let i = 0; i < 20000; i += 1) {
    const row = makeRow(rng, (i % 11) / 10);
    assert.ok(isRowSafe(row), JSON.stringify(row));
    assert.ok(new Set(row.filter((o) => KINDS[o.kind].block === 'full').map((o) => o.lane)).size <= 2);
  }
  assert.equal(isRowSafe([{ lane: 0, kind: 'crate' }, { lane: 1, kind: 'energy' }, { lane: 2, kind: 'crate' }]), false);
});

test('lane changes glide across (no teleport) and stop at the edges', () => {
  const sim = lone([]);
  sim.right();
  sim.update(DT);
  assert.ok(sim.x > 0 && sim.x < LANE_X[2], `x after one frame: ${sim.x}`);
  play(sim, 0.5);
  assert.equal(sim.x, LANE_X[2]);
  sim.right();
  assert.equal(sim.lane, 2);
  sim.left(); sim.left(); sim.left();
  assert.equal(sim.lane, 0);
});

test('a barrier: running into it costs a heart, jumping it does not', () => {
  const run = lone([{ lane: 1, kind: 'barrier' }]);
  play(run, 3);
  assert.equal(run.hearts, S.HEARTS - 1);

  const hop = lone([{ lane: 1, kind: 'barrier' }]);
  play(hop, 3, (s) => { if (s.dist > 30 - s.speed * 0.3 && s.grounded) s.jump(); });
  assert.equal(hop.hearts, S.HEARTS);
});

test('a beam: standing or jumping hits it, sliding passes under', () => {
  const stand = lone([{ lane: 1, kind: 'beam' }]);
  play(stand, 3);
  assert.equal(stand.hearts, S.HEARTS - 1);

  const slide = lone([{ lane: 1, kind: 'beam' }]);
  play(slide, 3, (s) => { if (s.dist > 30 - s.speed * 0.4 && !s.sliding) s.slideDown(); });
  assert.equal(slide.hearts, S.HEARTS);
});

test('a crate cannot be jumped; changing lane avoids it', () => {
  const hop = lone([{ lane: 1, kind: 'crate' }]);
  play(hop, 3, (s) => { if (s.dist > 30 - s.speed * 0.3 && s.grounded) s.jump(); });
  assert.equal(hop.hearts, S.HEARTS - 1);

  const dodge = lone([{ lane: 1, kind: 'crate' }]);
  play(dodge, 3, (s) => { if (s.dist > 15) s.lane === 1 && s.left(); });
  assert.equal(dodge.hearts, S.HEARTS);
});

test('three crashes end the run; crashing gives a moment of safety', () => {
  const sim = new RunnerSim({ seed: 3 });
  sim.start();
  play(sim, 300);
  assert.equal(sim.phase, 'over');
  assert.equal(sim.hearts, 0);
  assert.ok(sim.drain().some((e) => e.type === 'over'));
});

/** A bot that reads the next row the way a player would, and plays it. */
const bot = (s) => {
  const next = s.obstacles.filter((o) => o.z + KINDS[o.kind].depth / 2 + 0.4 > s.dist).sort((a, b) => a.z - b.z);
  if (!next.length) return;
  const z = next[0].z;
  const row = next.filter((o) => Math.abs(o.z - z) < 3);
  const ahead = z - s.dist;
  const kindIn = (l) => row.find((o) => o.lane === l)?.kind;
  const ok = (l) => !kindIn(l) || KINDS[kindIn(l)].block !== 'full';
  const free = (l) => !kindIn(l);
  const act = kindIn(s.lane) && KINDS[kindIn(s.lane)].block !== 'full' && ahead < s.speed * 0.5;
  if (!act && (!ok(s.lane) || (!free(s.lane) && [0, 1, 2].some(free)))) {
    const target = [0, 1, 2].filter(free).sort((a, b) => Math.abs(a - s.lane) - Math.abs(b - s.lane))[0] ?? [0, 1, 2].filter(ok)[0];
    if (target < s.lane) s.left(); else if (target > s.lane) s.right();
  }
  const k = kindIn(s.lane);
  if (k && Math.abs(s.x - LANE_X[s.lane]) < 0.01) {
    if (KINDS[k].block === 'low' && ahead < s.speed * 0.3 && s.grounded) s.jump();
    if (KINDS[k].block === 'high' && ahead < s.speed * 0.45 && !s.sliding) s.slideDown();
  }
};

test('a careful player can run for three minutes at rising speed without a crash', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const sim = new RunnerSim({ seed });
    sim.start();
    play(sim, 180, bot);
    assert.equal(sim.hearts, S.HEARTS, `seed ${seed} crashed at ${Math.round(sim.dist)} m`);
    assert.ok(sim.speed > 30 && sim.dist > 4000 && sim.coins > 50, `seed ${seed}: ${sim.speed} ${sim.dist} ${sim.coins}`);
  }
});

test('a run can be put away and continued', () => {
  const sim = new RunnerSim({ seed: 9 });
  sim.start();
  play(sim, 10, bot);
  const snap = sim.snapshot();
  const again = new RunnerSim({ seed: 1 });
  again.restore(snap);
  assert.equal(again.dist, sim.dist);
  assert.equal(again.phase, 'running');
  play(again, 5, bot);
  assert.ok(again.dist > sim.dist);
});
