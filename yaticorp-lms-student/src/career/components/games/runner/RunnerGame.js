import * as THREE from 'three';
import RunnerSim, { LANE_X, MAX_SPEED } from './sim';
import { buildCharacter, characterById } from './character';
import { World, Obstacles, Coins, Effects } from './world';
import { AnswerGates, Powerups, Aura } from './gates';
import { buildGlbCharacter } from './glbCharacter';
import { ENVS, Scenery, buildKit } from './environments';

/**
 * Math Runner 3D's engine (Part 1, 2026-12-18): one WebGL canvas, the sim, the runner, the world and the camera.
 * React owns the menus and HUD; this owns the frame loop. It talks back through two callbacks:
 *   onEvent(type, data) — start, countdown, lane, jump, slide, land, coin, crash, pass, over (for sound and UI)
 *   onTick(stats)       — ~10 times a second: distance, score, coins, hearts, streak, speed, phase
 *
 * Modes: menu (runner idles, the camera drifts round the front) → countdown → run → over.
 *
 * Part 2 (2026-12-18): setLevel({ questionSource, gates, startSpeed, accel, maxSpeed }) turns a run into a level of
 * maths gates. More events: question, gate, clear, power, shieldBreak, smash. stats() carries the open question.
 *
 * Part 3 (2026-12-18): hosted by React Three Fiber (./RunnerCanvas.tsx). R3F owns the WebGL renderer, the frame
 * loop, the canvas size and the pixel ratio; it hands this its renderer, scene and camera and calls frame(dt) from
 * useFrame. The engine keeps its sim-driven, pooled, imperative world. Also: four environments (setEnvironment),
 * the rigged GLB runner, the level-complete light, a small camera punch on a right answer.
 */
export const QUALITY = {
  low: { dpr: 1, shadows: false, buildings: 50, stars: 400, particles: 220, antialias: false },
  medium: { dpr: 1.5, shadows: false, buildings: 85, stars: 800, particles: 420, antialias: true },
  high: { dpr: 2, shadows: true, buildings: 120, stars: 1200, particles: 600, antialias: true }
};

/** A first guess at the device: small touch devices and few cores get less. */
export const detectQuality = () => {
  if (typeof window === 'undefined') return 'medium';
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  const mem = navigator.deviceMemory || 8;
  const cores = navigator.hardwareConcurrency || 8;
  if (coarse && (mem <= 4 || cores <= 4)) return 'low';
  if (coarse || mem <= 4) return 'medium';
  return 'high';
};

const DETAIL = { low: 0.45, medium: 0.75, high: 1 };
const POWER_COLORS = { shield: 0x38bdf8, magnet: 0xf43f5e, boost: 0xf59e0b };
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);

