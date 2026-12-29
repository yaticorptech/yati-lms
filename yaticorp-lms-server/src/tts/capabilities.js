/**
 * What each language's audio is made with (2026-12-23) — one row a language, for administrators
 * (GET /api/tts/admin/capabilities) and for anyone deciding whether a language is ready:
 *
 *   code, name          the language
 *   engines             its voice engines in order, each with: set up here?, offered by the running service (asked
 *                       of its /health, not assumed), its voices, the input it takes, its phonemiser
 *   textProcessing      whether numbers, money and dates are written out for it (Uccharan)
 *   ipaReference        whether an IPA reference can be shown for it
 *   dictionaryEntries   its approved pronunciation corrections
 *   generation          'ready' (an engine is set up and offers it), 'engine not running', 'engine does not offer it',
 *                       or 'device voice' (no engine reads it)
 *   review              a native speaker's verdict on how it sounds: 'pending' until someone has listened
 *                       (docs/pronunciation.md) — the one thing here no program can decide
 */
const mongoose = require('mongoose');
const engines = require('./engines');
const textProcess = require('./textProcess');
const dictionary = require('./pronunciation');

const reviewSchema = new mongoose.Schema({
    lang: { type: String, required: true, unique: true, lowercase: true, trim: true },
    status: { type: String, enum: ['pending', 'approved', 'issues'], default: 'pending' },
    note: { type: String, default: '', trim: true },
    by: { type: String, default: '' }
}, { timestamps: true });
const Review = mongoose.models.TtsLanguageReview || mongoose.model('TtsLanguageReview', reviewSchema, 'tts_language_reviews');

/** Every language Multilingo teaches or explains in, then any other an engine reads. */
const allLanguages = () => {
    const { languages } = require('../linguistic/languages');
    const known = [{ code: 'en', name: 'English' }, ...languages().map((l) => ({ code: l.code, name: l.name }))];
    const codes = new Set(known.map((l) => l.code));
    for (const c of engines.languages()) if (!codes.has(c)) { codes.add(c); known.push({ code: c, name: c }); }
    return known.filter((l, i) => known.findIndex((x) => x.code === l.code) === i);
};

const build = async () => {
    await Promise.all([textProcess.ready(), dictionary.ready()]);
    const liveOf = {};
    await Promise.all(Object.keys(engines.ENGINES).map(async (e) => { liveOf[e] = engines.on(e) ? await engines.live(e) : undefined; }));
    let reviews = [];
    if (mongoose.connection.readyState === 1) { try { reviews = await Review.find().lean(); } catch { /* shown as pending */ } }
    const counts = dictionary.counts();
    const rows = allLanguages().map(({ code, name }) => {
        const order = engines.orderFor(code).map((e) => {
            const list = liveOf[e];
            const [f, m] = engines.voicesOf(e, code) || [null, null];
            return {
                engine: e,
                setUp: engines.on(e),
                // true / false as the running service says; null when it is not set up or did not answer.
                offered: list === undefined || list === null ? null : list.includes(code),
                voices: { female: f, male: m },
                input: engines.ENGINES[e].input,
                phonemizer: engines.ENGINES[e].phonemizer
            };
        });
        const usable = order.filter((e) => e.setUp && e.offered !== false);
        const generation = !order.length ? 'device voice'
            : usable.some((e) => e.offered) ? 'ready'
                : usable.length ? 'engine not answering' : order.some((e) => e.setUp) ? 'engine does not offer it' : 'engine not set up';
        const r = reviews.find((x) => x.lang === code);
        return {
            code, name, engines: order, generation,
            textProcessing: textProcess.supports(code),
            ipaReference: !!textProcess.ipa('a', code) || textProcess.supports(code),
            dictionaryEntries: counts[code] || 0,
            review: r ? { status: r.status, note: r.note, by: r.by, at: r.updatedAt } : { status: 'pending' }
        };
    });
    return { textProcessing: textProcess.status(), r2: require('./r2').on(), languages: rows };
};

module.exports = { build, Review };
