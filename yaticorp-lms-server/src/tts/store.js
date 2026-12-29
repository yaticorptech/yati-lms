/**
 * The Indic Parler-TTS clips on disk: one WAV per (language, voice, text),
 * named by a hash of them. Used by the /api/tts route (index.js) and by
 * scripts/makeIndicAudio.js, which makes every lesson's clips in advance, so
 * both find and keep them in the same place.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const os = require('os');
const axios = require('axios');
const r2 = require('./r2');

const URL_BASE = () => (process.env.INDIC_TTS_URL || '').replace(/\/+$/, '');
const TOKEN = () => process.env.INDIC_TTS_TOKEN || '';
// On Vercel the project folder cannot be written to: there the clips pass through the temporary folder, and R2 keeps them.
let CACHE = process.env.INDIC_TTS_CACHE || path.join(__dirname, '..', '..', 'cache', 'tts');
const MAX_CHARS = 600;
const LANGUAGES = ['as', 'bn', 'brx', 'doi', 'en', 'gu', 'hi', 'kn', 'kok', 'mai', 'ml', 'mni', 'mr', 'ne', 'or', 'pa', 'sa', 'sat', 'sd', 'ta', 'te', 'ur'];

try { fs.mkdirSync(CACHE, { recursive: true }); fs.accessSync(CACHE, fs.constants.W_OK); } catch {
    CACHE = path.join(os.tmpdir(), 'yati-tts');
    fs.mkdirSync(CACHE, { recursive: true });
}

/**
 * How it is said (2026-11-12): `voice` is 'f', 'm', or either with a style after a colon — 'm:mood-sad,pitch-low'.
 * Only known parts are kept, in one order, so the same style is always the same clip.
 */
const STYLE = { mood: ['story', 'happy', 'excited', 'sad', 'angry', 'fear', 'surprise', 'question', 'calm', 'kind'], pitch: ['low', 'high'], pace: ['slow', 'fast'] };
const styleOf = (s) => Object.keys(STYLE).map((k) => {
    const v = String(s || '').split(',').map((t) => t.trim().split('-')).find(([a]) => a === k)?.[1];
    return STYLE[k].includes(v) ? `${k}-${v}` : null;
}).filter(Boolean).join(',');
/** The clip asked for, cleaned as the route cleans it: { text, lang, voice, style? }, or { error }. */
const clean = (text, lang, spec, { languages = LANGUAGES } = {}) => {
    const [voice, st] = String(spec || '').split(':');
    const style = styleOf(st);
    const t = String(text || '').normalize('NFC').trim();
    const l = String(lang || '').toLowerCase().replace('_', '-').split('-')[0];
    if (!t) return { error: 'Nothing to read.', status: 400 };
    if ([...t].length > MAX_CHARS) return { error: `Up to ${MAX_CHARS} characters at a time.`, status: 413 };
    if (!languages.includes(l)) return { error: `No voice for '${l}'.`, status: 422, code: 'TTS_LANG' };
    return { text: t, lang: l, voice: voice === 'm' ? 'm' : 'f', ...(style ? { style } : {}) };
};
/*
 * Clips are kept tidied (2026-11-19, tidy.js — the owner: "after a word it feels odd, like 'aah'"): each ends where
 * its text ends, with whatever the voice model added after it cut off. A tidied clip has a key of its own (v2); the
 * clips made before (v1) stay on disk untouched and are never served as they are — the first time one is asked for,
 * its tidied copy is made from it, in a few milliseconds and without the voice service. So nothing already recorded
 * is ever generated again, and a lesson's audio comes straight down from here.
 */
