/**
 * Tug of War's sound (2026-12-01, the user: "add background sound"), made with Web Audio — no files. A looping
 * backing beat while the match is on (kick, hat, a bass line and a little tune), and effects: a heave and the crowd's cheer when
 * the rope moves (louder for your team), a tick in a sum's last seconds, a fanfare at the end.
 * Browsers only let sound start after a tap; `start()` is safe to call any time and begins as soon as it may.
 */
let ctx = null;
let master = null;
let timer = null;
let step = 0;
let nextAt = 0;
// Two volumes, each 0…1 and remembered (2026-12-01, the user's brief): the background (music and the crowd) and the effects.
let musicBus = null;
let sfxBus = null;
let crowd = null;
const vol = { music: 0.6, sfx: 0.8 };
try { const saved = JSON.parse(localStorage.getItem('yati:tug-volume') || 'null'); if (saved) { vol.music = Math.min(1, Math.max(0, Number(saved.music) || 0)); vol.sfx = Math.min(1, Math.max(0, Number(saved.sfx) || 0)); } } catch { /* storage off */ }
const keep = () => { try { localStorage.setItem('yati:tug-volume', JSON.stringify(vol)); } catch { /* storage off */ } };

const audio = () => {
    if (typeof window === 'undefined') return null;
    if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { ctx = new AC(); } catch { return null; }
        master = ctx.createGain(); master.gain.value = 1; master.connect(ctx.destination);
        musicBus = ctx.createGain(); musicBus.gain.value = vol.music; musicBus.connect(master);
        sfxBus = ctx.createGain(); sfxBus.gain.value = vol.sfx; sfxBus.connect(master);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
};

const tone = (type, freq, at, dur, level, bus = sfxBus) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    const [from, to] = Array.isArray(freq) ? freq : [freq, freq];
    osc.frequency.setValueAtTime(from, at);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(level, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(g).connect(bus);
    osc.start(at);
    osc.stop(at + dur + 0.03);
};

