/**
 * Linguistic Ability — courses in the other languages (asked 2026-10-23):
 * besides English, a student can learn any language the section has words
 * and sentences for (Kannada, Hindi, Tamil, French, Japanese…), from their
 * own language. Such a course is Vocabulary and Translation, Beginner to
 * Advanced, built from what is already written: the English course's
 * vocabulary and translation lessons, with each word and sentence in the
 * language taught (the Kannada lessons themselves, or a pack in
 * content/langs) and in the student's own language. The English word or
 * sentence is the bridge between the two.
 *
 * A course lesson is kept in the database as a stub (seedKey "hi:vocab-
 * beginner-1", course, base) so progress, mistakes and XP work as for any
 * lesson; its words and items are made here when it is served.
 *
 * Directions, as everywhere in the section: 'kn-en' is "the student's
 * language → the language learnt" (write the language learnt); 'en-kn' the
 * other way.
 */
const { lessons: CONTENT } = require('./content');
const { CODES, packOf, infoOf } = require('./languages');
const { soundOf } = require('./content/sounds');
const { NO_SPACES } = require('./check');
const parts = require('./parts');
// What a lesson says before it starts, in the student's own language (2026-10-24); English speakers keep the English below.
const NOTES = require('./content/asks/notes');

const ENGLISH = { code: 'en', name: 'English', native: 'English', locale: 'en-IN' };
const byKey = new Map(CONTENT.map((l) => [l.seedKey, l]));

/** The languages there is a course for: English, Kannada, and every pack with sentences. */
const courseCodes = () => ['en', ...CODES.filter((c) => c === 'kn' || Object.keys(packOf(c)?.items || {}).length)];
const courseInfo = (code) => (code === 'en' ? ENGLISH : (() => { const i = infoOf(code); return { code: i.code, name: i.name, native: i.native, locale: i.locale }; })());
const courses = () => courseCodes().map((c) => ({ ...courseInfo(c), full: c === 'en' }));
/*
 * Languages on their way (2026-12-26, the owner: "add the Tulu language to Multilingo's languages"): shown in the list
 * of languages to learn, marked "working on it", and not yet to be chosen — there are no lessons for them. Tulu's are
 * to be written and checked by a Tulu speaker, and no voice engine has a Tulu voice (it is written in Kannada's
 * letters). A language leaves this list when its pack is added to content/langs and its code to languages.js CODES.
 * `mark` is the letter on its tile.
 */
const COMING = [{ code: 'tcy', name: 'Tulu', native: 'ತುಳು', locale: 'kn-IN', mark: 'ತು', group: 'india' }];
const comingCourses = () => COMING.filter((c) => !courseCodes().includes(c.code)).map((c) => ({ ...c, full: false, locked: true, soon: true, coming: true }));
/** The course a student is on (English when they have not chosen). */
const courseOf = (progress) => (progress?.course && courseCodes().includes(progress.course) ? progress.course : 'en');

/* ── Words and sentences in each language ────────────────────────────── */

/** A word of an English vocabulary lesson, in `code`: English itself, the Kannada meaning, or a pack's. */
const wordIn = (code, baseKey, w) => (code === 'en' ? w.word : code === 'kn' ? w.kannada : packOf(code)?.words?.[baseKey]?.[w.word] || null);

/**
 * One translation item of an English course lesson, in `code`: { text,
 * accepted, tiles, explanation }. An 'en-kn' item (English → Kannada) is
 * written in English and answered in each language; a 'kn-en' one is written
 * in each language and answered in English.
 */
const itemIn = (code, base, it) => {
    const p = code === 'en' || code === 'kn' ? null : packOf(code)?.items?.[base.seedKey]?.[it.id];
    // A question may go the other way from its lesson (its own `direction`, 2026-11-04).
    if ((it.direction || base.direction) === 'en-kn') {
        if (code === 'en') return { text: it.source, accepted: [], explanation: it.explanation };
        if (code === 'kn') return { text: it.model, accepted: it.accepted || [], explanation: it.explanation };
        return p ? { text: p.model, accepted: p.accepted || [], tiles: p.tiles, explanation: p.explanation } : null;
    }
    if (code === 'en') return { text: it.model, accepted: it.accepted || [], explanation: it.explanation };
    if (code === 'kn') return { text: it.source, accepted: [], explanation: it.explanation };
    return p ? { text: p.source, accepted: [], explanation: p.explanation } : null;
};

/* ── The stubs, seeded once ──────────────────────────────────────────── */

