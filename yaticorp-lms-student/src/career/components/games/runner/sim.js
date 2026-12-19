/**
 * Math Runner 3D — the simulation. Pure: no three.js, no DOM, so a test can play it.
 *
 * Part 1 (2026-12-18): three lanes (smooth, never teleporting), jump, slide, rows of obstacles that always leave a way
 * through, coins (energy tokens), three hearts.
 * Part 2 (2026-12-18): maths survival. With a `questionSource`, the run is a level of answer gates: a question is
 * announced, its three-lane gate is placed so it arrives in the question's time, and the lane the runner is in when
 * the gate arrives is the answer — right keeps the hearts and builds the streak, wrong costs exactly one heart.
 * The last stretch before every gate is kept clear of obstacles, so every answer lane can always be reached.
 * Also: moving rovers, track gaps, and power-ups (shield, magnet, protection boost) that never touch a gate.
 *
 * Stop-to-answer (2026-12-19), `stopToAnswer: true`: no lane gates. The runner runs, dodges and collects; every few
 * seconds the run stops and a question is asked — nothing moves until answer(i) is called (or its time runs out),
 * then the run carries on. A wrong answer costs a heart. With `crashOut: true` hitting an obstacle ends the run at once.
 *
 * Distance runs forward along +z of the sim (the renderer maps it to −z in three.js).
 */

export const LANE_X = [-2.4, 0, 2.4];
export const GRAVITY = 40;
export const JUMP_V = 13.5;           // apex ≈ 2.3 m, about 0.68 s in the air
export const SLIDE_TIME = 0.75;
export const START_SPEED = 15;
export const MAX_SPEED = 32;
export const ACCEL = 0.22;            // m/s gained every second (endless mode)
export const HEARTS = 3;
export const ROVER_V = 4;             // a rover drives towards the runner
export const CLEAR_TIME = 1.3;        // seconds before a gate kept free of obstacles
export const POWER_TIME = { magnet: 8, boost: 5 };

/** Obstacle kinds. block: 'low' (jump it), 'high' (slide under it), 'full' (change lane). */
export const KINDS = {
  barrier: { block: 'low', depth: 0.5, height: 1.0 },
  gap: { block: 'low', depth: 2.6, height: 0.3 },
  crate: { block: 'full', depth: 3.3, height: 2.2 },   // a parked car
  rover: { block: 'full', depth: 1.8, height: 1.6, moves: true },
  beam: { block: 'high', depth: 0.7, bottom: 1.3 },
  energy: { block: 'full', depth: 0.35, height: 2.4 }
};

/** A small fast seeded random (mulberry32). */
export const rngFrom = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** A row is safe if at least one lane can be got through: empty, or jumpable / slidable. */
export const isRowSafe = (row) => [0, 1, 2].some((l) => row.filter((o) => o.lane === l).every((o) => KINDS[o.kind].block !== 'full'));

const fullLanes = (row) => new Set(row.filter((o) => KINDS[o.kind].block === 'full').map((o) => o.lane)).size;

/**
 * The next row of obstacles, harder with `t` (0 at the start, 1 at full pace).
 * Never three closed lanes; a row of three is all jump or slide kinds, so there is always a way.
 */
export const makeRow = (rng, t) => {
  const r = rng();
  const pickKind = (allowFull = true) => {
    const k = rng();
    if (!allowFull) return k < 0.4 ? 'barrier' : k < 0.55 ? 'gap' : 'beam';
    return k < 0.24 ? 'barrier' : k < 0.34 ? 'gap' : k < 0.54 ? 'beam' : k < 0.72 ? 'crate' : k < 0.86 ? 'energy' : 'rover';
  };
  const lanes = [0, 1, 2].sort(() => rng() - 0.5);
  let row;
  if (r < 0.45 - t * 0.2) row = [{ lane: lanes[0], kind: pickKind() }];
  else if (r < 0.85 - t * 0.1) row = [{ lane: lanes[0], kind: pickKind() }, { lane: lanes[1], kind: pickKind() }];
  else row = lanes.map((lane) => ({ lane, kind: pickKind(false) }));
  // At most one rover a row, and when one drives in, nothing else in the row closes a lane.
  let seenRover = false;
  row = row.map((o) => { if (o.kind !== 'rover') return o; if (seenRover) return { ...o, kind: 'barrier' }; seenRover = true; return o; });
  if (seenRover) row = row.map((o) => (o.kind !== 'rover' && KINDS[o.kind].block === 'full' ? { ...o, kind: 'beam' } : o));
  if (fullLanes(row) > 2 || !isRowSafe(row)) row = [{ lane: lanes[0], kind: 'crate' }];
  return row;
};

