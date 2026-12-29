/**
 * Is this a clip worth keeping? (2026-12-23) — checked on everything a voice engine sends back, before it is kept on
 * disk, put in R2 or played to anyone (store.js). A clip that fails is thrown away and the language's next engine is
 * tried (router.js); nothing bad is ever cached.
 *
 * What is checked: that it is a WAV the app can play (16-bit PCM), that it has sound in it, and that it is neither
 * too short to be speech nor far longer than its text could take.
 *
 * What is NOT checked, and cannot be by a program: whether the words are pronounced correctly. That is a person's
 * to judge — a native speaker's review of each language (docs/pronunciation.md).
 */
const { readWav } = require('./tidy');

const lettersOf = (text) => [...String(text || '')].filter((c) => /[\p{L}\p{M}\p{N}]/u.test(c)).length;

/** { ok, seconds, reason? } for the audio an engine made of `text`. */
const check = (buf, text = '') => {
    if (!Buffer.isBuffer(buf) || buf.length < 44) return { ok: false, reason: 'empty' };
    const wav = readWav(buf);
    if (!wav) return { ok: false, reason: 'not a 16-bit PCM WAV' };
    if (!wav.rate || wav.rate < 8000 || wav.rate > 96000) return { ok: false, reason: `sample rate ${wav.rate}` };
    const samples = wav.data.length / wav.channels;
    const seconds = samples / wav.rate;
    if (seconds < 0.1) return { ok: false, seconds, reason: 'too short to be speech' };
    // Generous: a slow voice takes about a third of a second a letter. Past this the engine has run on.
    const most = 20 + 0.6 * lettersOf(text);
    if (seconds > most) return { ok: false, seconds, reason: `${seconds.toFixed(1)} s for ${lettersOf(text)} letters` };
    // Sound, not silence: the loudest 20 ms of it.
    const hop = Math.max(1, Math.floor(wav.rate * 0.02)) * wav.channels;
    let top = 0;
    for (let at = 0; at + hop <= wav.data.length; at += hop) {
        let sum = 0;
        for (let i = at; i < at + hop; i += 1) sum += wav.data[i] * wav.data[i];
        const rms = Math.sqrt(sum / hop);
        if (rms > top) top = rms;
    }
    if (top < 150) return { ok: false, seconds, reason: 'silent' };
    return { ok: true, seconds };
};

module.exports = { check };
