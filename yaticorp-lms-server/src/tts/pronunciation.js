/**
 * The pronunciation dictionary (2026-12-23): words an engine says wrongly, each with how it is to be said — written
 * by an administrator (adminRoutes.js), kept in the database, applied to a clip's text before it goes to its engine.
 *
 *   word      the word as it is written in the lessons ("Bengaluru", "ಜ್ಞಾನ", "Dr.")
 *   lang      the language it is a word of (the clip's language)
 *   say       how to write it so the voice says it right — a respelling in the same script ("Ben-ga-loo-roo")
 *   engines   a respelling for one engine alone ({ kokoro, parler, piper }), where one needs its own; else `say`
 *   ipa       the intended pronunciation in IPA: a reference for people, shown beside the entry. Never sent to an
 *             engine — none of the three takes IPA as it is served here.
 *
 * Only the engine's input changes. The lesson's text, what the student reads, is never touched.
 *
 * A clip whose text an entry changes gets a key of its own (store.js: what is said is part of the key), so adding,
 * editing or removing an entry makes exactly the clips with that word again, and no others.
 */
const mongoose = require('mongoose');

const schema = new mongoose.Schema({
    lang: { type: String, required: true, lowercase: true, trim: true },
    word: { type: String, required: true, trim: true },
    say: { type: String, default: '', trim: true },
    engines: { type: new mongoose.Schema({ kokoro: String, parler: String, piper: String }, { _id: false }), default: () => ({}) },
    ipa: { type: String, default: '', trim: true },
    note: { type: String, default: '', trim: true },
    active: { type: Boolean, default: true },
    updatedBy: { type: String, default: '' }
}, { timestamps: true });
schema.index({ lang: 1, word: 1 }, { unique: true });
const Entry = mongoose.models.TtsPronunciation || mongoose.model('TtsPronunciation', schema, 'tts_pronunciations');

const base = (lang) => String(lang || '').toLowerCase().replace('_', '-').split('-')[0];
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// The word alone: not inside a longer word, in any script. A word that ends in a full stop ("Dr.") ends there.
const matcher = (word) => new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${escape(word)}(?![\\p{L}\\p{M}\\p{N}])`, 'giu');

let byLang = new Map();  // lang → [{ word, say, engines, re }], longest word first
let readAt = 0;
let reading = null;
const FRESH_MS = 5 * 60 * 1000;

/*
 * Corrections that come with the code: sounds an engine cannot make from the usual spelling at all, found by trying.
 * An administrator's entry for the same word (in the database) takes its place.
 *   or ଟ — Indic Parler-TTS makes nothing usable of the lone letter (every try, 2026-12-22 and 2026-12-24); written
 *          as the consonant and its vowel apart (ଟ୍ + ଅ, the same sound) it reads it.
 */
const BUILT_IN = [
    { lang: 'or', word: 'ଟ', engines: { parler: 'ଟ୍ଅ' } },
    // Kannada ಋ is said "ru" (2026-12-28, the owner: "correct this letter pronunciation"): ElevenLabs is given it spelt so.
    { lang: 'kn', word: 'ಋ', engines: { elevenlabs: 'ರು' } },
    // Kannada ಢ sounded the same as ಡ (2026-12-29, the owner): spelt ಡ್ + ಹ, ElevenLabs gives it its breath.
    { lang: 'kn', word: 'ಢ', engines: { elevenlabs: 'ಡ್ಹ' } }
];

/** The entries in use, from a list (the database's, or a test's), over the ones that come with the code. */
const setEntries = (list) => {
    const next = new Map();
    const own = new Set((list || []).filter((e) => e.active !== false).map((e) => `${base(e.lang)}|${String(e.word || '').normalize('NFC').trim()}`));
    for (const e of [...BUILT_IN.filter((b) => !own.has(`${b.lang}|${b.word}`)), ...(list || [])]) {
        const word = String(e.word || '').normalize('NFC').trim();
        const lang = base(e.lang);
        if (!word || !lang || e.active === false) continue;
        const engines = Object.fromEntries(Object.entries(e.engines || {}).filter(([, v]) => v && String(v).trim()).map(([k, v]) => [k, String(v).normalize('NFC').trim()]));
        const say = String(e.say || '').normalize('NFC').trim();
        if (!say && !Object.keys(engines).length) continue;
        if (!next.has(lang)) next.set(lang, []);
        next.get(lang).push({ word, say, engines, re: matcher(word) });
    }
    for (const list2 of next.values()) list2.sort((a, b) => b.word.length - a.word.length);
    byLang = next;
    readAt = Date.now();
};

// From the start, before (or without) the database: the corrections that come with the code.
setEntries([]);
readAt = 0;

/** Reads the entries from the database. With no connection the entries already here stay in use. */
const load = async () => {
    if (mongoose.connection.readyState !== 1) return false;
    try { setEntries(await Entry.find({ active: true }).lean()); return true; } catch (e) { console.error('[tts] pronunciation dictionary not read:', e.message); return false; }
};
/** Read once before the first clip (waiting at most 3 s for the database), then again every few minutes. */
const ready = () => {
    if (!reading) reading = Promise.race([load(), new Promise((r) => setTimeout(r, 3000))]).catch(() => false);
    return reading;
};
const refresh = () => { if (Date.now() - readAt > FRESH_MS) { readAt = Date.now(); load(); } };

/**
 * `text` with each dictionary word written as `engine` is to say it: { text, hits } — `hits` the words changed.
 * The same text back when no entry applies.
 */
const apply = (text, lang, engine) => {
    refresh();
    const list = byLang.get(base(lang));
    let out = String(text || '');
    const hits = [];
    if (!list) return { text: out, hits };
    for (const e of list) {
        const as = e.engines[engine] || e.say;
        if (!as) continue;
        e.re.lastIndex = 0;
        if (!e.re.test(out)) continue;
        e.re.lastIndex = 0;
        out = out.replace(e.re, as);
        hits.push(e.word);
    }
    return { text: out, hits };
};

/** How many entries each language has (the capability report). */
const counts = () => Object.fromEntries([...byLang].map(([l, list]) => [l, list.length]));

module.exports = { Entry, ready, load, apply, setEntries, counts };