export default class RunnerSim {
  /**
   * seed; startSpeed / accel / maxSpeed (a level sets its own pace);
   * questionSource(sim) → question | null and gates (how many make a level) turn on the maths gates;
   * rowSource(sim) → row | null replaces the obstacle rows (tests).
   */
  constructor({ seed = 1, startSpeed = START_SPEED, accel = ACCEL, maxSpeed = MAX_SPEED, rowSource = null, questionSource = null, gates = 0, powerups = true, stopToAnswer = false, crashOut = false } = {}) {
    this.stopToAnswer = stopToAnswer;
    this.crashOut = crashOut;
    this.rng = rngFrom(seed);
    this.rowSource = rowSource;
    this.questionSource = questionSource;
    this.gatesTotal = questionSource ? gates || 10 : 0;
    this.accel = accel;
    this.maxSpeed = maxSpeed;
    this.powerupsOn = powerups;
    this.reset(startSpeed);
  }

  reset(startSpeed = this.startSpeed ?? START_SPEED) {
    this.startSpeed = startSpeed;
    this.phase = 'ready';        // ready | running | over | cleared
    this.time = 0;
    this.dist = 0;
    this.speed = startSpeed;
    this.lane = 1;
    this.x = LANE_X[1];
    this.y = 0;
    this.vy = 0;
    this.slide = 0;
    this.stumble = 0;
    this.invuln = 0;
    this.hearts = HEARTS;
    this.coins = 0;
    this.dodged = 0;             // rows passed in a row without a crash
    this.streak = 0;             // right answers in a row
    this.correct = 0;
    this.wrong = 0;
    this.crashes = 0;
    this.score = 0;
    this.obstacles = [];         // { id, kind, lane, z, hit, row }
    this.coinsList = [];         // { id, lane, z, y, taken }
    this.powerups = [];          // { id, kind, lane, z, taken }
    this.rows = [];              // { id, z, passed }
    this.nextRowZ = 45;
    this.nextId = 1;
    this.events = [];
    this.gate = null;            // { id, z, startZ, q, shownAt, laneAt }
    this.gatesDone = 0;
    this.announceAt = this.questionSource ? (this.stopToAnswer ? 3 : 1.2) : Infinity;
    this.shield = false;
    this.magnet = 0;
    this.boost = 0;
    this.lastLaneAt = -1;
  }

  start() { if (this.phase === 'ready') { this.phase = 'running'; this.emit('start'); } }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  drain() { const e = this.events; this.events = []; return e; }

  get grounded() { return this.y <= 0.0001; }
  /** Stopped, waiting for an answer. */
  get asking() { return !!this.gate?.ask; }
  get sliding() { return this.slide > 0; }
  get pace() { return Math.min(1, (this.speed - this.startSpeed) / Math.max(1, this.maxSpeed - this.startSpeed)); }
  /** The lane the runner's body is in (nearest), which is what a gate reads. */
  get bodyLane() { let best = 0; LANE_X.forEach((x, i) => { if (Math.abs(x - this.x) < Math.abs(LANE_X[best] - this.x)) best = i; }); return best; }
  /** Seconds until the gate arrives, and the share of its time left (for the HUD's timer). */
  get gateLeft() {
    if (!this.gate) return null;
    if (this.gate.ask) return { seconds: Math.max(0, this.gate.left), share: Math.max(0, Math.min(1, this.gate.left / this.gate.total)) };
    const left = Math.max(0, this.gate.z - this.dist);
    return { seconds: left / Math.max(1, this.speed), share: Math.min(1, left / Math.max(1, this.gate.z - this.gate.startZ)) };
  }

  left() { this.move(-1); }
  right() { this.move(1); }
  move(d) {
    if (this.phase !== 'running' || this.asking) return;
    const n = Math.max(0, Math.min(2, this.lane + d));
    if (n !== this.lane) { this.lane = n; this.lastLaneAt = this.time; this.emit('lane', { dir: d }); }
  }

  jump() {
    if (this.phase !== 'running' || !this.grounded || this.asking) return;
    this.slide = 0;
    this.vy = JUMP_V;
    this.emit('jump');
  }

