/**
 * The English course in the student's own language, Kannada and Hindi (2026-11-21, the user: "test Kannada, English and
 * Hindi properly"): what a lesson tells the student — its points, notes, intro, the speaking task and its checklist, the
 * explanation after each answer — is in their language, and a lesson names their language, not another: a Hindi speaker's
 * translation lessons were "Kannada → English", and some 300 texts a lesson shows were still English.
 */
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { connect } = require('../helpers');
const svc = require('../../src/linguistic/service');
const { LinguisticLesson } = require('../../src/linguistic/models');

const SCRIPT = { kn: /[ಀ-೿]/g, hi: /[ऀ-ॿ]/g };
const progressOf = (language) => ({ userId: new mongoose.Types.ObjectId(), lessons: [], levelsCompleted: [], certificates: [], language, course: null });
/** English, though it may quote the student's language: its own words (quotes and brackets taken out) mostly English letters. */
const english = (text, code) => {
    const bare = text.replace(/"[^"]*"|“[^”]*”|'[^']*'|\([^)]*\)/g, ' ');
    const latin = (bare.match(/[A-Za-z]/g) || []).length, own = (bare.match(SCRIPT[code]) || []).length;
    return latin > 12 && latin > own * 2;
};

describe('the English course in Kannada and in Hindi', () => {
    before(async () => { await connect(); await require('../../src/linguistic/seed').ensureSeeded(); });
    after(async () => { await mongoose.disconnect().catch(() => {}); });

    test('a Hindi speaker\'s lessons name Hindi, on the path and opened; a Kannada speaker\'s Kannada', async () => {
        for (const [code, name, other] of [['hi', 'Hindi', 'Kannada'], ['kn', 'Kannada', 'Hindi']]) {
            const progress = progressOf(code);
            const lessons = await svc.lessonsFor(progress);
            const pairs = lessons.filter((l) => /→/.test(l.title));
            assert.ok(pairs.length >= 20, `${code}: the translation lessons (${pairs.length})`);
            for (const l of pairs) {
                assert.ok(l.title.includes(name) && !l.title.includes(other), `${code}: "${l.title}"`);
                const opened = svc.serve(await LinguisticLesson.findById(l._id).lean(), progress);
                assert.equal(opened.title, l.title, `${code}: opened as listed`);
            }
        }
    });

    test('what a lesson tells the student, and why after each answer, is in their language', async () => {
        const { sayIn } = require('../../src/linguistic/explain');
        for (const code of ['kn', 'hi']) {
            const progress = progressOf(code);
            const left = new Set();
            // A translation full of English terms ("ಉದ್ದದ ಪದಗಳು more ಮತ್ತು most ಬಳಸುತ್ತವೆ: …") is one all the same.
            const done = new Set(Object.values(require(`../../src/linguistic/content/explain/${code}`).texts).map((v) => String(v).normalize('NFC')));
            const check = (text) => { if (typeof text === 'string' && text.trim() && english(text, code) && !done.has(text.normalize('NFC'))) left.add(text); };
            for (const doc of await svc.lessonsFor(progress)) {
                const l = svc.serve(doc, progress);
                check(l.learn?.intro); check(l.learn?.kannadaNote);
                (l.learn?.points || []).forEach(check);
                if (l.speaking) { check(l.speaking.prompt); (l.speaking.checklist || []).forEach(check); }
                for (const q of [...svc.quizOf(l), ...(l.practice || []), ...(l.items || [])]) {
                    // As it is shown once the answer is checked (judge), a word's own line apart ("x" का अर्थ है …).
                    const why = sayIn(code, q.explanation);
                    if (typeof why === 'string' && !/का अर्थ है|ಎಂದರೆ|ಅರ್ಥ|\(\w[\w ]* = /.test(why)) check(why);
                }
            }
            assert.deepEqual([...left].slice(0, 10), [], `${code}: ${left.size} texts still in English`);
        }
    });

    test('an explanation is given in the student\'s language when the answer is checked: a translation lesson\'s too', async () => {
        const progress = progressOf('kn');
        const doc = (await svc.lessonsFor(progress)).find((l) => l.module === 'translation' && !l.review);
        const lesson = svc.serve(doc, progress);
        const q = (lesson.items || []).find((x) => x.explanation);
        assert.ok(q, 'a sentence with its explanation');
        const out = svc.judge(lesson, q, 'zzqx', 'items');
        assert.match(out.explanation, /[ಀ-೿]/, `in Kannada: ${out.explanation}`);
    });
});