const { tidy, readWav, writeWav } = require('./tidy');
const { check } = require('./validate');
// `engine` (2026-12-22, router.js): a clip made by another engine than Parler (Kokoro) has a key of its own; Parler's
// keeps the key it always had, so nothing already recorded is made again.
const other = (clip) => (clip.engine && clip.engine !== 'parler' ? clip.engine : '');
// `spoken` (2026-12-23, router.js): what the engine is given when that is not the text as written — a number written
// out (textProcess.js), a word from the pronunciation dictionary (pronunciation.js). Part of the key, so a clip is made
// again exactly when what is said changes; a clip said as written keeps the key it always had.
const said = (clip) => clip.spoken || clip.text;
const hashOf = (gen, { text, lang, voice, style, engine, spoken }) => crypto.createHash('sha256').update(`${gen}|${other({ engine }) ? `${other({ engine })}|` : ''}${lang}|${voice}|${style ? `${style}|` : ''}${text}${spoken && spoken !== text ? `|say:${spoken}` : ''}`).digest('hex');
// A clip with no style keeps the key it always had.
const keyOf = (clip) => hashOf('v2', clip);
const fileOf = (clip) => path.join(CACHE, `${keyOf(clip)}.wav`);
/** The clip as it was first made (before clips were tidied), if it is still on disk. */
const legacyOf = (clip) => path.join(CACHE, `${hashOf('v1', clip)}.wav`);
const has = (clip) => fs.existsSync(fileOf(clip)) || fs.existsSync(legacyOf(clip));
/** Keep `audio` as this clip's file, tidied. Written whole, then moved into place. */
const keep = async (clip, audio) => {
    const file = fileOf(clip);
    let out = audio;
    // Tidying is for what Parler adds after the words; another engine's clip is kept as it was made.
    try { if (!other(clip)) out = tidy(audio, said(clip)); } catch (e) { console.error('[tts] tidy failed, kept as made:', e.message); }
    const tmp = `${file}.${process.pid}.tmp`;
    await fs.promises.writeFile(tmp, out);
    await fs.promises.rename(tmp, file);
    return file;
};

/*
 * The letters recorded with care (scripts/recordLetters.js, 2026-11-19): what was recorded is listed in a file beside
 * the clips, and when it last changed is the letters' revision. The app is told it (linguistic/routes.js) and asks
 * for the letters afresh when it changes, so a letter recorded again reaches every device by itself.
 */
const lettersManifest = (lang) => path.join(CACHE, `letters.${String(lang || '').toLowerCase().split('-')[0]}.json`);
const letterRev = (lang) => { try { return Math.floor(fs.statSync(lettersManifest(lang)).mtimeMs / 1000); } catch { return 0; } };

/*
 * R2 (2026-12-16, r2.js): the clips kept for good, since the server's own disk does not last on Vercel. Every clip
 * made is put there; a clip not on this machine is looked for there before the voice service is asked.
 */
const r2Key = (clip) => `tts/${keyOf(clip)}.wav`;
const missed = new Map(); // a clip just looked for in R2 and not there: not asked again for a few seconds
const MISS_MS = 5000;
/** Writes `audio` (already tidied) as this clip's file. */
const store = async (clip, audio) => {
    const file = fileOf(clip);
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    await fs.promises.writeFile(tmp, audio);
    await fs.promises.rename(tmp, file);
    return file;
};
/** Puts this clip's file into R2 (a failure is logged; the clip is still served). */
const toR2 = async (clip, file) => {
    if (!r2.on()) return;
    try { await r2.put(r2Key(clip), await fs.promises.readFile(file), 'audio/wav'); missed.delete(keyOf(clip)); } catch (e) { console.error('[tts] R2 put failed:', e.message); }
};
/**
 * The clip's file if it is made already — on this machine, or in R2 (brought here first) — else null. Never asks the
 * voice service.
 */
const find = async (clip) => {
    const file = fileOf(clip);
    if (fs.existsSync(file)) return file;
    if (fs.existsSync(legacyOf(clip))) return make(clip); // its tidied copy, made here in milliseconds
    if (!r2.on()) return null;
    const k = keyOf(clip);
    if (Date.now() - (missed.get(k) || 0) < MISS_MS) return null;
    try {
        const audio = await r2.get(r2Key(clip));
        if (!audio) { missed.set(k, Date.now()); return null; }
        return store(clip, audio);
    } catch (e) { console.error('[tts] R2 get failed:', e.message); return null; }
};