  slideDown() {
    if (this.phase !== 'running' || this.asking) return;
    if (!this.grounded) this.vy = Math.min(this.vy, -22);
    this.slide = SLIDE_TIME;
    this.emit('slide');
  }

  /* ── Rows ── */

  addRow(row, z) {
    if (row.some((o) => o.kind === 'rover')) z += 8; // room behind a rover too
    const id = this.nextId++;
    this.rows.push({ id, z, passed: false });
    for (const o of row) this.obstacles.push({ id: this.nextId++, kind: o.kind, lane: o.lane, z, hit: false, row: id });
    this.placeCoins(row, z);
    // Room to react: at least 0.85 s of running between rows, more when a rover closes in.
    const rover = row.some((o) => o.kind === 'rover');
    return z + Math.max(16, (this.speed + (rover ? ROVER_V * 2 : 0)) * (0.95 - this.pace * 0.15)) + (rover ? 6 : 0) + this.rng() * 8;
  }

  /** Endless mode (no questions): rows all the way to the horizon. */
  spawnRows() {
    while (this.nextRowZ < this.dist + 140) {
      const row = this.rowSource?.(this) || makeRow(this.rng, this.pace);
      this.nextRowZ = this.addRow(row, this.nextRowZ);
    }
  }

  /** Maths mode: rows between here and the gate's clear zone, then a power-up maybe. */
  fillSegment(fromZ, toZ) {
    let z = Math.max(this.nextRowZ, fromZ);
    while (z < toZ) {
      const row = this.rowSource?.(this) || makeRow(this.rng, this.pace);
      // A rover drives towards the runner: give it its own room before the clear zone ends.
      if (row.some((o) => o.kind === 'rover') && z + 6 > toZ) break;
      z = this.addRow(row, z);
    }
    if (this.powerupsOn && this.rng() < 0.4) {
      const at = fromZ + (toZ - fromZ) * (0.3 + this.rng() * 0.4);
      const near = this.obstacles.filter((o) => Math.abs(o.z - at) < 8).map((o) => o.lane);
      const free = [0, 1, 2].filter((l) => !near.includes(l));
      if (free.length) {
        const kind = ['shield', 'magnet', 'boost'][Math.floor(this.rng() * 3)];
        this.powerups.push({ id: this.nextId++, kind, lane: free[Math.floor(this.rng() * free.length)], z: at, taken: false });
      }
    }
  }

  /**
   * Coins are the guide line: they show the safe way through a row. An arc over what you jump, a low line under
   * what you slide beneath, a straight row down a lane that is open.
   */
  placeCoins(row, z) {
    const coin = (lane, at, y = 1) => this.coinsList.push({ id: this.nextId++, lane, z: at, y, taken: false });
    const blocked = new Set(row.map((o) => o.lane));
    const free = [0, 1, 2].filter((l) => !blocked.has(l));
    const low = row.find((o) => KINDS[o.kind].block === 'low');
    const high = row.find((o) => KINDS[o.kind].block === 'high');
    const r = this.rng();
    const pick = this.rng();
    if (free.length && (r < 0.55 || (!low && !high))) {
      const lane = free[Math.floor(pick * free.length)];
      for (let i = -4; i <= 3; i += 1) coin(lane, z + i * 2.2);
    } else if (low && (r < 0.85 || !high)) {
      const half = KINDS[low.kind].depth / 2;
      for (let i = -3; i <= 3; i += 1) coin(low.lane, z + i * (1.4 + half * 0.25), 1 + 1.6 * (1 - (i / 3.5) ** 2));
    } else if (high) {
      for (let i = -3; i <= 3; i += 1) coin(high.lane, z + i * 1.8, 0.55);
    }
  }

  /* ── Gates ── */

  announce() {
    const q = this.questionSource(this);
    if (!q) return;
    const lead = Math.max(25, this.speed * q.time);
    const z = this.dist + lead;
    this.gate = { id: this.nextId++, z, startZ: this.dist, q, shownAt: this.time };
    this.fillSegment(this.dist + 16, z - Math.max(this.speed * CLEAR_TIME, 14));
    this.nextRowZ = z + 12;
    this.emit('question', { q, z });
  }