let noiseBuf = null;
const makeNoise = () => {
    if (!noiseBuf) {
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
};
const noise = (at, dur, level, filter, freq, bus = sfxBus) => {
    makeNoise();
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    const [from, to] = Array.isArray(freq) ? freq : [freq, freq];
    f.frequency.setValueAtTime(from, at);
    if (to !== from) f.frequency.exponentialRampToValueAtTime(to, at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(level, at + Math.min(0.05, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f).connect(g).connect(bus);
    src.start(at);
    src.stop(at + dur + 0.03);
};

/**
 * The crowd cheers (2026-12-21, the user: "sounds like cheering when rope is pulled"): voices that swell and fall
 * away, a few "wooo"s and whistles over them, and clapping. `big` is the louder, longer one for your own team.
 */
const cheer = (at, big) => {
    const len = big ? 2.3 : 1.6;
    const level = big ? 0.3 : 0.17;
    [[450, 900, 1], [1000, 1700, 0.7], [2100, 3200, 0.35]].forEach(([from, to, share]) => {
        const src = ctx.createBufferSource(); src.buffer = makeNoise(); src.loop = true;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9;
        f.frequency.setValueAtTime(from, at);
        f.frequency.linearRampToValueAtTime(to, at + len * 0.4);
        f.frequency.linearRampToValueAtTime((from + to) / 2, at + len);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(level * share, at + 0.28);
        g.gain.linearRampToValueAtTime(level * share * 0.75, at + len * 0.6);
        g.gain.exponentialRampToValueAtTime(0.0001, at + len);
        src.connect(f).connect(g).connect(sfxBus);
        src.start(at); src.stop(at + len + 0.05);
    });
    [[340, 620, 0.05], [420, 760, 0.16], [520, 900, 0.3]].forEach(([from, to, d]) => tone('triangle', [from, to], at + d, 0.55, big ? 0.045 : 0.028));
    [0.2, 0.62, 1.05].slice(0, big ? 3 : 2).forEach((d, i) => tone('sine', [1900 + i * 240, 2900 + i * 180], at + d, 0.3, 0.03));
    for (let n = 0; n < (big ? 11 : 7); n += 1) noise(at + 0.3 + n * 0.15, 0.05, big ? 0.1 : 0.07, 'bandpass', 1400 + (n % 3) * 300);
};

// The backing loop: 16 steps at 112 beats a minute. Bass and tune in A minor (Hz).
const STEP_S = 60 / 112 / 2;
const BASS = [110, 0, 110, 0, 130.81, 0, 110, 0, 98, 0, 98, 0, 146.83, 0, 130.81, 0];
const TUNE = [440, 0, 523.25, 0, 587.33, 523.25, 0, 440, 392, 0, 440, 0, 523.25, 587.33, 659.25, 0];
const schedule = () => {
    if (!ctx || ctx.state !== 'running') return;
    if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;
    while (nextAt < ctx.currentTime + 0.25) {
        const i = step % 16;
        if (i % 4 === 0) tone('sine', [130, 46], nextAt, 0.2, 0.2, musicBus);          // kick
        if (i % 4 === 2) noise(nextAt, 0.09, 0.05, 'highpass', 5000, musicBus);       // snare-ish
        noise(nextAt, 0.03, i % 2 ? 0.012 : 0.022, 'highpass', 8000, musicBus);       // hat
        if (BASS[i]) tone('triangle', BASS[i], nextAt, STEP_S * 1.7, 0.075, musicBus);
        if (TUNE[i]) tone('square', TUNE[i], nextAt, STEP_S * 0.8, 0.014, musicBus);
        step += 1;
        nextAt += STEP_S;
    }
};

/** The crowd: a steady murmur (filtered noise) that swells and falls a little, for as long as the match is on. */
const startCrowd = () => {
    if (crowd || !ctx) return;
    const src = ctx.createBufferSource(); src.buffer = makeNoise(); src.loop = true;
    const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 700; band.Q.value = 0.5;
    const g = ctx.createGain(); g.gain.value = 0.05;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.13;
    const depth = ctx.createGain(); depth.gain.value = 0.02;
    lfo.connect(depth).connect(g.gain);
    src.connect(band).connect(g).connect(musicBus);
    src.start(); lfo.start();
    crowd = { src, lfo };
};
const stopCrowd = () => { if (!crowd) return; try { crowd.src.stop(); crowd.lfo.stop(); } catch { /* already stopped */ } crowd = null; };

export const tugAudio = {
    /** Starts the backing beat and the crowd (again and again is fine). */
    start() {
        if (!audio()) return;
        startCrowd();
        if (!timer) timer = setInterval(schedule, 80);
    },
    stop() {
        if (timer) { clearInterval(timer); timer = null; }
        stopCrowd();
        step = 0;
    },
    get music() { return vol.music; },
    get sfx() { return vol.sfx; },
    /** The background's volume (music and crowd), 0…1. */
    setMusic(v) { vol.music = Math.min(1, Math.max(0, Number(v) || 0)); keep(); if (musicBus) musicBus.gain.setTargetAtTime(vol.music, ctx.currentTime, 0.03); },
    /** The effects' volume, 0…1. */
    setSfx(v) { vol.sfx = Math.min(1, Math.max(0, Number(v) || 0)); keep(); if (sfxBus) sfxBus.gain.setTargetAtTime(vol.sfx, ctx.currentTime, 0.03); },
    /** A wrong answer of your own. */
    wrong() { if (!audio()) return; const t = ctx.currentTime; [0, 0.16].forEach((at) => tone('sawtooth', [200, 110], t + at, 0.15, 0.12)); },
    /** The rope moves: a heave, then a cheer (your team pulled) or a groan (theirs did). */
    pull(mine) {
        if (!audio()) return;
        const t = ctx.currentTime;
        noise(t, 0.4, 0.2, 'bandpass', [300, 1400]);
        // The crowd cheers every pull; the bright notes are for your own team, the low one for the other's.
        cheer(t + 0.05, mine);
        if (mine) [523.25, 659.25, 783.99].forEach((f, i) => tone('triangle', f, t + 0.08 + i * 0.09, 0.2, 0.12));
        else tone('sawtooth', [260, 130], t + 0.06, 0.4, 0.04);
    },
    /** Nobody solved it in time. */
    miss() { if (audio()) tone('sine', [330, 220], ctx.currentTime, 0.3, 0.09); },
    /** One of a sum's last seconds. */
    tick() { if (audio()) tone('square', 1100, ctx.currentTime, 0.05, 0.05); },
    /** A new sum is up. */
    next() { if (audio()) tone('sine', [660, 990], ctx.currentTime, 0.12, 0.07); },
    /** The end: a fanfare for the winners, a soft fall for the others. */
    end(won) {
        if (!audio()) return;
        const t = ctx.currentTime;
        if (won) { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone('triangle', f, t + i * 0.13, 0.35, 0.14)); cheer(t + 0.2, true); }
        else [392, 329.63, 261.63].forEach((f, i) => tone('triangle', f, t + i * 0.18, 0.35, 0.1));
    }
};