const pending = new Map(); // the same clip asked twice at once is made once
/**
 * The clip's file, made by the voice service first when it is not on disk yet. `background` (2026-11-14): made ahead
 * by a script, so it waits behind any clip a student is waiting for.
 */
const make = async (clip, { background = false } = {}) => {
    const file = fileOf(clip);
    if (fs.existsSync(file)) return file;
    if (pending.has(file)) return pending.get(file);
    const job = (async () => {
        // Recorded before clips were tidied: its tidied copy, made from it now. No voice service, no wait.
        const legacy = legacyOf(clip);
        if (fs.existsSync(legacy)) { const made = await keep(clip, await fs.promises.readFile(legacy)); await toR2(clip, made); return made; }
        // Made already, kept in R2 (on another server, or before this one started): brought here, not made again.
        if (r2.on()) {
            try { const audio = await r2.get(r2Key(clip)); if (audio) return store(clip, audio); } catch (e) { console.error('[tts] R2 get failed:', e.message); }
        }
        // Where this clip's engine is asked (engines.js): Parler at /tts as always, Kokoro at /kokoro, Piper at /piper.
        const at = require('./engines').endpointOf(clip.engine);
        // The engine is given what is to be said (the text, or its spoken form), in the input it takes: plain text.
        const { spoken, ...asked } = clip;
        const body = { ...asked, text: said(clip) };
        // ElevenLabs is an outside API with a request of its own (elevenlabs.js); every other engine is a service of ours.
        const r = clip.engine === 'elevenlabs' ? { data: await require('./elevenlabs').speak(body) } : await axios.post(at.url, background ? { ...body, priority: 1 } : body, {
            responseType: 'arraybuffer',
            // 30 min (2026-11-12): a batch with a long story sentence can take over 10 on a CPU. The batch script
            // waits as long as it takes (TTS_TIMEOUT_MS=0), so a clip the service made is never thrown away.
            timeout: at.timeout,
            headers: at.token ? { Authorization: `Bearer ${at.token}` } : {}
        });
        // Checked before it is kept (validate.js): a clip that is not playable speech is never stored or served.
        const audio = Buffer.from(r.data);
        const ok = check(audio, said(clip));
        if (!ok.ok) throw Object.assign(new Error(`The ${clip.engine || 'parler'} voice sent a clip that cannot be used (${ok.reason}).`), { code: 'TTS_BAD_AUDIO' });
        const made = await keep(clip, audio);
        await toR2(clip, made);
        return made;
    })().finally(() => pending.delete(file));
    pending.set(file, job);
    return job;
};

/**
 * A long text's clip, put together from its sentences' clips (router.js: Parler reads at most half a minute at a
 * time): `files` one after another with a breath between, kept as this clip's file and in R2 like any other.
 */
const join = async (clip, files, pause = 0.3) => {
    const wavs = [];
    for (const f of files) { const w = readWav(await fs.promises.readFile(f)); if (!w) throw Object.assign(new Error('A piece of the clip could not be read.'), { code: 'TTS_BAD_AUDIO' }); wavs.push(w); }
    const { rate, channels } = wavs[0];
    if (wavs.some((w) => w.rate !== rate || w.channels !== channels)) throw Object.assign(new Error('The pieces of the clip are not alike.'), { code: 'TTS_BAD_AUDIO' });
    const gap = Math.round(pause * rate) * channels;
    const data = new Int16Array(wavs.reduce((n, w) => n + w.data.length, 0) + gap * (wavs.length - 1));
    let at = 0;
    wavs.forEach((w, i) => { data.set(w.data, at); at += w.data.length + (i < wavs.length - 1 ? gap : 0); });
    const file = await store(clip, writeWav({ rate, channels, data }));
    await toR2(clip, file);
    return file;
};

module.exports = { join, URL_BASE, get CACHE() { return CACHE; }, LANGUAGES, clean, keyOf, fileOf, legacyOf, has, find, make, r2Key, lettersManifest, letterRev };