  /** Stop-to-answer: stop the run and ask. The road just ahead is cleared, so the restart is fair. */
  ask() {
    const q = this.questionSource(this);
    if (!q) return;
    this.obstacles = this.obstacles.filter((o) => o.z < this.dist - 3 || o.z > this.dist + 30);
    this.slide = 0;
    this.gate = { id: this.nextId++, z: this.dist, startZ: this.dist, q, shownAt: this.time, ask: true, left: q.time, total: q.time };
    this.emit('question', { q, z: this.dist, ask: true });
  }

  /** Stop-to-answer: the player's choice (0–2), or −1 when the time ran out. The run resumes. */
  answer(picked) {
    const g = this.gate;
    if (this.phase !== 'running' || !g?.ask) return;
    const ok = picked === g.q.right;
    const responseMs = Math.round((this.time - g.shownAt) * 1000);
    this.gate = null;
    this.gatesDone += 1;
    if (ok) {
      this.correct += 1;
      this.streak += 1;
      this.score += 100 + 10 * Math.min(this.streak, 10);
    } else {
      this.wrong += 1;
      this.streak = 0;
      this.hearts -= 1;
    }
    this.emit('gate', { ok, picked, right: g.q.right, q: g.q, responseMs, streak: this.streak, hearts: this.hearts, asked: true, timeout: picked < 0 });
    if (this.hearts <= 0) { this.phase = 'over'; this.emit('over'); return; }
    if (this.gatesDone >= this.gatesTotal) { this.phase = 'cleared'; this.emit('clear'); return; }
    this.announceAt = this.time + 11 + this.rng() * 5;   // a good long run before the next question (2026-12-19)
  }

  resolveGate() {
    const g = this.gate;
    const picked = this.bodyLane;
    const ok = picked === g.q.right;
    const responseMs = this.lastLaneAt >= g.shownAt ? Math.round((this.lastLaneAt - g.shownAt) * 1000) : null;
    this.gate = null;
    this.gatesDone += 1;
    if (ok) {
      this.correct += 1;
      this.streak += 1;
      this.score += 100 + 10 * Math.min(this.streak, 10);
    } else {
      this.wrong += 1;
      this.streak = 0;
      this.hearts -= 1;
      this.stumble = 0.5;
    }
    this.emit('gate', { ok, picked, right: g.q.right, q: g.q, responseMs, streak: this.streak, hearts: this.hearts });
    if (this.hearts <= 0) { this.phase = 'over'; this.emit('over'); return; }
    if (this.gatesDone >= this.gatesTotal) { this.phase = 'cleared'; this.emit('clear'); return; }
    this.announceAt = this.time + 0.6;
  }

  /* ── The step ── */

  update(dt) {
    if (this.phase !== 'running') return;
    this.time += dt;
    if (this.asking) { this.gate.left -= dt; if (this.gate.left <= 0) this.answer(-1); return; }
    this.speed = Math.min(this.maxSpeed, this.speed + this.accel * dt);
    const run = this.speed * (this.stumble > 0 ? 0.55 : 1);
    this.dist += run * dt;
    this.score += run * dt;

    const tx = LANE_X[this.lane];
    const dx = tx - this.x;
    const step = 16 * dt;
    this.x = Math.abs(dx) <= step ? tx : this.x + Math.sign(dx) * Math.max(step, Math.abs(dx) * Math.min(1, dt * 10));
    if (Math.abs(tx - this.x) < 0.001) this.x = tx;

    if (!this.grounded || this.vy > 0) {
      this.vy -= GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y <= 0) { this.y = 0; this.vy = 0; this.emit('land'); }
    }
    if (this.slide > 0 && this.grounded) this.slide = Math.max(0, this.slide - dt);
    this.stumble = Math.max(0, this.stumble - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.magnet = Math.max(0, this.magnet - dt);
    this.boost = Math.max(0, this.boost - dt);
    // A rover wakes up 30 m out and drives in (from further away it would run into the row before it).
    for (const o of this.obstacles) if (KINDS[o.kind].moves && !o.hit && o.z - this.dist < 30) o.z -= ROVER_V * dt;

    if (this.questionSource && !this.stopToAnswer) {
      if (!this.gate && this.time >= this.announceAt && this.gatesDone < this.gatesTotal) this.announce();
    } else this.spawnRows();
    this.collide();
    if (this.phase !== 'running') return;
    if (this.stopToAnswer && this.questionSource && this.time >= this.announceAt && this.grounded && this.gatesDone < this.gatesTotal) { this.ask(); return; }
    if (this.gate && this.dist >= this.gate.z) { this.resolveGate(); if (this.phase !== 'running') return; }

    for (const row of this.rows) {
      if (!row.passed && row.z < this.dist - 1) {
        row.passed = true;
        if (!this.obstacles.some((o) => o.row === row.id && o.hit)) { this.dodged += 1; this.emit('pass', { row: row.id }); }
      }
    }
    const behind = this.dist - 14;
    this.obstacles = this.obstacles.filter((o) => o.z > behind);
    this.coinsList = this.coinsList.filter((c) => c.z > behind && !c.taken);
    this.powerups = this.powerups.filter((p) => p.z > behind && !p.taken);
    this.rows = this.rows.filter((r) => r.z > behind);
  }