export default class RunnerGame {
  /**
   * host: { gl, scene, camera, setDpr(n), size() → { width, height } } from R3F.
   * gltf: the loaded GLB runner (or null: only the procedural runners).
   */
  constructor(host, { character = 'nova', quality = 'auto', reduced = false, gltf = null, env = 'jungle', onEvent = () => {}, onTick = () => {} } = {}) {
    this.host = host;
    this.gltf = gltf;
    this.onEvent = onEvent;
    this.onTick = onTick;
    this.reduced = reduced;
    this.qualityName = quality;
    this.auto = quality === 'auto';
    this.q = { ...QUALITY[this.auto ? detectQuality() : quality] };
    this.mode = 'menu';
    this.paused = false;
    this.time = 0;
    this.camBlend = 0;           // 0 = menu camera, 1 = run camera
    this.shake = 0;
    this.countdown = 0;
    this.tickClock = 0;
    this.frameTimes = [];
    this.level = null;
    this.sim = new RunnerSim({ seed: this.seed() });

    const r = host.gl;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = this.q.shadows;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = r;

    this.scene = host.scene;
    this.camera = host.camera;
    Object.assign(this.camera, { fov: 62, near: 0.1, far: 900 });
    this.camera.updateProjectionMatrix();

    // Lights: a cool sky, a gold key that follows the runner (and casts shadows on High), a cyan rim from behind.
    this.hemi = new THREE.HemisphereLight(0x9cc7ff, 0x24104d, 1.15);
    this.scene.add(this.hemi);
    const key = new THREE.DirectionalLight(0xfff4dc, 2.4);   // the sun
    key.position.set(-6, 12, -8);
    key.castShadow = this.q.shadows;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 40 });
    this.scene.add(key, key.target);
    this.key = key;
    const rim = new THREE.DirectionalLight(0xffffff, 0.6);
    rim.position.set(4, 5, 10);
    this.scene.add(rim);
    this.rim = rim;

    this.world = new World(this.scene, this.q);
    this.obstacles = new Obstacles(this.scene, this.q);
    this.coins = new Coins(this.scene);
    this.fx = new Effects(this.scene, this.q);
    this.gates = new AnswerGates(this.scene);
    this.powerups = new Powerups(this.scene);
    this.aura = new Aura(this.scene);
    this.scenery = new Scenery(this.scene, DETAIL[this.qualityKey()], this.q.shadows);
    this.glowT = 0;
    this.punch = 0;
    this.setEnvironment(env);
    this.setCharacter(character);
    this.resize();
  }

  qualityKey() { return this.auto ? detectQuality() : this.qualityName; }

  /** One of the four environments (./environments.ts): same track and engine, another look. */
  setEnvironment(id) {
    const look = ENVS[id] || ENVS.jungle;
    this.env = look.id;
    this.world.setLook(look);
    this.scenery.show(look.id);
    this.hemi.color.set(look.hemi[0]); this.hemi.groundColor.set(look.hemi[1]); this.hemi.intensity = look.hemi[2];
    this.rim.color.set(look.rim);
    this.key.color.set(look.sun[0]); this.key.intensity = look.sun[1];
  }

  /** The Blender world kit has loaded (./environments.ts): scenery, obstacles and coins become its models. */
  setKit(gltf) {
    if (this.kit || !gltf) return;
    this.kit = buildKit(gltf);
    this.scenery.setKit(this.kit);
    this.obstacles.setKit(this.kit);
    this.coins.setKit(this.kit);
  }

  /* ── Settings ── */

  /** The GLB runner has loaded: swap it in if a GLB character is chosen. */
  setModel(gltf) {
    if (this.gltf === gltf) return;
    this.gltf = gltf;
    if (characterById(this.characterId).model === 'glb') this.setCharacter(this.characterId);
  }

  setCharacter(id) {
    this.characterId = id;
    const x = this.runner?.root.position.clone();
    this.runner?.dispose();
    const def = characterById(id);
    this.runner = def.model === 'glb' && this.gltf
      ? buildGlbCharacter(this.gltf, { id: def.id, name: def.name, tint: def.tint, accent: def.accentGlow }, { shadows: this.q.shadows })
      : buildCharacter(def.model === 'glb' ? characterById('nova') : def, { shadows: this.q.shadows });
    if (x) this.runner.root.position.copy(x);
    this.scene.add(this.runner.root);
    this.runner.setBase(this.mode === 'run' ? 'run' : 'idle');
    if (this.mode === 'menu' && x) { this.runner.play('celebrate', 0.2); this.celebrateUntil = this.time + 1.2; }
  }

  setQuality(name) {
    this.auto = name === 'auto';
    this.qualityName = name;
    const q = QUALITY[this.auto ? detectQuality() : name];
    const shadowsChanged = q.shadows !== this.q.shadows;
    this.q = { ...q };
    this.renderer.shadowMap.enabled = q.shadows;
    this.key.castShadow = q.shadows;
    this.world.setQuality(q);
    if (shadowsChanged) this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; if (o.isMesh) o.castShadow = q.shadows && o.name !== 'blob'; });
    this.resize();
  }

  setReduced(on) { this.reduced = on; }
  /** Character select: the runner moves to the open side of the screen and turns slowly, as a big preview. */
  setPreview(on) { this.preview = on; }
  setPaused(p) { this.paused = p; if (p) this.emitTick(); }

  /** R3F sizes the canvas and the camera's aspect; this sets the pixel ratio and notes a phone held upright. */
  resize() {
    const { width: w, height: h } = this.host.size();
    this.dpr = Math.min(window.devicePixelRatio || 1, this.q.dpr);
    this.host.setDpr(this.dpr);
    this.portrait = (w || 1) / (h || 1) < 0.85;
  }

  /* ── Flow ── */

  seed() { return Math.floor(Math.random() * 2 ** 32); }

  /** A level of maths gates (null: back to the endless run). A fresh sim; the next startRun begins it. */
  setLevel(level) {
    this.level = level;
    this.sim = new RunnerSim({ seed: this.seed(), ...(level || {}) });
    this.gates.clear();
  }

  toMenu() {
    this.mode = 'menu';
    this.sim.reset();
    this.obstacles.clear();
    this.gates.clear();
    this.powerups.clear();
    this.runner.setBase('idle');
    this.runner.play('idle', 0.3);
    this.runner.root.visible = true;
    this.emitTick();
  }

  /** Start a fresh run, or carry on a saved one (from the menu's Continue). */
  startRun(snapshot = null) {
    if (snapshot) this.sim.restore(snapshot); else this.sim.reset();
    this.gates.restore(snapshot && !this.sim.gate?.ask ? this.sim.gate : null);
    this.sim.phase = snapshot ? 'running' : 'ready';
    this.mode = 'countdown';
    this.countdown = this.reduced ? 1.2 : 2.4;
    this.lastCount = null;
    this.paused = false;
    this.runner.setBase('idle');
    this.emitTick();
  }

  input(action) {
    if (this.mode !== 'run' || this.paused) return;
    const s = this.sim;
    if (action === 'left') s.left();
    else if (action === 'right') s.right();
    else if (action === 'jump') s.jump();
    else if (action === 'slide') s.slideDown();
  }

  /** Stop-to-answer: the player's choice for the question on screen (0–2). */
  answer(i) { if (this.mode === 'run' && !this.paused) this.sim.answer(i); }

  snapshot() { return this.mode === 'run' && this.sim.phase === 'running' ? this.sim.snapshot() : null; }

  /* ── The frame ── */

  frame(dt) {
    const { width: w, height: h } = this.host.size();
    this.portrait = (w || 1) / (h || 1) < 0.85;
    this.time += dt;
    const s = this.sim;
    const live = !this.paused;

    if (live && this.mode === 'countdown') {
      this.countdown -= dt;
      const n = Math.ceil(this.countdown / (this.reduced ? 0.4 : 0.8));
      if (n !== this.lastCount && n > 0) { this.lastCount = n; this.onEvent('countdown', { n }); }
      if (this.countdown <= 0) {
        this.mode = 'run';
        if (s.phase === 'ready') s.start(); else s.events.push({ type: 'start' });
        this.runner.setBase('run');
        this.runner.play('run', 0.2);
        this.onEvent('countdown', { n: 0 });
      }
    }
    if (live && this.mode === 'run') {
      const steps = Math.ceil(dt / (1 / 40)) || 1;
      for (let i = 0; i < steps && s.phase === 'running'; i += 1) s.update(dt / steps);
    }
    if (this.mode === 'run' || this.mode === 'over') this.handle(s.drain());

    // The runner follows the sim.
    const root = this.runner.root;
    const sliding = s.sliding && s.grounded;
    root.position.set(s.x, s.y, -s.dist);
    const lean = (s.x - LANE_X[s.lane]) * 0.16;
    this.runner.body.rotation.z = lerp(this.runner.body.rotation.z, this.mode === 'run' ? lean : 0, Math.min(1, dt * 10));
    if (this.mode === 'run' && live) {
      if (s.asking) { /* standing, waiting for the answer */ }
      else if (sliding && this.runner.state !== 'slide') this.runner.play('slide', 0.1);
      else if (!sliding && this.runner.state === 'slide') this.runner.play(s.grounded ? 'run' : 'jump', 0.15);
      this.runner.actions.run.timeScale = 0.75 + (s.speed / MAX_SPEED) * 0.75;
    }
    root.getObjectByName('blob').position.y = 0.015 - s.y;
    root.getObjectByName('blob').scale.setScalar(Math.max(0.4, 1 - s.y * 0.25));
    // Blink while safe after a crash (a steady glow instead with reduced motion).
    root.visible = this.mode !== 'run' || s.invuln <= 0 || this.reduced || Math.floor(this.time * 10) % 2 === 0;
    if (live || this.mode === 'menu') this.runner.update(dt);
    const turn = this.mode === 'menu' && this.preview && !this.reduced ? Math.sin(this.time * 0.7) * 0.7 : 0;
    this.runner.body.rotation.y = lerp(this.runner.body.rotation.y, turn, Math.min(1, dt * 3));
    if (this.celebrateUntil && this.time > this.celebrateUntil && this.mode === 'menu') { this.celebrateUntil = 0; this.runner.play('idle', 0.3); }

    // Pooled meshes.
    this.obstacles.sync(this.mode === 'menu' ? [] : s.obstacles);
    if (live) this.obstacles.update(dt, this.reduced);
    this.coins.sync(this.mode === 'menu' ? [] : s.coinsList, this.time);
    this.powerups.sync(this.mode === 'menu' ? [] : s.powerups, this.time);
    if (live) this.gates.update(dt, this.time, s.dist, this.reduced);
    this.aura.update(s, this.time, this.reduced || this.mode === 'menu');
    if (live) this.scenery.update(dt, this.camera.position.z, this.reduced);
    if (this.glowT > 0 && live) { this.glowT = Math.max(0, this.glowT - dt); this.world.glow(Math.min(1, this.glowT) * 0.9); }

    this.camera_(dt);
    this.world.update(dt, this.camera.position.z, this.reduced);
    this.fx.update(dt, this.camera.position.z, this.mode === 'run' && !this.reduced ? (s.speed - 15) / (MAX_SPEED - 15) : 0, !live);

    this.key.position.set(s.x - 6, 12, -s.dist - 8);
    this.key.target.position.set(s.x, 0, -s.dist - 2);

    this.renderer.render(this.scene, this.camera);
    this.governor(dt);
    this.tickClock += dt;
    if (this.tickClock > 0.1) { this.tickClock = 0; this.emitTick(); }
  }

  handle(events) {
    const s = this.sim;
    for (const e of events) {
      if (e.type === 'jump') this.runner.play('jump', 0.08);
      else if (e.type === 'land' && this.mode === 'run') { if (!s.sliding) this.runner.play('land', 0.06); this.fx.burst(s.x, 0.1, -s.dist, 0x93c5fd, 10, 2); }
      else if (e.type === 'lane' && s.grounded && !s.sliding) this.runner.play(e.dir < 0 ? 'dodgeL' : 'dodgeR', 0.08);
      else if (e.type === 'coin') this.fx.burst(LANE_X[e.lane], e.y, -e.z, 0xfacc15, 12, 3);
      else if (e.type === 'crash') {
        this.fx.burst(s.x, 1.1, -s.dist - 0.6, 0xf472b6, 40, 6);
        if (!this.reduced) this.shake = 0.45;
        if (e.hearts > 0) this.runner.play(e.kind === 'gap' ? 'fall' : 'stumble', 0.06);
      } else if (e.type === 'over') {
        this.mode = 'over';
        this.runner.setBase('stumbleHold');
        this.runner.play('stumbleHold', 0.1);
      } else if (e.type === 'question') {
        // Stop-to-answer: the runner waits; otherwise the three lane gates appear down the track.
        if (e.ask) { this.runner.setBase('idle'); this.runner.play('idle', 0.25); } else this.gates.show(s.gate?.id ?? 0, e.q, e.z);
      } else if (e.type === 'gate') {
        if (e.asked) { this.runner.setBase('run'); this.runner.play('run', 0.15); } else this.gates.resolve(e.picked, e.right);
        if (e.ok) {
          this.fx.burst(s.x, 1.4, -s.dist - 1, 0x22c55e, 46, 6);
          this.fx.burst(s.x, 2.9, -s.dist - 1, 0xa7f3d0, 20, 4);
          this.runner.play('cheer', 0.08);
          if (!this.reduced) this.punch = 1;
        } else {
          this.fx.burst(s.x, 1.2, -s.dist - 0.8, 0xef4444, 46, 6);
          if (!this.reduced) this.shake = 0.35;
          if (e.hearts > 0) this.runner.play('wrong', 0.06);
        }
      } else if (e.type === 'clear') {
        this.mode = 'over';
        this.runner.setBase('victory');
        this.runner.play('victory', 0.3);
        this.fx.burst(s.x, 2, -s.dist - 2, 0xfacc15, Math.min(60, this.q.particles / 6), 7);
        this.glowT = 2.6;
      } else if (e.type === 'power') this.fx.burst(LANE_X[e.lane], 1.1, -e.z, POWER_COLORS[e.kind], 30, 5);
      else if (e.type === 'shieldBreak' || e.type === 'smash') {
        this.fx.burst(s.x, 1.1, -s.dist - 0.8, e.type === 'smash' ? 0xf59e0b : 0x38bdf8, 34, 6);
        if (!this.reduced) this.shake = 0.2;
      }
      this.onEvent(e.type, { ...e, stats: this.stats() });
    }
  }

  camera_(dt) {
    const s = this.sim;
    const z = -s.dist;
    const want = this.mode === 'menu' ? 0 : 1;
    this.camBlend += (want - this.camBlend) * Math.min(1, dt * (want ? 1.6 : 2.5));
    const b = ease(Math.min(1, Math.max(0, this.camBlend)));
    const t = this.reduced ? 0 : this.time;
    // Menu: in front of the runner, drifting slowly; the runner sits right of the menu on wide screens, above it on phones.
    const sideways = this.portrait ? 0 : this.preview ? 1.9 : 1.3;
    const mp = new THREE.Vector3(s.x + 1.6 + Math.sin(t * 0.25) * 1.1, 1.75 + Math.sin(t * 0.18) * 0.15, z - (this.portrait ? 6.2 : 4.6));
    const ml = new THREE.Vector3(s.x + sideways, this.portrait ? (this.preview ? 0.1 : 0.55) : 1.15, z);
    // Run: low and close behind the runner, tipped down so the horizon sits high and the corridor fills the view.
    const slideDip = s.sliding && s.grounded ? 0.5 : 0;
    const rp = new THREE.Vector3(s.x * 0.6, (this.portrait ? 3.0 : 2.4) + s.y * 0.35 - slideDip * 0.6, z + (this.portrait ? 6.0 : 5.2));
    const rl = new THREE.Vector3(s.x * 0.75, (this.portrait ? -0.8 : -1.25) + s.y * 0.3, z - 12);
    const pos = mp.lerp(rp, b);
    const look = ml.lerp(rl, b);
    this.shake = Math.max(0, this.shake - dt);
    if (this.shake > 0 && !this.paused) { pos.x += (Math.random() - 0.5) * this.shake * 0.5; pos.y += (Math.random() - 0.5) * this.shake * 0.5; }
    if (!this.camPos) { this.camPos = pos.clone(); this.camLook = look.clone(); }
    const k = Math.min(1, dt * 9);
    this.camPos.lerp(pos, k);
    this.camLook.lerp(look, k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    const fovRun = (this.portrait ? 74 : 62) + (this.reduced ? 0 : ((s.speed - 15) / (MAX_SPEED - 15)) * 8);
    this.punch = Math.max(0, this.punch - dt * 3);
    const fov = lerp(this.portrait ? 62 : 45, fovRun, b) + this.punch * 2.5;
    if (Math.abs(this.camera.fov - fov) > 0.05) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
  }

  /** Auto quality: if frames keep running slow, lower the pixel ratio a step. */
  governor(dt) {
    if (!this.auto) return;
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 90) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes = [];
    const cur = this.dpr;
    let next = cur;
    if (avg > 1 / 40 && cur > 0.75) next = Math.max(0.75, cur - 0.25);
    else if (avg < 1 / 58 && cur < Math.min(window.devicePixelRatio || 1, this.q.dpr)) next = Math.min(this.q.dpr, cur + 0.25);
    if (next === cur) return;
    this.dpr = next;
    this.host.setDpr(next);
  }

  stats() {
    const s = this.sim;
    const g = s.gate;
    const left = s.gateLeft;
    return {
      phase: this.mode, cleared: s.phase === 'cleared', dist: Math.floor(s.dist), score: Math.floor(s.score), coins: s.coins, hearts: s.hearts,
      streak: this.level ? s.streak : s.dodged, speed: s.speed, lane: s.lane, y: s.y, sliding: s.sliding,
      gatesDone: s.gatesDone, gatesTotal: s.gatesTotal, correct: s.correct, wrong: s.wrong,
      question: g ? { id: g.id, text: g.q.q, options: g.q.options, topic: g.q.topic, share: left.share, seconds: left.seconds, ask: !!g.ask } : null,
      shield: s.shield, magnet: s.magnet, boost: s.boost
    };
  }

  emitTick() { this.onTick(this.stats()); }

  dispose() {
    this.runner.dispose();
    this.scenery.dispose();
    this.kit?.dispose();
    [this.hemi, this.key, this.key.target, this.rim].forEach((l) => l.removeFromParent());
    this.world.dispose();
    this.obstacles.dispose();
    this.coins.dispose();
    this.fx.dispose();
    this.gates.dispose();
    this.powerups.dispose();
    this.aura.dispose();
    this.scene.traverse((o) => { o.geometry?.dispose?.(); });
    // R3F owns the renderer and disposes it with the <Canvas>.
  }
}
