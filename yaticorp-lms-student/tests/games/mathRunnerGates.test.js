/**
 * Math Runner 3D, Part 2 (2026-12-18): the maths gates played headless. The question bank (2026-12-19, the final
 * syllabus): one shared mixed bank, the approved topics only, Easy and Medium only, 60/40 at most, validated.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

const S = await import('../../src/career/components/games/runner/sim.js');
const E = await import('../../src/career/components/games/runner/questions/engine.js');
const U = await import('../../src/career/components/games/runner/questions/util.js');
const { default: RunnerSim, KINDS, LANE_X, rngFrom, CLEAR_TIME } = S;
const { default: QuestionEngine, buildQuestion, TOPICS, mediumShare, plan } = E;
const BANK = (await import('../../src/career/components/games/runner/questions/bank.js')).default;

const DT = 1 / 60;
const level = (levelNo, seed, gates = 12, extra = {}) => {
  const engine = new QuestionEngine({ levelNo, gates }, rngFrom(seed));
  const sim = new RunnerSim({ seed, startSpeed: 15, accel: 0.03, maxSpeed: 17, gates, questionSource: () => engine.next(), ...extra });
  sim.start();
  return { sim, engine };
};
const play = (sim, seconds, brain, onEvent = () => {}) => {
  for (let i = 0; i < seconds / DT && sim.phase === 'running'; i += 1) { brain(sim); sim.update(DT); sim.drain().forEach(onEvent); }
};

/** Dodge like a player (see mathRunnerSim.test.js), and in a gate's clear zone run to the chosen lane. */
const dodge = (s) => {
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
    const t = [0, 1, 2].filter(free).sort((a, b) => Math.abs(a - s.lane) - Math.abs(b - s.lane))[0] ?? [0, 1, 2].filter(ok)[0];
    if (t < s.lane) s.left(); else if (t > s.lane) s.right();
  }
  const k = kindIn(s.lane);
  if (k && Math.abs(s.x - LANE_X[s.lane]) < 0.01) {
    if (KINDS[k].block === 'low' && ahead < s.speed * 0.3 && s.grounded) s.jump();
    if (KINDS[k].block === 'high' && ahead < s.speed * 0.45 && !s.sliding) s.slideDown();
  }
};
const answering = (choose) => (s) => {
  const g = s.gate;
  if (g && g.z - s.dist < s.speed * CLEAR_TIME * 0.95) {
    const want = choose(g.q);
    if (want < s.lane) s.left(); else if (want > s.lane) s.right();
  } else dodge(s);
};
const rightLane = (q) => q.right;
const wrongLane = (q) => [0, 1, 2].find((l) => l !== q.right);

test('at any level: a player who answers right clears the level with every heart', () => {
  for (const c of [1, 5, 10, 40, 200]) {
    for (const seed of [1, 2, 3]) {
      const { sim, engine } = level(c, seed);
      const gates = [];
      play(sim, 300, answering(rightLane), (e) => { if (e.type === 'gate') { gates.push(e); engine.record({ q: e.q, picked: e.picked, ok: e.ok, responseMs: e.responseMs }); } });
      assert.equal(sim.phase, 'cleared', `level ${c} seed ${seed}: ${sim.phase} at ${Math.round(sim.dist)} m, hearts ${sim.hearts}`);
      assert.equal(gates.length, 12);
      assert.ok(gates.every((g) => g.ok));
      assert.equal(sim.hearts, 3);
      assert.equal(sim.streak, 12);
      const rep = engine.report({ hearts: sim.hearts });
      assert.equal(rep.attempted, 12); assert.equal(rep.correct, 12); assert.equal(rep.accuracy, 100); assert.equal(rep.bestStreak, 12);
      assert.ok(rep.avgResponseMs === null || rep.avgResponseMs > 0);
    }
  }
});

test('a wrong gate costs exactly one heart; three wrong ends the run', () => {
  const { sim } = level(8, 4);
  const hearts = [];
  play(sim, 300, answering(wrongLane), (e) => { if (e.type === 'gate') hearts.push(e.hearts); });
  assert.deepEqual(hearts, [2, 1, 0]);
  assert.equal(sim.phase, 'over');
  assert.equal(sim.wrong, 3);
  assert.equal(sim.correct, 0);
});

test('the streak grows with right answers and resets on a wrong one', () => {
  const { sim } = level(7, 5);
  const streaks = [];
  play(sim, 300, answering((q) => (streaks.length === 3 ? wrongLane(q) : q.right)), (e) => { if (e.type === 'gate') streaks.push(e.streak); });
  assert.deepEqual(streaks.slice(0, 6), [1, 2, 3, 0, 1, 2]);
});