  /** Does an obstacle hit the runner now? */
  hits(o) {
    const k = KINDS[o.kind];
    if (Math.abs(o.z - this.dist) > k.depth / 2 + 0.35) return false;
    // A gap only takes you if your body is over the hole, not when you brush its edge changing lane.
    if (Math.abs(LANE_X[o.lane] - this.x) > (o.kind === 'gap' ? 0.75 : 1.15)) return false;
    if (k.block === 'low') return this.y < k.height - 0.05;
    if (k.block === 'high') return !(this.sliding && this.y < 0.2);
    return true;
  }

  collide() {
    for (const o of this.obstacles) {
      if (o.hit || !this.hits(o)) continue;
      o.hit = true;
      if (this.invuln > 0) continue;
      // Power-ups protect from obstacles only — never from a maths gate.
      if (this.boost > 0) { this.emit('smash', { kind: o.kind }); continue; }
      if (this.shield) { this.shield = false; this.invuln = 1; this.emit('shieldBreak', { kind: o.kind }); continue; }
      if (this.crashOut) {
        // One hit and the run is over.
        this.crashes += 1;
        this.emit('crash', { kind: o.kind, hearts: 0, out: true });
        this.phase = 'over';
        this.emit('over');
        return;
      }
      this.hearts -= 1;
      this.crashes += 1;
      this.dodged = 0;
      this.stumble = 0.6;
      this.invuln = 1.6;
      if (!this.questionSource) this.speed = Math.max(this.startSpeed, this.speed * 0.8);
      this.emit('crash', { kind: o.kind, hearts: this.hearts });
      if (this.hearts <= 0) { this.phase = 'over'; this.emit('over'); return; }
    }
    const mid = this.y + (this.sliding ? 0.5 : 0.95);
    for (const c of this.coinsList) {
      if (c.taken) continue;
      const pulled = this.magnet > 0 && c.z - this.dist < 12 && c.z - this.dist > -1;
      if (!pulled && (Math.abs(c.z - this.dist) > 0.9 || Math.abs(LANE_X[c.lane] - this.x) > 0.9 || Math.abs(c.y - mid) > 1.25)) continue;
      if (pulled && c.z - this.dist > 1.2) continue; // pulled in as the runner reaches it
      c.taken = true;
      this.coins += 1;
      this.score += 10;
      this.emit('coin', { lane: c.lane, z: c.z, y: c.y, pulled });
    }
    for (const p of this.powerups) {
      if (p.taken || Math.abs(p.z - this.dist) > 1 || Math.abs(LANE_X[p.lane] - this.x) > 1 || Math.abs(1.2 - mid) > 1.4) continue;
      p.taken = true;
      if (p.kind === 'shield') this.shield = true; else this[p.kind] = POWER_TIME[p.kind];
      this.emit('power', { kind: p.kind, lane: p.lane, z: p.z });
    }
  }

  snapshot() {
    const keep = ['phase', 'time', 'dist', 'speed', 'lane', 'x', 'hearts', 'coins', 'dodged', 'streak', 'correct', 'wrong', 'crashes', 'score', 'obstacles', 'coinsList', 'powerups', 'rows', 'nextRowZ', 'nextId', 'startSpeed', 'gate', 'gatesDone', 'announceAt', 'shield', 'magnet', 'boost', 'lastLaneAt'];
    return JSON.parse(JSON.stringify(Object.fromEntries(keep.map((k) => [k, this[k]]))));
  }

  restore(s) {
    Object.assign(this, JSON.parse(JSON.stringify(s)));
    this.y = 0; this.vy = 0; this.slide = 0; this.stumble = 0; this.invuln = 1.2; this.events = [];
  }
}
