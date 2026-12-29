/**
 * Text processing, before a clip is made (2026-12-23) — the first stage of the pronunciation pipeline:
 *
 *   text → pronunciation dictionary (pronunciation.js) → THIS → the language's engine (router.js) → validation
 *
 * What it does, with Uccharan (https://github.com/cB-Sigma/uccharan, Apache-2.0, the `uccharan` npm package — its
 * "normalise-only mode", made for voices that read text):
 *   - numbers, money, dates, times and percentages are written out as they are said, in the clip's own language
 *     ("3 बिल्लियाँ" → "तीन बिल्लियाँ", "Rs. 250" → "two hundred fifty rupees"), so no engine is left to guess;
 *   - English titles ("Dr. Rao" → "Doctor Rao");
 *   - the IPA of a text, as a reference for people (an administrator checking a word) — never sent to an engine:
 *     Kokoro and Piper make their own phonemes from text, Indic Parler-TTS reads the script itself.
 *
 * The language is the one the clip was asked in (the lesson's), never guessed word by word. A text with nothing to
 * write out is passed through untouched, letter for letter — so every clip made before this stage keeps its key
 * (store.js) and nothing is recorded again. What the student sees is never changed: only what the engine is given.
 */
// Uccharan's own names for the languages it calls something else.
const NAMES = { en: 'en-us', pt: 'pt-br', zh: 'cmn' };
const base = (lang) => String(lang || '').toLowerCase().replace('_', '-').split('-')[0];
const nameOf = (lang) => NAMES[base(lang)] || base(lang);

let lib = null;         // the package, once loaded
let loading = null;
let failed = '';        // why it could not be loaded: then text goes to the engines as it was written
const loaded = new Set();

/** Loads Uccharan and each language's word tables, once. Never rejects: on failure this stage is simply off. */
const ready = () => {
    if (!loading) {
        loading = (async () => {
            try {
                // An ES module: brought in this way from CommonJS.
                const m = await import('uccharan');
                if (m.init) await m.init();
                for (const l of m.LANGUAGES || []) {
                    try { await m.loadLanguage(l); loaded.add(l); } catch { /* no word table for it in the package: its rules alone are used */ }
                }
                lib = m;
            } catch (e) {
                failed = e.message;
                console.error('[tts] Uccharan could not be loaded; text goes to the voices as written:', e.message);
            }
        })();
    }
    return loading;
};

/*
 * What there is to write out. Only a text with one of these is touched, so plain words and sentences reach the
 * engine exactly as before: a digit in any script, a money or percent sign, or (English) a title with its full stop.
 */
const HAS_FIGURES = /[\p{Nd}₹$€£¥%]/u;
const HAS_TITLE = /\b(?:Dr|Mr|Mrs|Ms|Prof|St|Rs|No|vs|etc|Jr|Sr)\./;
const needs = (text, lang) => HAS_FIGURES.test(text) || (base(lang) === 'en' && HAS_TITLE.test(text));

// A sentence's end in the scripts read here; Chinese and Japanese have no space after theirs.
const ENDS = /(?<=[.!?।॥۔؟\n])\s+|(?<=[。！？])\s*/u;
const lettersOf = (text) => [...String(text)].filter((c) => /[\p{L}\p{M}\p{N}]/u.test(c)).length;
/**
 * What kind of thing is read, which decides how it is treated:
 *   letter     one letter (up to three characters): said alone, once
 *   word       one word
 *   sentence   several words, one sentence — read in one go, so its rhythm is the engine's own
 *   paragraph  several sentences (a story's paragraph, a reading passage): read whole, cut only between sentences
 */
const typeOf = (text) => {
    const t = String(text || '').trim();
    if (lettersOf(t) <= 3 && !/\s/.test(t)) return 'letter';
    if (!/\s/.test(t)) return 'word';
    return t.split(ENDS).filter((s) => s.trim()).length > 1 ? 'paragraph' : 'sentence';
};

/** `text` as it is to be said in `lang`: { spoken, type, changed }. The same text back when there is nothing to do. */
const process = (text, lang) => {
    const t = String(text || '');
    const type = typeOf(t);
    if (!lib || !needs(t, lang)) return { spoken: t, type, changed: false };
    try {
        const spoken = String(lib.normalizeSync(t, { lang: nameOf(lang) }).text || '').trim();
        return spoken && spoken !== t ? { spoken, type, changed: true } : { spoken: t, type, changed: false };
    } catch { return { spoken: t, type, changed: false }; }
};

/** The IPA of `text` in `lang`, for a person to read — or null where Uccharan has none. Not an engine's input. */
const ipa = (text, lang) => {
    if (!lib) return null;
    try { return String(lib.phonemizeSync(String(text || ''), { lang: nameOf(lang) }) || '').trim() || null; } catch { return null; }
};

/**
 * A long text as pieces of whole sentences, each at most `limit` characters where its sentences allow — never cut
 * inside a sentence, never word by word. A sentence longer than the limit is a piece by itself.
 */
const chunks = (text, limit = 220) => {
    const out = []; let cur = '';
    for (const s of String(text || '').split(ENDS).map((p) => p.trim()).filter(Boolean)) {
        if (cur && [...cur].length + [...s].length + 1 > limit) { out.push(cur); cur = s; } else cur = cur ? `${cur} ${s}` : s;
    }
    if (cur) out.push(cur);
    return out.length ? out : [String(text || '')];
};

/** For the capability report: whether this stage is on, and for which languages. */
const status = () => ({ on: !!lib, ...(failed ? { error: failed } : {}), version: lib ? '1.2.2' : null, languages: lib ? [...(lib.LANGUAGES || [])] : [] });
const supports = (lang) => !!lib && (lib.LANGUAGES || []).includes(nameOf(lang));

module.exports = { ready, process, ipa, chunks, typeOf, needs, status, supports, nameOf };