test('when time runs out the gate takes the lane the runner is in', () => {
  const { sim } = level(6, 6, 6, { powerups: false, rowSource: () => [] });
  const results = [];
  play(sim, 200, () => {}, (e) => { if (e.type === 'gate') results.push(e); });
  assert.ok(results.length >= 1);
  for (const r of results) { assert.equal(r.picked, 1); assert.equal(r.ok, r.right === 1); assert.equal(r.responseMs, null); }
});

test('a gate arrives in its question\'s time, and nothing blocks the lanes before it', () => {
  const { sim } = level(9, 7);
  let shown = null;
  play(sim, 300, answering(rightLane), (e) => {
    if (e.type === 'question') {
      shown = { t: sim.time, q: e.q };
      const zone = sim.obstacles.filter((o) => o.z > e.z - sim.speed * CLEAR_TIME && o.z <= e.z + 1);
      assert.deepEqual(zone, [], 'obstacles in the clear zone');
    }
    if (e.type === 'gate') {
      const took = sim.time - shown.t;
      assert.ok(Math.abs(took - Math.max(shown.q.time, 25 / sim.speed)) < 0.6, `took ${took.toFixed(2)} s for a ${shown.q.time} s question`);
    }
  });
  assert.equal(sim.phase, 'cleared');
});

test('power-ups protect from obstacles but never from a wrong answer', () => {
  const { sim } = level(10, 8, 3, { rowSource: () => [] });
  sim.shield = true; sim.boost = 999; sim.magnet = 999;
  const hearts = [];
  play(sim, 200, answering(wrongLane), (e) => { if (e.type === 'gate') hearts.push(e.hearts); });
  assert.deepEqual(hearts, [2, 1, 0]);
  // And the shield does stop an obstacle.
  const s2 = new RunnerSim({ seed: 1, rowSource: () => [] });
  s2.start(); s2.nextRowZ = 1e9; s2.shield = true;
  s2.obstacles.push({ id: 1, kind: 'crate', lane: 1, z: 20, hit: false, row: 0 });
  play(s2, 3, () => {});
  assert.equal(s2.hearts, 3);
  assert.equal(s2.shield, false);
});

const QUESTIONS = (() => {
  const out = [];
  for (const t of BANK) for (const d of [1, 2]) {
    const r = rngFrom(t.id.length * 31 + d);
    for (let i = 0; i < 400; i += 1) { const q = buildQuestion(t, r, d); if (q) out.push(q); }
  }
  return out;
})();

test('1, 2: every approved topic makes valid questions, and no other topic exists', () => {
  assert.equal(TOPICS.length, 9);
  assert.deepEqual([...new Set(BANK.map((t) => t.topic))].sort(), [...TOPICS].sort());
  for (const topic of TOPICS) for (const d of [1, 2]) {
    const made = QUESTIONS.filter((q) => q.topic === topic && q.difficulty === d);
    assert.ok(made.length > 300, `${topic} d${d}: ${made.length}`);
  }
  assert.ok(QUESTIONS.every((q) => TOPICS.includes(q.topic)));
  assert.ok(new Set(QUESTIONS.map((q) => q.q)).size > 1500, 'a big enough bank to replay');
});

test('3: no negative numbers and no algebra, in questions or answers', () => {
  for (const q of QUESTIONS) {
    assert.deepEqual(U.problems(q), [], q.q);
    for (const o of q.options) assert.match(o, U.OPTION, `${q.q} → ${o}`);
    assert.doesNotMatch(q.q, /(^|[^\d)\s])\s*[−-]\s*\d/, q.q);
    assert.doesNotMatch(q.q, /\b[xyn]\b\s*[=+−]|[0-9][a-z]\b/i, q.q);
  }
});

test('the sums are right: every plain calculation is worked out again', () => {
  let checked = 0;
  for (const q of QUESTIONS) {
    const m = q.q.match(/^([\d\s+−×÷().]+)= \?$/);
    if (!m) continue;
    const v = Function(`return (${m[1].replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-')});`)();
    assert.equal(U.lab(Math.round(v * 1e6) / 1e6), q.answer, q.q);
    checked += 1;
  }
  for (const q of QUESTIONS.filter((x) => /^What is (\d+)% of (\d+)\?$/.test(x.q))) {
    const [, p, b] = q.q.match(/^What is (\d+)% of (\d+)\?$/);
    assert.equal(q.answer, U.lab((p * b) / 100), q.q);
    checked += 1;
  }
  for (const q of QUESTIONS.filter((x) => /^What is (\d+)([²³])\?$/.test(x.q))) {
    const [, n, pw] = q.q.match(/^What is (\d+)([²³])\?$/);
    assert.equal(q.answer, String(Number(n) ** (pw === '²' ? 2 : 3)), q.q);
    checked += 1;
  }
  assert.ok(checked > 3000, `${checked} worked out`);
});

