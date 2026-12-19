import RunnerSim, { KINDS } from './sim';

/**
 * Math Runner 3D without WebGL (Part 3, 2026-12-18): the same game drawn in 2D. It runs the very same RunnerSim
 * (lanes, obstacles, answer gates, timer, hearts, power-ups) and speaks the same events and stats as RunnerGame,
 * so the menus, HUD, questions, stars and progress work unchanged. A road in simple perspective on a 2D canvas.
 */
type Ev = Record<string, unknown> & { type: string };
// The sim is plain JS with fields set in reset(); typed loosely at this boundary.
type Sim = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const KIND_COLOR: Record<string, string> = { barrier: '#ffc400', crate: '#f03a35', beam: '#1e9bff', energy: '#f03a35', gap: '#ffc400', rover: '#f03a35' };
const POWER_COLOR: Record<string, string> = { shield: '#38bdf8', magnet: '#f43f5e', boost: '#f59e0b' };

export default class FallbackGame {
  host: HTMLElement;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  onEvent: (type: string, data: Record<string, unknown>) => void;
  onTick: (stats: unknown) => void;
  sim: Sim;
  level: Record<string, unknown> | null = null;
  mode: 'menu' | 'countdown' | 'run' | 'over' = 'menu';
  paused = false;
  countdown = 0;
  lastCount: number | null = null;
  reduced = false;
  tick = 0;
  raf = 0;
  last = performance.now();
  gateShow: { q: { options: string[] }; z: number; picked?: number; right?: number } | null = null;
  ro: ResizeObserver;

