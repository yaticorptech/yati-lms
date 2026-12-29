/**
 * Which voice engine reads a clip (2026-12-22): the language's engines in order (engines.js), the next tried when
 * one fails. The clips themselves are made and kept by store.js, each engine's under a key of its own, so a clip
 * one engine made is never taken for another's.
 *
 * Before its engine, a clip's text goes through the pronunciation stages (2026-12-23): the dictionary's words written
 * as that engine is to say them (pronunciation.js), then numbers, money and dates written out in the clip's language
 * (textProcess.js, Uccharan). What comes out is the clip's `spoken` text — the engine's input and part of the clip's
 * key — and only there when it differs from the text as written. `ready()` must have been awaited first.
 *
 * A clip already made — by any of the language's engines, the first in order first — is served before anything is
 * generated. When every engine fails or none is set up, the error goes back to the app, which then reads the text
 * in the device's own voice.
 */
const store = require('./store');
const engines = require('./engines');
const textProcess = require('./textProcess');
const dictionary = require('./pronunciation');

/** The pronunciation stages loaded: Uccharan's tables and the dictionary's entries. Awaited once before any clip. */
const ready = () => Promise.all([textProcess.ready(), dictionary.ready()]);
/** What `engine` is given to say for this clip: { spoken, type, words } — `words` the dictionary entries used. */
const prepare = (clip, engine) => {
    const d = dictionary.apply(clip.text, clip.lang, engine);
    const p = textProcess.process(d.text, clip.lang);
    return { spoken: p.spoken, type: textProcess.typeOf(clip.text), words: d.hits, normalized: p.changed };
};

/** The clip asked for, cleaned (store.clean), for any language some engine reads. */
const clean = (text, lang, spec) => store.clean(text, lang, spec, { languages: engines.languages() });
/** The clip as each of its language's engines would make it, in order. Parler's keeps the key it always had. */
const variants = (clip) => engines.orderFor(clip.lang).map((engine) => {
    const { spoken } = prepare(clip, engine);
    return { ...clip, engine, ...(spoken !== clip.text ? { spoken } : {}) };
});

const has = (clip) => variants(clip).some((v) => store.has(v));
/** The clip if some engine has made it already: { file, engine }, else null. Never generates. */
const find = async (clip) => {
    for (const v of variants(clip)) {
        const file = await store.find(v);
        if (file) return { file, engine: v.engine };
    }
    return null;
};
/** Whether any engine that reads this language is set up here. */
const on = (lang) => (lang ? engines.orderFor(lang) : Object.keys(engines.ENGINES)).some((e) => engines.on(e));

/**
 * The clip, made by the first of its engines that can: { file, engine }. An engine that is not set up is passed
 * over; one that fails is logged and the next tried. Throws the last failure (code TTS_OFF when none is set up).
 */
const make = async (clip, opts) => {
    let last = null;
    for (const v of variants(clip)) {
        try {
            // Made already by this engine (here or in R2), though the engine itself may be off now.
            const ready = await store.find(v);
            if (ready) return { file: ready, engine: v.engine };
            if (!engines.on(v.engine)) continue;
            // Not offered by the engine's running service (a package missing there, switched off): never sent to it.
            if (!(await engines.serves(v.engine, v.lang))) continue;
            return { file: await speak(v, opts), engine: v.engine };
        } catch (e) {
            last = e;
            console.error(`[tts] ${v.engine} failed for '${v.lang}', trying the next voice:`, e.code || e.response?.status || '', e.message);
        }
    }
    throw last || Object.assign(new Error('No voice engine is set up for this language.'), { code: 'TTS_OFF' });
};

/*
 * Parler reads at most half a minute at a time (its service cuts a clip there, about 240 characters): a longer text
 * — a story's paragraph — is read sentence by sentence, in the same voice and style, and the sentences put together
 * with a breath between. Each sentence is a clip of its own, kept like any other, so a sentence met again is not
 * made twice. Never word by word: a sentence is always read whole. Kokoro and Piper cut long texts themselves.
 */
const PARLER_LIMIT = 220;
const speak = async (v, opts) => {
    const said = v.spoken || v.text;
    if (v.engine !== 'parler' || [...said].length <= PARLER_LIMIT) return store.make(v, opts);
    const pieces = textProcess.chunks(said, PARLER_LIMIT);
    if (pieces.length < 2) return store.make(v, opts);
    const files = [];
    // One after another: the same voice, and the service is not asked for a whole story at once.
    for (const piece of pieces) files.push(await store.make({ text: piece, lang: v.lang, voice: v.voice, ...(v.style ? { style: v.style } : {}), engine: v.engine }, opts));
    return store.join(v, files);
};

/** For /status: each language's engines that are set up, in order. */
const table = () => Object.fromEntries(engines.languages().map((l) => [l, engines.orderFor(l).filter((e) => engines.on(e))]).filter(([, list]) => list.length));

module.exports = { ready, prepare, clean, variants, has, find, make, on, table, PARLER_LIMIT };