test('4: questions are mixed, not class-based: topics rotate and never repeat back to back', () => {
  const e = new QuestionEngine({ levelNo: 12, gates: 40 }, rngFrom(5));
  const seq = Array.from({ length: 40 }, () => e.next());
  for (let i = 1; i < seq.length; i += 1) assert.notEqual(seq[i].topic, seq[i - 1].topic, `${i}`);
  assert.equal(new Set(seq.slice(0, 9).map((q) => q.topic)).size, 9, 'all topics within nine questions');
  assert.equal(new Set(seq.map((q) => q.q)).size, seq.length, 'no repeats in a run');
  assert.ok(seq.every((q) => !('classNo' in q)));
});

test('5, 6: Easy and Medium only; 60/40 from level 10, fewer Medium before, Medium later in a run', () => {
  assert.equal(mediumShare(1), 0.2);
  assert.ok(mediumShare(5) > 0.2 && mediumShare(5) < 0.4);
  assert.equal(mediumShare(10), 0.4);
  assert.equal(mediumShare(300), 0.4);
  for (const [lv, gates] of [[1, 10], [10, 10], [50, 12], [100, 14]]) {
    let easy = 0, medium = 0, early = 0, late = 0;
    for (let seed = 1; seed <= 50; seed += 1) {
      const e = new QuestionEngine({ levelNo: lv, gates }, rngFrom(seed));
      const qs = Array.from({ length: gates }, () => e.next());
      assert.ok(qs.every((q) => q.difficulty === 1 || q.difficulty === 2));
      easy += qs.filter((q) => q.difficulty === 1).length;
      medium += qs.filter((q) => q.difficulty === 2).length;
      early += qs.slice(0, gates / 2).filter((q) => q.difficulty === 2).length;
      late += qs.slice(gates / 2).filter((q) => q.difficulty === 2).length;
    }
    const share = medium / (easy + medium);
    assert.ok(share <= mediumShare(lv) + 1e-9 && share > mediumShare(lv) - 1 / gates, `level ${lv}: medium ${share}`);
    assert.ok(share <= 0.4 + 1e-9);
    if (lv >= 10 && gates % 5 === 0) assert.equal(share, 0.4, 'exactly 60/40');
    assert.ok(late > early, `level ${lv}: medium later (${early} early, ${late} late)`);
  }
  assert.deepEqual(plan(10, 0.4, rngFrom(1)).filter((d) => d === 2).length, 4);
});

test('7, 8: three different answers, exactly one right; timers fair (Easy 7 s, Medium 8–10 s)', () => {
  for (const q of QUESTIONS) {
    assert.equal(q.options.length, 3);
    assert.equal(new Set(q.options).size, 3, q.q);
    assert.equal(q.options.filter((o) => o === q.answer).length, 1, q.q);
    assert.equal(q.options[q.right], q.answer);
    assert.ok(q.explain.includes(q.answer), q.explain);
    if (q.difficulty === 1) assert.ok(q.time >= 7 && q.time <= 8, `${q.q} ${q.time}`);
    else assert.ok(q.time >= 8 && q.time <= 10, `${q.q} ${q.time}`);
  }
});

test('9: the right answer moves between lanes, and a retry deals the lanes afresh', () => {
  const lanes = [0, 0, 0];
  for (const q of QUESTIONS) lanes[q.right] += 1;
  const n = QUESTIONS.length;
  assert.ok(lanes.every((k) => k > n * 0.28), `lanes ${lanes}`);
  const a = new QuestionEngine({ levelNo: 3 }, rngFrom(9), rngFrom(1));
  const b = new QuestionEngine({ levelNo: 3 }, rngFrom(9), rngFrom(2));
  const qa = Array.from({ length: 10 }, () => a.next());
  const qb = Array.from({ length: 10 }, () => b.next());
  assert.deepEqual(qa.map((q) => q.q), qb.map((q) => q.q), 'same level, same questions');
  assert.notDeepEqual(qa.map((q) => q.right), qb.map((q) => q.right), 'answers in new lanes');
});

test('the validator refuses broken questions', () => {
  const good = { q: '8 × 7 = ?', answer: '56', options: ['48', '56', '63'], right: 1, explain: '8 × 7 = 56.', time: 7, difficulty: 1, topic: TOPICS[1] };
  assert.deepEqual(U.problems(good), []);
  assert.ok(U.problems({ ...good, options: ['56', '56', '63'] }).length);
  assert.ok(U.problems({ ...good, options: ['−8', '56', '63'] }).length, 'negative option');
  assert.ok(U.problems({ ...good, options: ['2x', '56', '63'] }).length, 'algebra option');
  assert.ok(U.problems({ ...good, q: '2x + 3 = 11, x = ?' }).length, 'algebra question');
  assert.ok(U.problems({ ...good, q: 'What is −3 + 5?' }).length, 'negative question');
  assert.ok(U.problems({ ...good, right: 0 }).length);
  assert.ok(U.problems({ ...good, difficulty: 3 }).length, 'not easy or medium');
  assert.ok(U.problems({ ...good, time: 2 }).length);
  assert.ok(U.problems({ ...good, explain: 'Multiply.' }).length);
});