  constructor(host: HTMLElement, { reduced = false, onEvent, onTick }: { reduced?: boolean; onEvent: FallbackGame['onEvent']; onTick: FallbackGame['onTick'] }) {
    this.host = host;
    this.reduced = reduced;
    this.onEvent = onEvent;
    this.onTick = onTick;
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none';
    this.canvas.dataset.fallback2d = 'true';
    host.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
    this.sim = new RunnerSim({ seed: 1 });
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      this.frame(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  resize() {
    const d = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, this.host.clientWidth * d);
    this.canvas.height = Math.max(1, this.host.clientHeight * d);
  }

  /* The same controls as RunnerGame; the 3D-only ones do nothing here. */
  setCharacter() {} setQuality() {} setEnvironment() {} setModel() {}
  setReduced(on: boolean) { this.reduced = on; }
  setPaused(p: boolean) { this.paused = p; if (p) this.emitTick(); }
  setLevel(level: Record<string, unknown> | null) { this.level = level; this.sim = new RunnerSim({ seed: Math.floor(Math.random() * 2 ** 32), ...(level || {}) }); this.gateShow = null; }
  toMenu() { this.mode = 'menu'; this.sim.reset(); this.gateShow = null; this.emitTick(); }
  startRun(snapshot: unknown = null) {
    if (snapshot) this.sim.restore(snapshot); else this.sim.reset();
    this.sim.phase = snapshot ? 'running' : 'ready';
    this.gateShow = snapshot && this.sim.gate && !this.sim.gate.ask ? { q: this.sim.gate.q, z: this.sim.gate.z } : null;
    this.mode = 'countdown';
    this.countdown = this.reduced ? 1.2 : 2.4;
    this.lastCount = null;
    this.paused = false;
    this.emitTick();
  }
  input(a: string) {
    if (this.mode !== 'run' || this.paused) return;
    const s = this.sim;
    if (a === 'left') s.left(); else if (a === 'right') s.right(); else if (a === 'jump') s.jump(); else if (a === 'slide') s.slideDown();
  }
  answer(i: number) { if (this.mode === 'run' && !this.paused) this.sim.answer(i); }
  snapshot() { return this.mode === 'run' && this.sim.phase === 'running' ? this.sim.snapshot() : null; }

  frame(dt: number) {
    const s = this.sim;
    if (!this.paused && this.mode === 'countdown') {
      this.countdown -= dt;
      const n = Math.ceil(this.countdown / (this.reduced ? 0.4 : 0.8));
      if (n !== this.lastCount && n > 0) { this.lastCount = n; this.onEvent('countdown', { n }); }
      if (this.countdown <= 0) { this.mode = 'run'; if (s.phase === 'ready') s.start(); this.onEvent('countdown', { n: 0 }); }
    }
    if (!this.paused && this.mode === 'run') {
      const steps = Math.ceil(dt / (1 / 40)) || 1;
      for (let i = 0; i < steps && s.phase === 'running'; i += 1) s.update(dt / steps);
    }
    if (this.mode === 'run' || this.mode === 'over') {
      for (const e of s.drain() as Ev[]) {
        if (e.type === 'question' && !e.ask) this.gateShow = { q: e.q as { options: string[] }, z: e.z as number };
        if (e.type === 'gate' && this.gateShow) { this.gateShow.picked = e.picked as number; this.gateShow.right = e.right as number; }
        if (e.type === 'over' || e.type === 'clear') this.mode = 'over';
        this.onEvent(e.type, { ...e, stats: this.stats() });
      }
    }
    this.draw();
    this.tick += dt;
    if (this.tick > 0.1) { this.tick = 0; this.emitTick(); }
  }

  /** Screen position of track point (lane x in metres, z ahead of the runner in metres). */
  project(x: number, ahead: number) {
    const { width: W, height: H } = this.canvas;
    const horizon = H * 0.3;
    const k = 9 / (9 + Math.max(-4, ahead));
    return { x: W / 2 + x * (W / 8.5) * k, y: horizon + (H * 0.9 - horizon) * k, k };
  }

  draw() {
    const c = this.ctx;
    const s = this.sim;
    const { width: W, height: H } = this.canvas;
    const sky = c.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#050816'); sky.addColorStop(0.3, '#2a1466'); sky.addColorStop(1, '#0b1030');
    c.fillStyle = sky; c.fillRect(0, 0, W, H);
    // The road and its three lanes.
    const a = this.project(-3.6, 200), b = this.project(3.6, 200), d = this.project(3.6, -3), e = this.project(-3.6, -3);
    c.fillStyle = '#111a44'; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(d.x, d.y); c.lineTo(e.x, e.y); c.fill();
    c.strokeStyle = '#22d3ee'; c.lineWidth = Math.max(1, W / 400);
    for (const x of [-1.2, 1.2]) { const p = this.project(x, 200), q = this.project(x, -3); c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke(); }
    // Stripes that move, so the run feels like a run.
    c.fillStyle = 'rgba(148,197,255,.12)';
    for (let z = -(s.dist % 6); z < 120; z += 6) { const p = this.project(-3.6, z), q = this.project(3.6, z); c.fillRect(p.x, p.y, q.x - p.x, Math.max(1, 3 * p.k)); }

    const things: { z: number; draw: () => void }[] = [];
    for (const o of s.obstacles) {
      const ahead = o.z - s.dist;
      if (ahead < -3 || ahead > 120) continue;
      things.push({ z: ahead, draw: () => {
        const p = this.project([-2.4, 0, 2.4][o.lane], ahead);
        const w = (W / 8.5) * 2.1 * p.k;
        const kind = KINDS[o.kind as keyof typeof KINDS] as { height?: number; bottom?: number };
        const h = (kind.height ?? 0.5) * (W / 8.5) * p.k;
        c.fillStyle = KIND_COLOR[o.kind] || '#fff';
        if (o.kind === 'beam') { const y = p.y - 1.3 * (W / 8.5) * p.k; c.fillRect(p.x - w / 2, y - 0.4 * (W / 8.5) * p.k, w, 0.4 * (W / 8.5) * p.k); }
        else if (o.kind === 'gap') { c.fillRect(p.x - w / 2, p.y - 6 * p.k, w, 12 * p.k); c.strokeStyle = '#ff3b5c'; c.strokeRect(p.x - w / 2, p.y - 6 * p.k, w, 12 * p.k); }
        else c.fillRect(p.x - w / 2, p.y - h, w, h);
      } });
    }
    for (const coin of s.coinsList) {
      const ahead = coin.z - s.dist;
      if (coin.taken || ahead < -2 || ahead > 100) continue;
      things.push({ z: ahead, draw: () => { const p = this.project([-2.4, 0, 2.4][coin.lane], ahead); c.fillStyle = '#facc15'; c.beginPath(); c.arc(p.x, p.y - coin.y * (W / 8.5) * p.k, Math.max(2, 12 * p.k), 0, 7); c.fill(); } });
    }
    for (const pw of s.powerups) {
      const ahead = pw.z - s.dist;
      if (pw.taken || ahead < -2 || ahead > 100) continue;
      things.push({ z: ahead, draw: () => { const p = this.project([-2.4, 0, 2.4][pw.lane], ahead); c.fillStyle = POWER_COLOR[pw.kind]; c.beginPath(); c.arc(p.x, p.y - (W / 8.5) * p.k, Math.max(3, 20 * p.k), 0, 7); c.fill(); } });
    }
    const g = this.gateShow;
    if (g && g.z - s.dist > -3) {
      const ahead = g.z - s.dist;
      things.push({ z: ahead, draw: () => {
        g.q.options.forEach((label, i) => {
          const p = this.project([-2.4, 0, 2.4][i], ahead);
          const w = (W / 8.5) * 2.1 * p.k, h = (W / 8.5) * 2.8 * p.k;
          const col = g.right === undefined ? '#22d3ee' : i === g.right ? '#22c55e' : i === g.picked ? '#ef4444' : '#475569';
          c.strokeStyle = col; c.lineWidth = Math.max(2, 8 * p.k); c.strokeRect(p.x - w / 2, p.y - h, w, h);
          c.fillStyle = 'rgba(2,6,23,.85)'; c.fillRect(p.x - w / 2, p.y - h - h * 0.45, w, h * 0.4);
          c.fillStyle = '#fff'; c.font = `900 ${Math.max(10, h * 0.26)}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText(label, p.x, p.y - h - h * 0.25, w * 0.95);
        });
      } });
    }
    things.sort((x, y) => y.z - x.z).forEach((t) => t.draw());
    // The runner.
    const p = this.project(s.x, 0);
    const r = (W / 8.5) * 0.45;
    const lift = s.y * (W / 8.5);
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(p.x, p.y, r, r * 0.3, 0, 0, 7); c.fill();
    const blink = s.invuln > 0 && !this.reduced && Math.floor(performance.now() / 100) % 2 === 0;
    if (!blink) {
      c.fillStyle = s.boost > 0 ? '#f59e0b' : s.shield ? '#38bdf8' : '#f97316';
      const tall = s.sliding && s.grounded ? r * 1.1 : r * 2.6;
      c.beginPath(); c.roundRect(p.x - r * 0.6, p.y - lift - tall, r * 1.2, tall, r * 0.5); c.fill();
      c.fillStyle = '#e2e8f0'; c.beginPath(); c.arc(p.x, p.y - lift - tall - r * 0.35, r * 0.45, 0, 7); c.fill();
    }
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

  dispose() { cancelAnimationFrame(this.raf); this.ro.disconnect(); this.canvas.remove(); }
}