/** The stub of one English vocabulary or translation lesson in the `code` course. */
const stubOf = (code, l) => {
    const topic = String(l.title).split(':')[0];
    // An English → Kannada lesson becomes "write it in the language"; Kannada → English, "read it".
    const write = l.direction === 'en-kn';
    return {
        seedKey: `${code}:${l.seedKey}`, course: code, base: l.seedKey, module: l.module, level: l.level, order: l.order,
        title: l.module === 'vocabulary' ? l.title : `${topic}: ${write ? 'write in' : 'read'} ${courseInfo(code).name}`,
        summary: l.summary, status: 'published', updatedBy: 'Course content',
        direction: l.module === 'translation' ? (write ? 'kn-en' : 'en-kn') : null, learn: {}
    };
};
/** Every course lesson's stub: one per English vocabulary and translation lesson, per language, and its second unit's (parts.js). */
const stubs = () => courseCodes().filter((c) => c !== 'en').flatMap((code) => CONTENT.filter((l) => l.module === 'vocabulary' || l.module === 'translation').flatMap((l) => {
    const stub = stubOf(code, l);
    return [stub, ...parts.PARTS.slice(1).map((part) => parts.courseStub(stub, part))];
}));

/* ── A course lesson, as it is served ────────────────────────────────── */

/**
 * The stub made whole, for a student whose own language is `helper`: words
 * with their meanings, or sentences to translate, and a few tips.
 */
const build = (stub, helper) => {
    const base = byKey.get(stub.base);
    const X = courseInfo(stub.course);
    const Y = helper === 'en' ? ENGLISH : infoOf(helper);
    const out = { ...stub, language: Y.code, languageName: Y.name, target: X.code, targetName: X.name, targetLocale: X.locale };
    if (!base) return { ...out, words: [], items: [], quiz: [] };
    if (stub.module === 'vocabulary') {
        out.words = (base.words || []).map((w) => {
            const word = wordIn(X.code, base.seedKey, w), meaning = wordIn(Y.code, base.seedKey, w);
            return word && meaning ? { word, kannada: meaning, pos: w.pos, example: '', synonyms: [], antonyms: [], audio: null, lang: Y.name, target: X.name, code: X.code, locale: X.locale, course: true, en: w.word, say: soundOf(X.code, w.word) } : null;
        }).filter(Boolean);
        out.learn = { intro: NOTES[Y.code]?.vocab || `New ${X.name} words, with their meanings in ${Y.name}. Tap a card to see the meaning, and the speaker to hear the word.` };
        return out;
    }
    // Translation: write the language learnt (from the student's own), or read it.
    const lessonWrite = stub.direction === 'kn-en';
    const make = (it) => {
        // Its own way where it has one (2026-11-04: a sentence to read in a lesson to write), else its lesson's.
        const write = it.direction ? it.direction === 'en-kn' : lessonWrite;
        const from = itemIn(write ? Y.code : X.code, base, it), to = itemIn(write ? X.code : Y.code, base, it);
        if (!from || !to) return null;
        return {
            id: it.id, kind: it.kind, topic: it.topic, open: !!it.open, source: from.text, model: to.text, accepted: to.accepted || [],
            ...(write !== lessonWrite ? { direction: write ? 'kn-en' : 'en-kn' } : {}),
            ...(to.tiles ? { tiles: to.tiles } : {}),
            // Japanese or Chinese with no tiles cut for it: one tile would be the whole answer, so it is typed.
            ...(!to.tiles && NO_SPACES.includes(write ? X.code : Y.code) ? { typed: true } : {}),
            explanation: (write ? to : from).explanation || '',
            // The English it stands for: the meaning shown when the student taps a sentence's sound (2026-10-27).
            en: itemIn('en', base, it)?.text || null
        };
    };
    out.items = (base.items || []).map(make).filter(Boolean);
    out.quiz = (base.quiz || []).map(make).filter(Boolean);
    const N = NOTES[Y.code], write = lessonWrite;
    out.learn = N ? { intro: write ? N.write : N.read, points: [N.tiles, N.close] } : write
        ? { intro: `Read each sentence in ${Y.name} and write it in ${X.name}.`, points: [`Tap the word tiles in order, or switch to the keyboard and type in ${X.name}.`, `No ${X.name} keyboard? Use the ${X.name} letters under the answer box.`, 'A close answer counts: you will see the model and the small differences.'] }
        : { intro: `Read each sentence in ${X.name} and write what it means in ${Y.name}.`, points: ['Read the whole sentence first, then the words you know.', `Tap the word tiles in order, or type in ${Y.name}.`, 'A close answer counts: you will see the model and the small differences.'] };
    return out;
};

module.exports = { comingCourses, ENGLISH, courseCodes, courseInfo, courses, courseOf, stubs, stubOf, build, wordIn, itemIn };