test('a streak never makes the maths harder; the report lists every topic', () => {
  const e = new QuestionEngine({ levelNo: 1, gates: 10 }, rngFrom(3));
  const before = [...e.schedule];
  for (let i = 0; i < 10; i += 1) { const q = e.next(); e.record({ q, picked: q.right, ok: true, responseMs: 800 }); }
  assert.deepEqual(e.log.map((l) => l.difficulty), before, 'difficulty followed the plan, not the streak');
  const rep = e.report({ level: 1 });
  assert.equal(rep.attempted, 10); assert.equal(rep.correct, 10); assert.equal(rep.bestStreak, 10); assert.equal(rep.accuracy, 100);
  assert.deepEqual(Object.keys(rep.topics), TOPICS);
  assert.equal(Object.values(rep.topics).reduce((a, t) => a + t.attempted, 0), 10);
  assert.equal(rep.easy + rep.medium, 10);
});

/* ── Stop-to-answer (2026-12-19): the run stops for each question; one obstacle hit ends it ── */

const stopLevel = (seed, extra = {}) => {
  const engine = new QuestionEngine({ levelNo: 1, gates: 4 }, rngFrom(seed));
  return new RunnerSim({ seed, gates: 4, startSpeed: 12, accel: 0, maxSpeed: 12, stopToAnswer: true, crashOut: true, rowSource: () => [], powerups: false, questionSource: () => engine.next(), ...extra });
};
const runUntil = (sim, fn, max = 4000) => { for (let i = 0; i < max && !fn(); i += 1) sim.update(1 / 60); };

test('stop-to-answer: the run stops until an answer is chosen, then carries on', () => {
  const sim = stopLevel(3);
  sim.start();
  runUntil(sim, () => sim.asking);
  assert.ok(sim.asking, 'a question is asked');
  assert.ok(sim.drain().some((e) => e.type === 'question' && e.ask));
  const at = sim.dist;
  for (let i = 0; i < 60; i += 1) sim.update(1 / 60);
  assert.equal(sim.dist, at, 'standing still');
  sim.left(); sim.jump();
  assert.equal(sim.lane, 1); assert.equal(sim.y, 0, 'no moves while answering');
  sim.answer(sim.gate.q.right);
  assert.ok(!sim.asking); assert.equal(sim.correct, 1); assert.equal(sim.hearts, 3); assert.equal(sim.streak, 1);
  for (let i = 0; i < 30; i += 1) sim.update(1 / 60);
  assert.ok(sim.dist > at, 'running again');
});

test('stop-to-answer: a wrong answer or time up costs one heart; four answers finish the level', () => {
  const sim = stopLevel(4);
  sim.start();
  runUntil(sim, () => sim.asking);
  sim.answer((sim.gate.q.right + 1) % 3);
  assert.equal(sim.hearts, 2); assert.equal(sim.wrong, 1);
  runUntil(sim, () => sim.asking);
  const total = sim.gate.total;
  for (let i = 0; i < (total + 0.5) * 60; i += 1) sim.update(1 / 60);
  assert.equal(sim.hearts, 1, 'time up counts as wrong');
  assert.ok(sim.drain().some((e) => e.type === 'gate' && e.timeout && !e.ok));
  for (let k = 0; k < 2; k += 1) { runUntil(sim, () => sim.asking); sim.answer(sim.gate.q.right); }
  assert.equal(sim.phase, 'cleared');
});

test('one obstacle hit ends the run; the road just ahead is cleared when a question stops it', () => {
  const sim = stopLevel(5, { rowSource: () => [{ lane: 0, kind: 'crate' }, { lane: 1, kind: 'crate' }], questionSource: null });
  sim.start();
  runUntil(sim, () => sim.phase !== 'running');
  assert.equal(sim.phase, 'over');
  assert.equal(sim.hearts, 3, 'not a matter of hearts');
  assert.ok(sim.drain().some((e) => e.type === 'crash' && e.out));
  const b = stopLevel(6, { rowSource: () => [{ lane: 0, kind: 'crate' }] });
  b.start();
  runUntil(b, () => b.asking);
  assert.ok(!b.obstacles.some((o) => o.z > b.dist - 3 && o.z < b.dist + 30), 'room to restart');
});
