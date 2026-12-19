/**
 * Math Runner 3D's sound (Part 1, 2026-12-18): everything synthesised with WebAudio — no files to load.
 * Effects: click, start, count, go, lane, jump, slide, land, coin, crash, over.
 * Music: a synthwave loop — 'menu' (pad and arpeggio) and 'run' (adds bass, kick and hats).
 * Nothing starts until `unlock()` is called from a tap or key press.
 */
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am F C G
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

export default class RunnerAudio {
  constructor(settings) {
    this.s = { sfx: true, music: true, volume: 0.7, ...settings };
    this.ctx = null;
    this.mood = 'menu';
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = new AC();
    this.ctx = c;
    this.master = c.createGain();
    const comp = c.createDynamicsCompressor();
    this.master.connect(comp); comp.connect(c.destination);
    this.fxBus = c.createGain(); this.fxBus.connect(this.master);
    this.musicBus = c.createGain(); this.musicBus.connect(this.master);
    const len = c.sampleRate;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i += 1) d[i] = Math.random() * 2 - 1;
    this.apply(this.s);
    this.step = 0;
    this.nextAt = c.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 50);
  }

  apply(settings) {
    this.s = { ...this.s, ...settings };
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.s.volume, t, 0.05);
    this.fxBus.gain.setTargetAtTime(this.s.sfx ? 0.9 : 0, t, 0.05);
    this.musicBus.gain.setTargetAtTime(this.s.music ? 0.32 : 0, t, 0.2);
  }

  // No music until the student first starts a run (Part 3): the menu stays quiet before that.
  setMood(mood) { this.mood = mood; if (mood === 'run') this.started = true; }
  suspend(on) { if (!this.ctx) return; (on ? this.ctx.suspend() : this.ctx.resume()).catch(() => {}); } // a resume still waiting when the round closes is not an error

  /* ── music ── */
  schedule() {
    const c = this.ctx;
    if (!c || c.state !== 'running' || !this.started) return;
    const bpm = this.mood === 'run' ? 118 : 92;
    const sixteenth = 60 / bpm / 4;
    while (this.nextAt < c.currentTime + 0.25) {
      const st = this.step;
      const bar = Math.floor(st / 16) % 4;
      const chord = CHORDS[bar];
      const at = this.nextAt;
      if (this.s.music) {
        if (st % 16 === 0) chord.forEach((n) => this.voice(hz(n), at, sixteenth * 16, 'triangle', 0.05, this.musicBus, 1400));
        if (st % 2 === 0) this.voice(hz(chord[(st / 2) % 3] + 12 + (st % 8 === 6 ? 12 : 0)), at, sixteenth * 1.6, 'square', 0.025, this.musicBus, 2600);
        if (this.mood === 'run') {
          if (st % 2 === 0) this.voice(hz(chord[0] - 24), at, sixteenth * 1.8, 'sawtooth', 0.06, this.musicBus, 500);
          if (st % 4 === 0) this.kick(at);
          if (st % 4 === 2) this.hat(at, 0.05);
          if (st % 8 === 4) this.hat(at, 0.09, 1800);
        }
      }
      // Footsteps while running (a sound effect, so the effects switch controls it).
      if (this.mood === 'run' && this.s.sfx && st % 2 === 0) this.hat(at, 0.05, 500, this.fxBus, 0.045);
      this.step = (st + 1) % 64;
      this.nextAt += sixteenth;
    }
  }

  voice(f, at, dur, type, gain, bus, cutoff = 3000, slideTo = null) {
    const c = this.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = cutoff;
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(lp); lp.connect(g); g.connect(bus);
    o.start(at); o.stop(at + dur + 0.05);
  }

  kick(at) {
    const c = this.ctx;
    const o = c.createOscillator(); const g = c.createGain();
    o.frequency.setValueAtTime(140, at); o.frequency.exponentialRampToValueAtTime(42, at + 0.14);
    g.gain.setValueAtTime(0.5, at); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
    o.connect(g); g.connect(this.musicBus); o.start(at); o.stop(at + 0.25);
  }

  hat(at, gain, freq = 7000, bus = this.musicBus, dur = 0.05) {
    const c = this.ctx;
    const n = c.createBufferSource(); n.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    n.connect(f); f.connect(g); g.connect(bus);
    n.start(at, Math.random() * 0.5); n.stop(at + dur + 0.02);
  }

  /* ── effects ── */
  play(name) {
    const c = this.ctx;
    if (!c || !this.s.sfx) return;
    const t = c.currentTime + 0.005;
    const b = this.fxBus;
    switch (name) {
      case 'click': this.voice(880, t, 0.06, 'sine', 0.12, b); break;
      case 'start': [60, 64, 67, 72].forEach((n, i) => this.voice(hz(n + 12), t + i * 0.06, 0.25, 'triangle', 0.14, b)); break;
      case 'count': this.voice(660, t, 0.12, 'square', 0.08, b, 2000); break;
      case 'go': this.voice(990, t, 0.3, 'square', 0.1, b, 3000); this.voice(1320, t + 0.02, 0.3, 'triangle', 0.08, b); break;
      case 'lane': this.hat(t, 0.08, 2500, b, 0.08); break;
      case 'jump': this.voice(300, t, 0.22, 'triangle', 0.16, b, 3000, 760); break;
      case 'slide': this.hat(t, 0.14, 900, b, 0.28); break;
      case 'land': this.voice(120, t, 0.1, 'sine', 0.18, b); break;
      case 'coin': this.voice(1568 + Math.random() * 60, t, 0.08, 'square', 0.06, b, 5000); this.voice(2093, t + 0.05, 0.12, 'square', 0.05, b, 5000); break;
      case 'crash': this.voice(160, t, 0.35, 'sawtooth', 0.22, b, 600, 50); this.hat(t, 0.3, 300, b, 0.3); break;
      case 'correct': [72, 76, 79, 84].forEach((n, i) => this.voice(hz(n), t + i * 0.05, 0.2, 'triangle', 0.14, b, 4000)); break;
      case 'wrong': this.voice(220, t, 0.28, 'sawtooth', 0.16, b, 900, 140); this.voice(207, t + 0.12, 0.3, 'square', 0.08, b, 700, 110); break;
      case 'power': [64, 71, 76, 83].forEach((n, i) => this.voice(hz(n), t + i * 0.04, 0.18, 'sine', 0.13, b)); break;
      case 'shield': this.voice(520, t, 0.25, 'triangle', 0.14, b, 2500, 260); this.hat(t, 0.15, 1800, b, 0.15); break;
      case 'clear': [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => this.voice(hz(n), t + i * 0.08, 0.35, 'triangle', 0.13, b, 3500)); break;
      case 'tick': this.voice(1200, t, 0.04, 'square', 0.05, b, 3000); break;
      case 'over': [67, 63, 60, 55].forEach((n, i) => this.voice(hz(n), t + i * 0.14, 0.35, 'triangle', 0.14, b, 1800)); break;
      default: break;
    }
  }

  dispose() { clearInterval(this.timer); this.ctx?.close().catch(() => {}); this.ctx = null; }
}
