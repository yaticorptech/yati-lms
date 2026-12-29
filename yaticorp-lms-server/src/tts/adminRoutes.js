/**
 * Speech — administrators' routes, /api/tts/admin, for any platform admin (protectAdmin), 2026-12-23.
 *
 *   GET    /capabilities                 each language: its engines, voices, input, review (capabilities.js)
 *   PUT    /reviews/:lang                { status: 'pending' | 'approved' | 'issues', note } a native speaker's verdict
 *
 *   GET    /pronunciations?lang&q        the pronunciation dictionary (pronunciation.js)
 *   POST   /pronunciations               { lang, word, say, engines?, ipa?, note? } a new correction
 *   PUT    /pronunciations/:id           edit one
 *   DELETE /pronunciations/:id           remove one
 *   POST   /pronunciations/preview       { text, lang } → what each engine would be given, and the IPA reference
 *
 * A correction changes only what the voice is given; the lesson's text stays as written. Its clips are made again
 * by themselves the next time they are asked for (what is said is part of a clip's key).
 */
const express = require('express');
const mongoose = require('mongoose');
const { protectAdmin } = require('../middleware/authMiddleware');
const voices = require('./router');
const engines = require('./engines');
const textProcess = require('./textProcess');
const dictionary = require('./pronunciation');
const capabilities = require('./capabilities');

const router = express.Router();
router.use(protectAdmin);

const base = (lang) => String(lang || '').toLowerCase().replace('_', '-').split('-')[0];
const who = (req) => String(req.admin?.email || req.admin?.name || req.admin?._id || '');
const noDb = (res) => res.status(503).json({ message: 'The database is not reachable just now. Try again in a moment.' });
const ENGINE_NAMES = Object.keys(engines.ENGINES);

/** A correction as sent, cleaned: { lang, word, say, engines, ipa, note, active } or { error }. */
const cleanEntry = (body) => {
    const lang = base(body?.lang);
    const word = String(body?.word || '').normalize('NFC').trim();
    const say = String(body?.say || '').normalize('NFC').trim();
    const per = Object.fromEntries(ENGINE_NAMES.map((e) => [e, String(body?.engines?.[e] || '').normalize('NFC').trim()]).filter(([, v]) => v));
    if (!lang) return { error: 'Choose the language.' };
    if (!word) return { error: 'Write the word.' };
    if ([...word].length > 80) return { error: 'A word or short phrase, up to 80 characters.' };
    if (!say && !Object.keys(per).length) return { error: 'Write how it is to be said.' };
    if ([say, ...Object.values(per)].some((v) => [...v].length > 160)) return { error: 'Up to 160 characters for how it is said.' };
    return { lang, word, say, engines: per, ipa: String(body?.ipa || '').trim().slice(0, 200), note: String(body?.note || '').trim().slice(0, 300), active: body?.active !== false };
};

router.get('/capabilities', async (req, res) => {
    try { res.json(await capabilities.build()); } catch (e) { res.status(500).json({ message: e.message }); }
});

router.put('/reviews/:lang', async (req, res) => {
    if (mongoose.connection.readyState !== 1) return noDb(res);
    const lang = base(req.params.lang);
    const status = String(req.body?.status || '');
    if (!['pending', 'approved', 'issues'].includes(status)) return res.status(400).json({ message: "The status is 'pending', 'approved' or 'issues'." });
    const doc = await capabilities.Review.findOneAndUpdate({ lang }, { lang, status, note: String(req.body?.note || '').trim().slice(0, 500), by: who(req) }, { upsert: true, new: true, setDefaultsOnInsert: true });
    res.json({ lang: doc.lang, status: doc.status, note: doc.note, by: doc.by, at: doc.updatedAt });
});

router.get('/pronunciations', async (req, res) => {
    if (mongoose.connection.readyState !== 1) return noDb(res);
    const find = {};
    if (req.query.lang) find.lang = base(req.query.lang);
    if (req.query.q) find.word = new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const list = await dictionary.Entry.find(find).sort({ lang: 1, word: 1 }).limit(1000).lean();
    res.json({ entries: list });
});

router.post('/pronunciations/preview', async (req, res) => {
    await voices.ready();
    const clip = voices.clean(req.body?.text, req.body?.lang, 'f');
    if (clip.error) return res.status(clip.status).json({ message: clip.error });
    const order = engines.orderFor(clip.lang);
    res.json({
        text: clip.text, lang: clip.lang, type: textProcess.typeOf(clip.text),
        // The intended sounds, for a person to read. Not what any engine is sent.
        ipa: textProcess.ipa(clip.text, clip.lang),
        engines: order.map((engine) => { const p = voices.prepare(clip, engine); return { engine, given: p.spoken, changed: p.spoken !== clip.text, dictionaryWords: p.words }; })
    });
});

router.post('/pronunciations', async (req, res) => {
    if (mongoose.connection.readyState !== 1) return noDb(res);
    const entry = cleanEntry(req.body);
    if (entry.error) return res.status(400).json({ message: entry.error });
    try {
        const doc = await dictionary.Entry.create({ ...entry, updatedBy: who(req) });
        await dictionary.load();
        res.status(201).json(doc);
    } catch (e) {
        if (e.code === 11000) return res.status(409).json({ message: 'That word already has a correction in this language. Edit it instead.' });
        res.status(500).json({ message: e.message });
    }
});

router.put('/pronunciations/:id', async (req, res) => {
    if (mongoose.connection.readyState !== 1) return noDb(res);
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'No such correction.' });
    const entry = cleanEntry(req.body);
    if (entry.error) return res.status(400).json({ message: entry.error });
    try {
        const doc = await dictionary.Entry.findByIdAndUpdate(req.params.id, { ...entry, updatedBy: who(req) }, { new: true });
        if (!doc) return res.status(404).json({ message: 'No such correction.' });
        await dictionary.load();
        res.json(doc);
    } catch (e) {
        if (e.code === 11000) return res.status(409).json({ message: 'That word already has a correction in this language.' });
        res.status(500).json({ message: e.message });
    }
});

router.delete('/pronunciations/:id', async (req, res) => {
    if (mongoose.connection.readyState !== 1) return noDb(res);
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'No such correction.' });
    const doc = await dictionary.Entry.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ message: 'No such correction.' });
    await dictionary.load();
    res.json({ removed: true });
});

module.exports = router;
