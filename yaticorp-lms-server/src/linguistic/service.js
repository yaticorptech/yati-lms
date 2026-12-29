/**
 * Linguistic Ability — the rules: what a student may open, how a quiz counts,
 * what is saved, what is paid, and when a level and its certificate are done.
 *
 * The flow in every module: pick a module and a level, learn, practise, take
 * the quiz. A quiz at or above the level's passing score completes the lesson
 * and opens the next one; mistakes are kept for revision; retries are always
 * allowed and the best score stands.
 *
 * Levels (sections): Beginner is always open. A higher level opens only when
 * every lesson of the level below is done (2026-10-28: not by the placement
 * test or a level said, for any student); inside a section, each lesson opens
 * when the one before it is done. The student's level is Beginner, moved up
 * each time a whole level is completed.
 *
 * Points are the platform's own Reward rules (the linguistic_* activities),
 * paid once per thing through safeRecordActivity, so a retry or a replayed
 * request never pays twice.
 */
const mongoose = require('mongoose');
const { LinguisticLesson, LinguisticProgress, LinguisticAttempt, LinguisticSubmission, MODULES } = require('./models');
// The sections shown (levels.js, 2026-10-29: Intermediate hidden) — the path, the roadmap, the dashboard and the level.
const { SHOWN: LEVELS } = require('./levels');
const { getConfig } = require('./config');
const { gradeQuestion, checkTranslation, normalize } = require('./check');
const { lessonQuiz, reviewQuiz, hearQuiz, unitQuiz, beforeQuiz, sentenceQuestion, questionById, questionFor, shuffle, seeded } = require('./vocabQuiz');
const { checkWriting, plainOf, sentencesOf, wordCount } = require('./writingCheck');
const writeGuide = require('./writeGuide');
const placementQuestions = require('./content/placement');
const { dayKey, startOfDay } = require('../rewards/config/constants');
const { safeRecordActivity } = require('../rewards/services/activityService');
const { languages, infoOf, languageOf, localize, localizePlacement, skipsOf } = require('./languages');
const { courses, courseOf, courseInfo, courseCodes, build } = require('./courses');
const reviews = require('./reviews');
const talks = require('./talks');
const comics = require('./comics');
const alphabet = require('./alphabet');
const speakChecks = require('./speakChecks');
const { normaliseCardNumber } = require('../utils/cardNumber');
const { checkTalk, checkWritten } = require('./talkCheck');
// The feedback on English in the student's own language (2026-10-27, all 20 languages).
const { localizeFeedback } = require('./content/feedback');
const { unitsOf, pathOrder, warmupFor, typeOf, isTracked } = require('./units');
const { CODES: SOUND_CODES, sayOf, tileSay, saysFor, spellingsOf } = require('./content/sounds');
const { hintsFor, englishHintsFor, meaningOf, tileMeanings, pieceMeanings } = require('./content/sounds/hints');
const { pictureOf } = require('./content/pictures');
const { fillChoices } = require('./fillChoices');
const { toHiragana, hasKatakana } = require('./content/sounds/kana');
const parts = require('./parts');
/** The lessons of the student's course: all of them, but those their language leaves out (an English speaker's translation). */
// Titled with the student's own language in the English course (explain.js ownLanguage, 2026-11-21).
const forStudentNamed = (lessons, progress) => (courseOf(progress) === 'en' && !['kn', 'en'].includes(languageOf(progress)) ? lessons.map((l) => require('./explain').namedFor(l, languageOf(progress))) : lessons);
const forStudent = (lessons, progress) => { const skip = courseOf(progress) === 'en' ? skipsOf(languageOf(progress)) : []; return skip.length ? lessons.filter((l) => !skip.includes(l.module)) : lessons; };
/** Every lesson of the course the student is on, each titled as in its unit (parts.js). */
// A Letters lesson no longer taught (ಗ ಘ … ರ ಲ, taken out 2026-11-14) is left out, though its stub is in the database.
// A unit's new "Phrases" in English for a language they are not written in (more.js `usable`) is left out too.
const allLessonsFor = async (progress) => {
    const list = forStudent(await publishedLessons(courseOf(progress)), progress).filter((l) => LEVELS.includes(l.level) && l.review !== 'entry' && alphabet.inUse(l) && require('./more').usable(l, languageOf(progress))).map((l) => ({ ...l, title: parts.titleOf(l) }));
    // (After its unit's number: "Professional communication 2: Hindi → English".)
    if (list.length) list.splice(0, list.length, ...forStudentNamed(list, progress));
    carryAdded(progress, list);
    return list;
};
/*
 * A lesson added behind a student (2026-11-19, the user: lessons added to Beginner after a student had finished it showed
 * as not done — "Beginner is not completed", the unit's chest shut, the path back at Section 1): one added after the
 * student had already finished a lesson after it on the path counts as done for them — `carried`, with no score of its
 * own, left out of the averages. They can still take it.
 */
const carryAdded = (progress, lessons) => {
    if (!progress?.lessons) return;
    const walk = LEVELS.flatMap((lv) => pathOrder(lessons.filter((l) => l.level === lv)));
    const entries = new Map(progress.lessons.map((e) => [idOf(e.lessonId), e]));
    let earliest = null; // the earliest the student finished a lesson after this place
    for (let j = walk.length - 1; j >= 0; j--) {
        const l = walk[j], e = entries.get(idOf(l._id));
        const added = l.createdAt ? new Date(l.createdAt) : null;
        if (!e && added && earliest && earliest < added) {
            progress.lessons.push({ lessonId: l._id, module: l.module, level: l.level, status: 'completed', step: 'done', completedAt: added, carried: true });
            continue;
        }
        const done = e && e.status === 'completed' && e.completedAt && !e.carried ? new Date(e.completedAt) : null;
        if (done && (!earliest || done < earliest)) earliest = done;
    }
};
/** The lessons of the student's roadmap: every one, or the main ones when their plan is short (`planOf`). */
const lessonsFor = async (progress) => { const all = await allLessonsFor(progress); return planOf(progress)?.tier === 'main' ? all.filter((l) => !isExtra(l)) : all; };
/** A second unit's English lesson (parts.js): the seeded lesson it is cut from, in the student's language, as the stub. */
const ownPart = (doc, lang) => {
    const source = parts.sourceOf(doc);
    const l = source && localize(source, lang);
    return l && { ...l, _id: doc._id, seedKey: doc.seedKey, base: doc.base, part: doc.part, title: doc.title, summary: doc.summary, status: doc.status };
};
/**
 * A lesson as the student sees it: a course lesson made whole, an English one
 * in their language — cut to its unit's share of the topic's words or
 * sentences (parts.js).
 */
const serveRaw = (doc, lang) => {
    // A unit's new lessons (more.js, 2026-11-14): their own words and sentences only.
    const out = doc?.review === 'more' ? require('./more').build(doc, lang) : doc?.review === 'letters' || doc?.review === 'lettersExam' ? alphabet.build(doc, lang) : doc?.review === 'talk' ? talks.build(doc, lang) : doc?.review === 'comic' ? comics.build(doc, lang) : doc?.review ? reviews.build(doc, lang) : doc?.course ? build(doc, lang) : doc?.part ? ownPart(doc, lang) : localize(doc, lang);
    return withQuizTopUp(withSees(withSpells(withPictures(withChats(withHears(withBlanks(withWords(parts.cut(out, doc), doc, lang), doc, lang), doc, lang), doc, lang), doc, lang), doc, lang), doc, lang), doc, lang);
};
const serveOwn = (doc, progress) => {
    const lang = languageOf(progress);
    // Nothing its unit asked before it (2026-11-18, unitPlan.js); its explanations in the student's own language, in the
    // English course (2026-11-18, explain.js).
    return require('./explain').inLanguage(noRepeats(serveRaw(doc, lang), doc, lang), doc, lang);
};

/*
 * No question twice in a unit (2026-11-18, the user: "don't repeat the questions in the same unit"): its lessons in
 * path order (unitPlan.js, from the lessons as seeded — the same each time a lesson is shown and checked), each asking
 * nothing an earlier one asked: what was filled in from the unit's sentences and the questions made from its own
 * (heard, filled in…) are left out, and its quiz filled up to ten again from what is left.
 */
const questionKey = (q) => {
    const sq = (x) => require('./hears').squash(String(x || ''));
    // (A sentence to fill in is another question with another word missing.)
    const answer = q?.type === 'blanks' && q?.answers?.length ? q.answers.join(' ') : q?.answer || (q?.answers || []).join(' ') || q?.word;
    return `${q?.type || q?.kind || ''}|${sq(q?.say || q?.model || q?.source || q?.sentence || q?.prompt)}|${sq(answer)}`;
};
const UNIT_PLANS = new Map();
// The section's test first (its assessment, fixed): the practice before it asks other questions, not its.
const FIRST = ['assessment'];
// Reviews whose questions are drawn from the unit's or the section's (a question asked before is left out, another put in).
const DRAWN = ['words', 'sentences', 'unit', 'hear', 'listen', 'checkpoint'];
/**
 * `doc`'s place in its unit's plan, for a student speaking `lang` — { before: what the lessons before it ask as their
 * own, avoid: what its quiz is not filled up with } — or null. Two rounds, the lessons in turn (the section's assessment
 * first): each lesson's own questions (its quiz, its fill in the blanks and sentences to hear), none asked by one before
 * it — chosen again or left out; then what fills each quiz up to ten, none of all those, nor what one before it was
 * filled with. So a lesson's own questions are never taken by another's filling.
 */
const unitPlanOf = (doc, lang) => {
    const peers = require('./unitPlan').peersOf(doc, lang);
    if (!peers || peers.length < 2) return null;
    const key = `${doc.course || 'en'}|${lang}|${peers[0].seedKey}|${peers.length}|${require('./unitPlan').idsVersion()}`;
    let plan = UNIT_PLANS.get(key);
    if (!plan) {
        plan = new Map();
        const order = [...FIRST.flatMap((r) => peers.filter((p) => p.review === r)), ...peers.filter((p) => !FIRST.includes(p.review))];
        const own = new Map(), claimed = new Set(), read = new Set();
        for (const p of order) {
            const before = new Set(claimed);
            let o = null;
            try { const raw = serveRaw(p, lang); o = raw && ownOnly(raw, p, lang, before); } catch { o = null; }
            own.set(p.seedKey, o);
            for (const q of (o ? quizOf(o.out) : [])) claimed.add(questionKey(q));
            plan.set(p.seedKey, { before, avoid: null, sentencesBefore: new Set(read) });
            // The sentences a lesson of the unit teaches (its items), for the sentence review after them.
            if (!DRAWN.includes(p.review) && !FIRST.includes(p.review)) for (const it of (o?.out.items || [])) if (it?.source || it?.model) read.add(itemKey(it));
        }
        const filled = new Set();
        for (const p of order) {
            const avoid = new Set([...claimed, ...filled]);
            plan.get(p.seedKey).avoid = avoid;
            const o = own.get(p.seedKey);
            let t = null;
            try { t = o && withQuizTopUp(o.out, p, lang, avoid, o.hadQuiz); } catch { t = null; }
            for (const q of (t?.topUp || [])) filled.add(questionKey(q));
        }
        UNIT_PLANS.set(key, plan);
    }
    return plan.get(doc.seedKey) || null;
};
/** A lesson's own questions without those in `before` (its fill in the blanks and sentences to hear chosen again); unfilled. */
const ownOnly = (lesson, doc, lang, before) => {
    const hadQuiz = quizOf(lesson).length > 0;
    let out = { ...lesson };
    delete out.topUp;
    if (before?.size) {
        const keep = (q) => !before.has(questionKey(q));
        if ((out.blanks || []).some((q) => !keep(q))) { const rest = { ...out }; delete rest.blanks; out = withBlanks(rest, doc, lang, before); }
        if ((out.hears || []).some((q) => !keep(q)) || out.blanks !== lesson.blanks) { const rest = { ...out }; delete rest.hears; out = withHears(rest, doc, lang, before); }
        if ((out.pictures || []).some((q) => !keep(q))) { const rest = { ...out }; delete rest.pictures; out = withPictures(rest, doc, lang, before); }
        for (const k of Object.keys(MOVED)) if (Array.isArray(out[k])) out[k] = out[k].filter(keep);
        if (DRAWN.includes(doc?.review) && Array.isArray(out.quiz)) out.quiz = out.quiz.filter(keep);
        // A review of words draws its questions as it is shown (quizBuilt): those left out there.
        if (DRAWN.includes(doc?.review) && out.module === 'vocabulary') out.notAsk = before;
    }
    return { out, hadQuiz };
};
/** A lesson as its unit's plan has it: its own questions, none asked before it; filled up to ten with none asked anywhere else. */
const unrepeat = (lesson, doc, lang, plan) => {
    if (!lesson || !plan) return lesson;
    const { out, hadQuiz } = ownOnly(lesson, doc, lang, plan.before);
    // A section's sentence review in a unit with the lessons it reviews (Advanced's "Translation 2", 2026-12-01, the user: "if
    // the lessons are repeat in same unit correct that"): not the sentences those lessons just had — the section's others.
    if (doc?.review === 'sentences' && plan.sentencesBefore?.size) {
        const fresh = (it) => !plan.sentencesBefore.has(itemKey(it));
        if (Array.isArray(out.items)) out.items = out.items.filter(fresh);
        if (Array.isArray(out.quiz)) out.quiz = out.quiz.filter(fresh);
    }
    return withQuizTopUp(out, doc, lang, plan.avoid, hadQuiz);
};
/** A sentence to translate, by what it says both ways. */
const itemKey = (it) => { const sq = (x) => require('./hears').squash(String(x || '')); return `${sq(it?.source)}|${sq(it?.model)}`; };
const noRepeats = (lesson, doc, lang) => unrepeat(lesson, doc, lang, unitPlanOf(doc, lang));

/**
 * Ten questions in a quiz at least (2026-11-16, the user: "add the quiz questions, at least 5", then the same day "at
 * least 10 questions in a quiz — where there are fewer, put 10"): a short quiz is made up, its own questions kept as they
 * were, never one question twice — in turn: its own sentences in the language learnt that it does not ask yet, heard
 * and built from tiles (hears.js); its unit's words that it does not ask, each "what does it mean" (vocabQuiz.js); its
 * unit's other sentences, heard; then those with one word to fill in (blanks.js). A Letters lesson asks its own letters
 * again (alphabet.js); a lesson with no quiz (to speak, to write) and a test are left so.
 */
const QUIZ_LEAST = 10;
// A made-up question's own name, from its sentence or word (2026-11-17, the user: a sentence heard was marked against
// another one — "At the bus stop…" checked as "Kavya ties her long hair…", the story's sentences numbered again while the
// page was open): the same text, the same name, wherever it sits; a page still open can never be marked against another.
const textKey = (t) => { let h = 2166136261; for (const c of String(t).normalize('NFC')) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
const NO_TOP_UP = ['entry', 'assessment', 'placement', 'lettersExam'];
const withQuizTopUp = (out, doc, helper, taken = null, hadQuiz = false) => {
    if (!out || NO_TOP_UP.includes(out.review)) return out;
    const have = quizOf(out);
    // (A quiz whose questions were all asked before it in its unit is filled again: `hadQuiz`.)
    if ((!have.length && !hadQuiz) || have.length >= QUIZ_LEAST) return out;
    const blanks = require('./blanks');
    const units = require('./units');
    const { hearOne, squash } = require('./hears');
    const { questionFor, askAt } = require('./vocabQuiz');
    const locale = out.course ? (out.target || out.course) : 'en';
    const sayLang = out.course ? out.targetLocale || locale : 'en-IN';
    const lines = (text) => String(text || '').split(/(?<=[.!?।]["”’']?)\s+/).map((x) => x.trim()).filter(Boolean);
    // Its own sentences.
    const own = out.module === 'translation'
        ? blanks.sentencesOf([...(out.items || []), ...(out.quiz || [])], out.direction)
        : out.module === 'reading' ? lines(out.learn?.passage?.text || (out.comic?.panels || []).flatMap((p) => [p.narration, ...(p.say || []).map((b) => b.text)]).filter(Boolean).join(' ')).map((t, i) => ({ id: `s${i + 1}`, learnt: t, helper: '' }))
            : out.module === 'speaking' ? (out.learn?.dialogue?.lines || []).flatMap((l) => lines(l.text)).map((t, i) => ({ id: `l${i + 1}`, learnt: t, helper: '' }))
                // A Words lesson's examples; a Letters lesson's words in their sentences ("The tree is tall.").
                : out.module === 'vocabulary' ? (out.words || []).map((w) => w.sentence || w.example).filter(Boolean).map((t, i) => ({ id: `e${i + 1}`, learnt: t, helper: '' })) : [];
    // Its unit's words and sentences: a new lesson's unit (more.js) and its topic's unit — none for a Letters lesson, whose
    // "unit" is its letters, not a topic.
    const isMore = out.review === 'more', isLetters = out.review === 'letters';
    const material = isMore ? require('./more').unitMaterial(doc, helper) : null;
    const topicSentences = isLetters ? null : units.unitSentencesOf(doc, helper);
    // (Its unit's half of its topic first, then the other half: a course's unit has two or three.)
    const wholeTopic = isLetters ? null : units.topicSentencesOf(doc, helper);
    const sectionWide = ['listen', 'hear'].includes(out.review) ? [1, 2, 3, 4, 5, 6, 7, 8].map((order) => units.topicSentencesOf({ ...doc, order }, helper)).filter(Boolean) : [];
    const unitSentences = [...(material?.sentences || []), ...blanks.sentencesOf(topicSentences?.items, topicSentences?.direction), ...blanks.sentencesOf(wholeTopic?.items, wholeTopic?.direction),
        ...sectionWide.flatMap((t, k) => blanks.sentencesOf(t.items, t.direction).map((x) => ({ ...x, id: `t${k + 1}${x.id}` })))]
        .filter((x, k, all) => all.findIndex((y) => squash(y.learnt) === squash(x.learnt)) === k);
    const ownWords = new Set((out.words || []).map((w) => String(w.word).toLowerCase()));
    const seenWords = new Set();
    const unitWords = [...(material?.words || []), ...(isLetters ? [] : units.unitWordsOf(doc, helper)?.words || [])]
        .filter((w) => { const k = String(w.word).toLowerCase(); if (ownWords.has(k) || seenWords.has(k)) return false; seenWords.add(k); return true; });
    const asked = new Set(have.flatMap((q) => [q.model, q.say, q.source, q.answer].map((x) => squash(x || ''))).filter(Boolean));
    const used = new Set();
    const pool = blanks.poolOf(unitWords.map((w) => blanks.first(w.word)).filter(Boolean), [...own, ...unitSentences], locale);
    const key = doc?.seedKey || idOf(doc?._id);
    const extra = [];
    // Not one its unit asked before it (2026-11-18, `noRepeats`).
    const free = (q) => !!q && !(taken && taken.has(questionKey(q)));
    const add = (q) => { if (!free(q)) return false; extra.push(q); return true; };
    const room = () => have.length + extra.length < QUIZ_LEAST;
    const fresh = (x) => !used.has(squash(x.learnt)) && !asked.has(squash(x.learnt));
    const hear = (list, tag) => { for (const x of list) { if (!room()) return; if (!fresh(x)) continue; const q = hearOne({ id: `top~hear~${textKey(x.learnt)}`, learnt: x.learnt, helper: x.helper, locale, sayLang, pool, seed: `${key}:top:${textKey(x.learnt)}` }); if (add(q)) used.add(squash(x.learnt)); } };
    const fill = (list, tag, anyway = false) => { for (const x of list) { if (!room()) return; if (used.has(squash(x.learnt)) || (!anyway && asked.has(squash(x.learnt)))) continue; const q = blanks.blankOne({ id: `top~blank~${textKey(x.learnt)}`, learnt: x.learnt, helper: x.helper, locale, prefer: [], pool, seed: `${key}:top:${textKey(x.learnt)}`, most: 1 }); if (add(q)) used.add(squash(x.learnt)); } };
    // A Listening lesson (a unit's, a section's) is all by ear (variety.test.js): nothing to fill in or read.
    const listening = ['hear', 'listen'].includes(out.review);
    // Taking turns (2026-11-17, the user, of seven "Tap what you hear" one after another in a story's quiz: "why will it
    // not move on — it is stuck"): a sentence heard, the next with one word to fill in, and so on; a Listening lesson's
    // all heard.
    const turns = (list, tag) => {
        for (const x of list) {
            if (!room()) return;
            if (!fresh(x)) continue;
            const heard = listening || extra.length % 2 === 0;
            const make = (h) => (h
                ? hearOne({ id: `top~hear~${textKey(x.learnt)}`, learnt: x.learnt, helper: x.helper, locale, sayLang, pool, seed: `${key}:top:${textKey(x.learnt)}` })
                : blanks.blankOne({ id: `top~blank~${textKey(x.learnt)}`, learnt: x.learnt, helper: x.helper, locale, prefer: [], pool, seed: `${key}:top:${textKey(x.learnt)}`, most: 1 }));
            const a = make(heard);
            const q = free(a) ? a : !listening ? make(!heard) : null;
            if (add(q)) used.add(squash(x.learnt));
        }
    };
    turns(own, '');
    turns(unitSentences, 'u');
    if (listening) return extra.length ? { ...out, topUp: extra } : out;
    fill(unitSentences, 'u');
    fill(own, '', true);
    // A sentence heard above, one word of it to fill in.
    for (const x of [...own, ...unitSentences]) {
        if (!room()) break;
        const q = blanks.blankOne({ id: `top~fill~${textKey(x.learnt)}`, learnt: x.learnt, helper: x.helper, locale, prefer: [], pool, seed: `${key}:top:fill:${textKey(x.learnt)}`, most: 1 });
        if (q && !extra.some((e) => e.id === q.id || e.answer === q.answer && e.type === 'blanks')) add(q);
    }
    // A new unit's words lesson with no sentences in the language learnt (a Kannada course's unit of words and an English
    // story): each of its words one way more, one it does not ask yet — the unit has no Listening or review to ask it so.
    const words = (out.words || []).filter((w) => w.word && w.kannada);
    if (room() && out.module === 'vocabulary' && isMore && words.length >= 4) {
        for (let i = 0; i < words.length && room(); i++) {
            const not = [...have, ...extra].filter((q) => q.answer === words[i].word || q.answer === words[i].kannada || q.word === words[i].word).map((q) => q.kind).filter(Boolean);
            const q = askAt(words, i, 'review', `${key}:top:way`, not);
            if (q && !not.includes(q.kind)) add({ ...q, id: `top~way~${textKey(words[i].word)}` });
        }
    }
    // Last, in a lesson not about words: its unit's words, what each means (a Words lesson, its Listening and its unit
    // review ask each word their own ways, never one twice — this would be one of them again).
    if (out.module !== 'vocabulary' && unitWords.length >= 4) {
        for (let i = 0; i < unitWords.length && room(); i++) {
            const q = questionFor(unitWords, i, 'meaning', `${key}:top`);
            if (q) add({ ...q, id: `top~word~${textKey(unitWords[i].word)}` });
        }
    }
    // Still short, its unit's sentences all asked before it (2026-11-18, no question twice in a unit): the words — its
    // own, then its unit's — each a way not asked yet in the unit.
    if (taken && room()) {
        const mine = new Set([...have, ...extra].map(questionKey));
        const list = [...(out.words || []).filter((w) => w.word && w.kannada), ...unitWords];
        for (const kind of ['meaning', 'word', 'listen', 'hearMeaning', 'spell', 'blank']) {
            for (let i = 0; i < list.length && room(); i++) {
                let q = null;
                try { q = questionFor(list, i, kind, `${key}:top:${kind}`); } catch { q = null; }
                if (!q || mine.has(questionKey(q))) continue;
                if (add({ ...q, id: `top~${kind}~${textKey(list[i].word)}` })) mine.add(questionKey(q));
            }
        }
    }
    return extra.length ? { ...out, topUp: extra } : out;
};

/**
 * A topic's translation lesson and its Words lesson with sentences to fill in (2026-11-05, blanks.js; the user chose
 * these two, the blanks filled with word tiles): two of the unit's sentences, in the language learnt, its words
 * missing — the translation lesson its unit's words first, two to a long sentence; the Words lesson its own words, one
 * to a sentence, only sentences with one of them.
 */
/**
 * Without the questions its unit asked before it (2026-11-18, `noRepeats`): the sentences those were made from left out,
 * and chosen again from the others — so a lesson keeps its own fill in the blanks and sentences to hear.
 */
const freeOf = (taken, build, sentences, prefix) => {
    const banned = new Set();
    let left = sentences, list = build(left, banned);
    for (let n = 0; taken && n < 8 && list.some((q) => taken.has(questionKey(q))); n++) {
        const bad = list.filter((q) => taken.has(questionKey(q)));
        // Another word of the same sentence to fill in first (a blank's answer not chosen again), then other sentences.
        const answers = bad.map((q) => (q.answers || []).join(' ') || q.answer).filter(Boolean).map((a) => String(a).toLowerCase());
        if (n % 2 === 0 && answers.some((a) => !banned.has(a))) answers.forEach((a) => banned.add(a));
        else { const ids = new Set(bad.map((q) => String(q.id).replace(prefix, ''))); left = left.filter((x) => !ids.has(x.id)); }
        list = build(left, banned);
    }
    return taken ? list.filter((q) => !taken.has(questionKey(q))) : list;
};
const withBlanks = (out, doc, helper, taken = null) => {
    if (!out || out.review || !['translation', 'vocabulary'].includes(out.module) || !parts.sourceOf(doc)) return out;
    const blanks = require('./blanks');
    const units = require('./units');
    const locale = out.course ? (out.target || out.course) : 'en';
    const unitWords = (units.unitWordsOf(doc, helper)?.words || []).map((w) => blanks.first(w.word)).filter(Boolean);
    const key = doc.seedKey || idOf(doc._id);
    // Each word of the sentence and each tile with its meaning, tapped (2026-11-06): in English, or, English learnt, in the
    // student's language; a course's sentence's English (`en`) says which meaning is meant here.
    const who = { learnt: out.course ? out.target : 'en', helper: helper || 'kn' };
    const sounds = out.course && SOUND_CODES.includes(out.target) ? out.target : null;
    const meant = (list, items) => list.map((q) => {
        const it = (items || []).find((x) => `blank~${x.id}` === q.id);
        const opts = { en: out.course ? it?.en || null : null, sentence: q.hint };
        return {
            ...q, meaningLang: out.course ? 'en' : who.helper,
            tileMeanings: q.words.map((w) => meaningOf(who, w, { ...opts, say: sounds ? tileSay(sounds, w) : null })),
            partWords: q.parts.map((p) => (p === null ? null : pieceMeanings(who, p, locale, opts)))
        };
    });
    if (out.module === 'translation') {
        const sentences = blanks.sentencesOf(out.items, out.direction);
        const pool = blanks.poolOf(unitWords, sentences, locale);
        let list = freeOf(taken, (left, banned) => blanks.blanksFor({ key, sentences: left, prefer: unitWords, pool, locale, avoid: [...banned] }), sentences, /^blank~/);
        // Its own sentences all filled in before it in its unit (2026-11-18): its topic's other sentences.
        if (!list.length && taken) {
            const topic = units.topicSentencesOf(doc, helper);
            const more = blanks.sentencesOf(topic?.items, topic?.direction).map((x) => ({ ...x, id: `t${x.id}` }));
            list = freeOf(taken, (left, banned) => blanks.blanksFor({ key, sentences: left, prefer: unitWords, pool, locale, avoid: [...banned] }), more, /^blank~/);
            if (list.length) return { ...out, blanks: meant(list, topic?.items) };
        }
        return list.length ? { ...out, blanks: meant(list, out.items) } : out;
    }
    const unit = units.unitSentencesOf(doc, helper);
    const sentences = blanks.sentencesOf(unit?.items, unit?.direction);
    const mine = (out.words || []).map((w) => blanks.first(w.word)).filter(Boolean);
    const pool = blanks.poolOf(unitWords, sentences, locale);
    const list = freeOf(taken, (left, banned) => blanks.blanksFor({ key, sentences: left, prefer: mine, pool, locale, need: !banned.size, most: 1, avoid: [...banned] }), sentences, /^blank~/);
    return list.length ? { ...out, blanks: meant(list, unit?.items) } : out;
};

/**
 * Tap what you hear (2026-11-06, hears.js): one of the unit's sentences in the language learnt, heard and built from
 * tiles — in every translation lesson and Words lesson, every language; not one its fill in the blanks asks.
 */
const withHears = (out, doc, helper, taken = null) => {
    if (!out || out.review || !['translation', 'vocabulary'].includes(out.module) || !parts.sourceOf(doc)) return out;
    const blanks = require('./blanks');
    const units = require('./units');
    const locale = out.course ? (out.target || out.course) : 'en';
    const sayLang = out.course ? out.targetLocale || locale : 'en-IN';
    const unitWords = (units.unitWordsOf(doc, helper)?.words || []).map((w) => blanks.first(w.word)).filter(Boolean);
    const sentences = out.module === 'translation' ? blanks.sentencesOf(out.items, out.direction) : blanks.sentencesOf(units.unitSentencesOf(doc, helper)?.items, units.unitSentencesOf(doc, helper)?.direction);
    const not = (out.blanks || []).map((q) => String(q.id).replace(/^blank~/, ''));
    const { hearsFor, saysFor } = require('./hears');
    const key = doc.seedKey || idOf(doc._id);
    const pool = blanks.poolOf(unitWords, sentences, locale);
    let list = freeOf(taken, (left) => hearsFor({ key, sentences: left, pool, locale, sayLang, not }), sentences, /^hear~/);
    if (!list.length && taken) {
        const own = (out.module === 'translation' ? [] : (out.words || []).map((w, i) => ({ id: `e${i + 1}`, learnt: w.sentence || w.example, helper: '' }))).filter((x) => x.learnt);
        const more = [...own, ...blanks.sentencesOf(units.topicSentencesOf(doc, helper)?.items, units.topicSentencesOf(doc, helper)?.direction).map((x) => ({ ...x, id: `t${x.id}` }))];
        list = freeOf(taken, (left) => hearsFor({ key, sentences: left, pool, locale, sayLang, not }), more, /^hear~/);
    }
    // And one to say (2026-11-06, "say this sentence"): not the one heard, nor the one filled in, where there is another.
    const sayits = saysFor({ key, sentences, locale, sayLang, not: [...not, ...list.map((q) => String(q.id).replace(/^hear~/, ''))] });
    return { ...out, ...(list.length ? { hears: list } : {}), ...(sayits.length ? { sayits } : {}) };
};

/**
 * Complete the conversation (2026-11-07, chats.js): one exchange of the lesson's topic — a question asked, its reply
 * chosen from three — in every translation lesson and Words lesson, every language.
 */
const withChats = (out, doc, helper) => {
    if (!out || out.review || !['translation', 'vocabulary'].includes(out.module)) return out;
    const src = parts.sourceOf(doc);
    if (!src) return out;
    const learnt = out.course ? out.target : 'en';
    const q = require('./chats').chatFor({
        key: doc.seedKey || idOf(doc._id), level: src.level, order: src.order, part: doc.part, module: out.module, learnt,
        meaningLang: out.course ? 'en' : helper || 'kn', sayLang: out.course ? out.targetLocale || learnt : 'en-IN'
    });
    return q ? { ...out, chats: [q] } : out;
};

/**
 * Which of these is “ಹಾವು”? (2026-11-12, the user's Duolingo picture, pictureAsk.js): a word of the unit that has a
 * picture — its meaning asked in the student's language, three picture cards in the language learnt — in every
 * translation and Words lesson whose unit has one, every language.
 */
const withPictures = (out, doc, helper, taken = null) => {
    if (!out || out.review || !['translation', 'vocabulary'].includes(out.module)) return out;
    const src = parts.sourceOf(doc);
    if (!src) return out;
    const unit = require('./units').unitWordsOf(doc, helper);
    if (!unit?.words?.length) return out;
    const make = (words) => require('./pictureAsk').pictureFor({
        key: doc.seedKey || idOf(doc._id), words, module: out.module, course: doc.course || null, helper,
        level: src.level, sayLang: out.course ? out.targetLocale || out.target : 'en-IN'
    });
    let words = unit.words, q = make(words);
    // Its unit asked this picture before it (2026-11-18): another word's.
    const sq = require('./hears').squash;
    for (let n = 0; taken && q && taken.has(questionKey(q)) && n < 8; n++) {
        const en = String(q.id).replace(/^pic~/, '');
        words = words.filter((w) => sq(String((w.course ? w.en : w.word) || '')) !== en);
        q = words.length ? make(words) : null;
    }
    if (q && taken && taken.has(questionKey(q))) q = null;
    return q ? { ...out, pictures: [q] } : out;
};

/**
 * Spell the word (2026-11-13, the user's picture of a dress and its letter tiles, pictureAsk.js spellFor): in a Words
 * lesson whose unit has a word with a picture, that word's letters mixed up as tiles, its picture and meaning above.
 * Another word than its picture cards ask, where there is one. Asked in the quiz.
 */
const withSpells = (out, doc, helper) => {
    if (!out || out.review || out.module !== 'vocabulary') return out;
    const src = parts.sourceOf(doc);
    if (!src) return out;
    const unit = require('./units').unitWordsOf(doc, helper);
    if (!unit?.words?.length) return out;
    const q = require('./pictureAsk').spellFor({
        key: doc.seedKey || idOf(doc._id), words: unit.words, course: doc.course || null,
        sayLang: out.course ? out.targetLocale || out.target : 'en-IN', not: out.pictures?.[0]?.id?.replace(/^pic~/, '') || null
    });
    return q ? { ...out, spells: [q] } : out;
};

/**
 * Choose the picture (2026-11-13, the user's picture "Select the correct picture for “사슴”", pictureAsk.js seeFor): in a
 * Words lesson whose unit has a word with a picture, that word in the language learnt, and four pictures labelled in
 * the student's language. Another word than its picture cards and its spelling, where there is one. In the practice.
 */
const withSees = (out, doc, helper) => {
    if (!out || out.review || out.module !== 'vocabulary') return out;
    const src = parts.sourceOf(doc);
    if (!src) return out;
    const unit = require('./units').unitWordsOf(doc, helper);
    if (!unit?.words?.length) return out;
    const not = [out.pictures?.[0]?.id?.replace(/^pic~/, ''), out.spells?.[0]?.id?.replace(/^spell~/, '')].filter(Boolean);
    const q = require('./pictureAsk').seeFor({
        key: doc.seedKey || idOf(doc._id), words: unit.words, course: doc.course || null, helper, level: src.level,
        sayLang: out.course ? out.targetLocale || out.target : 'en-IN', not
    });
    return q ? { ...out, sees: [q] } : out;
};

/**
 * A translation unit's quiz of 4 or 5 (2026-11-05, the user: "the practice two, the quiz 4 or 5" — cut in two, a
 * topic's four quiz sentences left each unit two): its own quiz sentences, then, taking turns with them, words of its
 * own unit (its share of the topic's Words lesson, so on its topic — 2026-11-04 — and in every language) to put the
 * lesson's way: read in the language read, written in the language written. None its practice asks. Each `word~<n>`,
 * the same ones every time.
 */
const QUIZ_AT_LEAST = 4;
const QUIZ_UP_TO = 5;
const meaningsOf = (text) => String(text || '').replace(/\([^)]*\)/g, ' ').split(/\s*[,;/]\s*/).map((x) => x.trim()).filter(Boolean);
const withWords = (out, doc, helper) => {
    if (out?.module !== 'translation' || out.review || !parts.sourceOf(doc) || (out.quiz || []).length >= QUIZ_AT_LEAST) return out;
    const unit = require('./units').unitWordsOf(doc, helper);
    if (!unit?.words?.length) return out;
    const low = (x) => String(x || '').trim().toLowerCase().replace(/[.!?।。]$/, '');
    const asked = new Set([...(out.items || []), ...(out.quiz || [])].flatMap((x) => [x.source, x.model, ...(x.accepted || [])]).map(low));
    // Served 'en-kn': read the language learnt, write the student's own; 'kn-en' the other way (courses.js turns a course's round).
    const read = out.direction === 'en-kn';
    const words = shuffle(unit.words, seeded(`${doc.seedKey || doc._id}:quizwords`))
        .map((w) => {
            // Either side may hold more than one ("घर, मकान"): the first shown or expected, the rest accepted too.
            const [meaning, ...more] = meaningsOf(w.kannada);
            const [word, ...also] = meaningsOf(w.word);
            if (!meaning || !word) return null;
            const [source, model] = read ? [word, meaning] : [meaning, word];
            // A course's word carries its English (the bridge), shown when tapped as its sentences' is.
            return { id: `word~${word}`, kind: 'word', topic: 'vocabulary', source, model, accepted: read ? more : also, explanation: `${source} = ${model}.`, ...(w.en ? { en: w.en } : {}) };
        })
        .filter((q) => q && !asked.has(low(q.source)) && !asked.has(low(q.model)))
        .slice(0, QUIZ_UP_TO - out.quiz.length);
    const quiz = [];
    for (let k = 0; k < Math.max(out.quiz.length, words.length); k += 1) quiz.push(...[out.quiz[k], words[k]].filter(Boolean));
    return { ...out, quiz };
};
/** A lesson as the student has it, with its unit's words to warm up on (units.js) when it is not about words. */
const serve = (doc, progress) => {
    const out = serveOwn(doc, progress);
    const warmup = out && warmupFor(doc, languageOf(progress));
    return warmup ? { ...out, warmup } : out;
};
/** Levels and certificates belong to a course (one from before courses is English's). */
const inCourse = (x, course) => (x.course || 'en') === course;
/** Where the student starts in their course: the placement test's level (English), or the level chosen. */
const placedLevel = (progress) => (courseOf(progress) === 'en' ? progress.placement?.level : progress.courseStart?.[courseOf(progress)]) || null;
/** Where every student's lessons begin (2026-10-28): Section 1 — a placement says where they stand, not where they start. */
const START = 'beginner';

const MODULE_LABEL = { vocabulary: 'Vocabulary Builder', grammar: 'Grammar Practice', reading: 'Reading and Writing', speaking: 'Speaking and Listening', translation: 'Translation Practice' };
const { LEVEL_LABEL, LEGACY_CUTOFF, LEGACY_SHOWN } = require('./levels');
const lvl = (l) => LEVELS.indexOf(l);
const idOf = (x) => String(x?._id ?? x);

/* ── Loading ──────────────────────────────────────────────────────────── */

/** A course's published lessons: English (course null) unless another is named. */
const publishedLessons = (course = null) => LinguisticLesson.find({ status: 'published', deletedAt: null, course: course && course !== 'en' ? course : null }).sort({ module: 1, level: 1, order: 1, createdAt: 1 }).lean()
    // Lessons a course hides (units.js isHidden: Kannada keeps 5 Letters lessons) — off the path, the unlocking and the level's completion alike.
    .then((rows) => rows.filter((l) => !require('./units').isHidden(l)));

/** The student's progress record, made on first use. */
const progressOf = async (userId) => LinguisticProgress.findOneAndUpdate({ userId }, { $setOnInsert: { userId } }, { upsert: true, returnDocument: 'after' });

const lessonEntry = (progress, lessonId) => progress.lessons.find((l) => idOf(l.lessonId) === idOf(lessonId));
const isDone = (progress, lessonId) => lessonEntry(progress, lessonId)?.status === 'completed';
/** A level the student has finished in their course. */
const levelDone = (progress, level) => progress.levelsCompleted.some((x) => x.level === level && inCourse(x, courseOf(progress)));
/** A course finished: all its sections (2026-10-28: only then can the student choose their next language). */
// Finished before the sections added on 2026-11-14 (Beginner and Advanced then): it stays finished.
const doneBefore = (progress, level, course) => progress.levelsCompleted.some((x) => x.level === level && inCourse(x, course) && (!x.completedAt || new Date(x.completedAt) < LEGACY_CUTOFF));
const courseDone = (progress, course = courseOf(progress)) => LEGACY_SHOWN.every((l) => doneBefore(progress, l, course)) || LEVELS.every((l) => progress.levelsCompleted.some((x) => x.level === l && inCourse(x, course))
    // A section skipped by a jump test passed (2026-10-31).
    || (jumpedTo(progress, l, course) && jumpOf(progress, course).level !== l));
/**
 * Bhagyashree's two accounts (2026-10-28, user: "I am working on that"): they change the language they learn at any
 * time, finished or not. By card number, so it holds whichever database the server uses.
 */
// Only these two (2026-12-17, the owner: "once the user chooses the language to learn, don't give the access to change
// it — only Bhagyashree's cards"): Akanksha's card, the developer cards and the demo cards keep the language they
// started, as every student does, until they finish it. (Which languages are open to them is a rule of its own.)
const FREE_COURSE_CARDS = new Set(['240100045056', '240100019423']);
const changesCourseFreely = (user) => FREE_COURSE_CARDS.has(normaliseCardNumber(user?.cardNumber));
/**
 * Bhagyashree's card 240100045056 only (2026-12-09, the user: "if not obtain the 50% give the access to move forward"):
 * a quiz, assessment, entry test or speaking lesson she submits counts as passed whatever the score, so the next
 * lesson and section open. Her real score is still shown and kept. Not her other card, not anyone else.
 */
const MOVE_ON_CARDS = new Set(['240100045056']);
const movesOnAnyScore = (user) => MOVE_ON_CARDS.has(normaliseCardNumber(user?.cardNumber));
/**
 * Bhagyashree's account 240100045056 (2026-10-29, user: "allow this user to go to the sections and units without
 * completing the basic level, for testing"): every section and unit open, the assessment not needed. By card
 * number, so it holds whichever database the server uses; the routes note the student on each request
 * (`noteOpenAll`), as `access` has only the progress record.
 */
const openAllUsers = new Set();
// Only the cards in the env file (DEVICE_LIMIT_EXEMPT_CARDS, 2026-11-05): every level and lesson open. Every other card —
// the demo cards and the testing card 240100045056 too, open since 2026-10-29 / 11-04 — learns one lesson after another,
// the next opening when the one before is done (2026-11-17, the user: "lock the lessons of the cards not in the env file;
// when they complete a lesson, open the next"). To keep a card open, put it in DEVICE_LIMIT_EXEMPT_CARDS.
const noteOpenAll = (user) => { if (user?._id && require('../services/deviceGuard').isExemptCard(user.cardNumber)) openAllUsers.add(String(user._id)); };
const opensAll = (progress) => openAllUsers.has(String(progress?.userId));

/**
 * Going straight to a section not open yet (asked 2026-10-31: "if he directly goes to the advanced section, conduct
 * one assessment; based on that decide he is eligible for advanced or not; if not, he will learn from the basics" —
 * and then "an assessment of how much English they know"): the section's entry test (reviews.js ENTRY), 20 questions,
 * half on the section before it and half on its own. Half of each right: the section opens, the one before counts as
 * skipped. Not: they learn the section before from its start, and its assessment at its end opens the next one as
 * for everyone. One try in each course.
 */
const jumpOf = (progress, course = courseOf(progress)) => progress?.jumps?.[course] || null;
const setJump = (progress, jump) => { progress.jumps = { ...(progress.jumps || {}), [courseOf(progress)]: jump }; progress.markModified('jumps'); };
const courseKey = (progress) => (courseOf(progress) === 'en' ? null : courseOf(progress));
/** The entry tests of the student's course (not on the path: offered under the section while it is shut). */
const entriesOf = (progress) => LinguisticLesson.find({ review: 'entry', status: 'published', deletedAt: null, course: courseKey(progress) }).lean();
/** Whether the student may take a section's entry test now: that section shut, the one before it open, no try failed. */
/*
 * The section a student comes to an entry test from (2026-11-14: Daily life and Intermediate came before Advanced): the
 * last open section before it — not only the one just before. Null when none is open.
 */
const openBefore = (levelOpen, i) => [...LEVELS.slice(0, i)].reverse().find((x) => levelOpen[MODULES[0]][x]) || null;
const entryAllowed = (lessons, progress, doc) => {
    const i = lvl(doc.level);
    if (i < 1 || (doc.course || null) !== courseKey(progress)) return false;
    // A testing account with every section open (opensAll) takes it too, as often as it likes (2026-11-12, the user:
    // "Advanced, take the test — the test is not coming"): it was refused there as "open already".
    if (opensAll(progress)) return true;
    if (jumpOf(progress)?.status === 'failed') return false;
    const { levelOpen } = access(lessons, progress);
    return !levelOpen[MODULES[0]][doc.level] && !!openBefore(levelOpen, i);
};
/** A section reached by a jump test passed, or one it skipped. */
const jumpedTo = (progress, level, course) => { const j = jumpOf(progress, course); return !!j && j.status === 'passed' && lvl(level) <= lvl(j.level); };

/* ── What is open ─────────────────────────────────────────────────────── */

/** Whether a section's assessment (reviews.js, 2026-10-29) is passed — true for a section with none. */
const gatePassed = (levelLessons, progress) => { const gate = levelLessons.find((l) => l.review === 'assessment'); return !gate || isDone(progress, gate._id); };
/** A lesson's pass mark: its own (a section's assessment: 50%, levels.js), else its level's. */
const passMarkOf = (lesson, config) => lesson.passingScore || config.passingScore[lesson.level];

/**
 * For every published lesson: whether it is open, and its status. And for
 * every module, which levels are open.
 *
 * Since 2026-10-24 the path is in topic units (units.js) and walked the
 * Duolingo way: a level opens when the one below is done (or the student was
 * placed in it or past it), and its lessons open one after another along the
 * path — each unit's Words, Grammar, Reading, Speaking and Translation lessons
 * and its review, then the level's review. A lesson once started stays open.
 * The level's reviews never hold back the next level.
 *
 * Lessons added to the path later (a topic's second unit, parts.js,
 * 2026-10-24) do not lock a student who is past them: every lesson before the
 * furthest one they have started is open, and a level they finished keeps
 * the next one open.
 */
const access = (lessons, progress) => {
    const lessonOpen = new Map();
    const levelOpen = Object.fromEntries(MODULES.map((m) => [m, {}]));
    let below = null;
    const all = opensAll(progress);
    // The unit reviews tried as "Jump here?" tests (2026-11-13).
    const jumpTried = new Set(unitJumpOf(progress)?.tried || []);
    for (let i = 0; i < LEVELS.length; i++) {
        const at = lessons.filter((l) => l.level === LEVELS[i]);
        // The next section opens when every lesson of the one before is done, its unit reviews, listening and
        // level review too (2026-10-28, "don't allow the next unit or section before it is complete") — for every
        // student: an old placement no longer opens one.
        const before = below || [];
        // And its assessment passed (2026-10-29, "decides whether the user is eligible for advanced"): a section
        // finished before the assessment came is not enough.
        const passed = gatePassed(before, progress);
        // Or reached by an entry test passed (2026-10-31).
        // Advanced reached before Daily life and Intermediate came before it (2026-11-14): Beginner finished then.
        const legacy = LEVELS[i] === 'advanced' && doneBefore(progress, 'beginner', courseOf(progress));
        const open = all || i === 0 || legacy || jumpedTo(progress, LEVELS[i]) || (passed && (levelDone(progress, LEVELS[i - 1]) || (before.length ? before.every((l) => isDone(progress, l._id)) : levelOpen[MODULES[0]][LEVELS[i - 1]])));
        for (const m of MODULES) levelOpen[m][LEVELS[i]] = open;
        // One chain along the path; in a section practised by skill (units.js, 2026-10-29), one chain for each track,
        // every track open at once.
        // A track's units of six (2026-11-14) are one chain: its second unit opens when its first is done.
        const chains = isTracked(LEVELS[i]) ? [...unitsOf(at).reduce((m, u) => m.set(u.track, [...(m.get(u.track) || []), ...u.lessons]), new Map()).values()] : [pathOrder(at)];
        for (const walk of chains) {
            // An assessment tried as a jump test and not passed does not count as reached: the lessons before it stay
            // in their order (2026-10-31).
            // A unit review tried as a unit's "Jump here?" test (2026-11-13) likewise: until it is passed, nothing before it opens.
            const reached = (l) => !!lessonEntry(progress, l._id) && (l.review !== 'assessment' || isDone(progress, l._id)) && !(jumpTried.has(idOf(l._id)) && !isDone(progress, l._id));
            const furthest = walk.reduce((n, l, j) => (reached(l) ? j : n), -1);
            walk.forEach((l, j) => {
                const started = reached(l);
                // Only in an open section: a lesson begun or done in a section now shut waits for it (2026-10-28).
                lessonOpen.set(idOf(l._id), all || (open && (started || j === 0 || j < furthest || isDone(progress, walk[j - 1]._id))));
            });
        }
        below = at;
    }
    return { lessonOpen, levelOpen };
};

/** The student's level now: Beginner, moved up past every completed level (2026-10-28: not the placement). */
const currentLevel = (lessons, progress) => {
    let i = lvl(START);
    for (let k = 0; k < LEVELS.length; k++) {
        const at = lessons.filter((l) => l.level === LEVELS[k]);
        // A level finished before its review lessons came (2026-10-23) stays finished.
        const finished = progress.levelsCompleted.some((x) => x.level === LEVELS[k] && inCourse(x, courseOf(progress)));
        if (gatePassed(at, progress) && (finished || (at.length && at.every((l) => isDone(progress, l._id))))) i = Math.max(i, Math.min(k + 1, LEVELS.length - 1));
    }
    // A jump test passed (2026-10-31).
    const j = jumpOf(progress);
    if (j?.status === 'passed') i = Math.max(i, lvl(j.level));
    // In Advanced before the sections added on 2026-11-14 (Beginner finished then): still there.
    if (i < lvl('advanced') && doneBefore(progress, 'beginner', courseOf(progress)) && !doneBefore(progress, 'advanced', courseOf(progress))) i = lvl('advanced');
    return LEVELS[i];
};

/** The next lesson to take in a module: open, not done, lowest level first. */
const nextIn = (lessons, progress, open, module) => lessons.find((l) => l.module === module && open.get(idOf(l._id)) && !isDone(progress, l._id)) || null;
/** The next lesson along the path after `lesson` (units.js): open and not done, in its level and then the levels after. */
const nextOnPath = (lessons, progress, open, lesson) => {
    const walk = LEVELS.slice(lvl(lesson.level)).flatMap((l) => pathOrder(lessons.filter((x) => x.level === l)));
    const from = walk.findIndex((x) => idOf(x._id) === idOf(lesson._id));
    return walk.slice(from + 1).find((x) => open.get(idOf(x._id)) && !isDone(progress, x._id)) || null;
};

/* ── What a student is sent ───────────────────────────────────────────── */

// The options in an order that does not give the answer away, the same every
// time for the same question.
const mixed = (xs, seed) => shuffle(xs, seeded(seed));
const tiles = (words, answer, seed) => {
    let out = mixed(words, seed);
    if (out.join(' ') === String(answer).replace(/[.?!]$/, '') && out.length > 1) out = [...out.slice(1), out[0]];
    return out;
};
/**
 * A writing task's checklist (2026-11-07, the user: "why did you put this?"; chose: it ticks itself as they write): its points in
 * the student's language, in English (`checklistEn`), and a check for each (writeChecks.js) for the page to run as they type.
 */
const writeChecklistOf = (t, lang) => {
    const points = t.checklist || [];
    if (!points.length) return { checklist: [] };
    const { pointIn } = require('./content/writeChecklist');
    return { checklist: points.map((x) => pointIn(x, lang)), checklistEn: points, checks: require('./writeChecks').checksForTask({ checklistEn: points }) };
};

const publicQuestion = (q, seed, others = []) => (q.type === 'seeword'
    // Choose the picture (pictureAsk.js seeFor): the word, its voice, and the four pictures with their meanings — not which.
    ? { id: q.id, type: 'seeword', prompt: q.prompt, ask: q.ask, say: q.say, sayLang: q.sayLang, options: q.options, pics: q.pics }
    : q.type === 'letters'
    // Spell the word (pictureAsk.js spellFor): its picture, its meaning and its letters mixed up — not the word.
    ? { id: q.id, type: 'letters', prompt: q.prompt, ask: q.ask, pic: q.pic, words: q.words, sayLang: q.sayLang }
    : q.type === 'picture'
    // Which of these is …? (pictureAsk.js): the meaning asked and the three cards — not which is right.
    ? { id: q.id, type: 'picture', prompt: q.prompt, ask: q.ask, options: q.options, pics: q.pics, sayLang: q.sayLang }
    : q.type === 'chat'
    // A conversation to complete (chats.js): the question, its voice, the replies and their meanings — not which is right.
    ? { id: q.id, type: 'chat', who: q.who, prompt: q.prompt, ask: q.ask, say: q.say, sayLang: q.sayLang, options: q.options, ...(q.meaningLang ? { meaningLang: q.meaningLang, askMeaning: q.askMeaning, optionMeanings: q.optionMeanings } : {}) }
    : q.type === 'hear'
    // A sentence to hear and build: its sound and its tiles — the sentence is spoken from its words, so they are sent.
    ? { id: q.id, type: 'hear', prompt: q.prompt, say: q.say, sayLang: q.sayLang, words: q.words }
    : q.type === 'blanks'
    // A sentence to fill in (blanks.js): its pieces, its meaning, its tiles — not which ones go where.
    ? { id: q.id, type: 'blanks', prompt: q.prompt, parts: q.parts, hint: q.hint, words: q.words, ...(q.tileMeanings ? { tileMeanings: q.tileMeanings, partWords: q.partWords, meaningLang: q.meaningLang } : {}) }
    : {
        id: q.id, type: q.type, prompt: q.prompt, ...(q.promptEn ? { promptEn: q.promptEn } : {}), ...(q.hint ? { hint: q.hint } : {}),
        ...(q.optionMeanings ? { promptMeaning: q.promptMeaning, optionMeanings: q.optionMeanings, meaningLang: q.meaningLang } : {}),
        // A word to write: in the student's language, the language to write it in, its picture (2026-11-06).
        ...(q.type === 'spelling' && q.meaning && q.kind !== 'letterType' ? { kannada: q.meaning, writeIn: q.writeIn, ...(q.pic ? { pic: q.pic } : {}) } : {}),
        // A letter to type (the letters test, 2026-11-12): the keyboard to open, and the letter to hear (it is the answer, so
        // it is spoken, never written).
        ...(q.kind === 'letterType' ? { kind: q.kind, writeIn: q.writeIn, ...(q.say ? { say: q.say, sayLang: q.sayLang, audio: null, meaning: q.meaning } : {}), ...(q.keys ? { keys: q.keys } : {}) } : {}),
        // A blank to fill: choices to tap, so no keyboard is needed (2026-11-06, fillChoices.js); `others` the lesson's other answers.
        ...(q.type === 'fill' && fillChoices(q, others) ? { options: fillChoices(q, others) } : {}),
        ...(q.options ? { options: mixed(q.options, `${seed}:${q.id}`) } : {}),
        ...(q.words ? { words: tiles(q.words, q.answer, `${seed}:${q.id}`) } : {}),
        // A listening question: what to play (the word is spoken, so it is sent), and its meaning for one who cannot hear it.
        ...(q.kind === 'listen' ? { say: q.say, sayLang: q.sayLang, audio: q.audio || null, meaning: q.meaning } : {}),
        // Hear it and pick its meaning: the word written, for one who cannot hear it (its meaning is the answer).
        ...(q.kind === 'hearMeaning' ? { say: q.say, sayLang: q.sayLang, audio: q.audio || null, written: q.written } : {}),
        // Choices in the language learnt, read aloud as each is tapped (2026-11-12).
        ...(q.optionsSay ? { optionsSay: q.optionsSay, ...(q.optionsSpeak ? { optionsSpeak: Object.fromEntries((q.options || []).map((o) => [o, q.optionsSpeak[o] || o])) } : {}) } : {})
    });
/** `n` questions on a section: its words, its grammar (three in ten) and its sentences (a course with no grammar: half words, half sentences). */
const testOf = (src, seed, n) => {
    const g = shuffle(src.grammar || [], seeded(`${seed}:grammar`)).slice(0, Math.round(n * 0.3));
    const nWords = g.length ? Math.round(n * 0.4) : n / 2;
    const s = shuffle(src.sentences || [], seeded(`${seed}:sentences`)).slice(0, n - nWords - g.length);
    return [
        ...reviewQuiz(src.words || [], `${seed}:words`, nWords, 'review'),
        ...g,
        ...s.map((x, k) => sentenceQuestion(x, k, src.pool || [], seed)).filter(Boolean).map((q) => ({ ...q, id: `s~${q.id}` }))
    ];
};
/*
 * Sentences to choose from in the language learnt are read aloud as each is tapped (2026-11-12, the user: "why is this
 * sentence's voice not coming — add the voice"): `optionsSay`, the voice they are read in. "Which sentence means …?"
 * here; a Letters lesson's "Which sentence has a word that starts with …?" sets its own (alphabet.js).
 */
/*
 * The quiz bigger than the practice (2026-11-12, the user: "ask a few practice questions, more quiz questions than
 * practice"; chose "move them into the quiz"): a Words or translation lesson's fill in the blanks, tap what you hear,
 * the conversation and the picture cards are asked in its quiz — one try each, scored — not in its practice. They stay
 * on the lesson too (their own check and the mistakes practice find them there).
 */
const MOVED = { blanks: 'blanks', hears: 'hear', chats: 'chat', pictures: 'picture', spells: 'letters' };
const MOVED_TYPES = Object.values(MOVED);
const movedOf = (lesson) => [...(['translation', 'vocabulary'].includes(lesson?.module) && !lesson.review ? Object.keys(MOVED).flatMap((k) => lesson[k] || []) : []),
    // And what makes a short quiz up to five (withQuizTopUp, 2026-11-16).
    ...(lesson?.topUp || [])];
/** What a quiz question takes as right (tools and tests): a sentence to fill, its words in order; a translation, its model; else its answer. */
const rightAnswerOf = (lesson, q) => (q.type === 'blanks' ? (q.answers || []).join(' ') : ['hear', 'chat', 'picture', 'letters', 'seeword', 'mcq'].includes(q.type) ? q.answer : lesson.module === 'translation' ? q.model : (q.answer ?? q.model));
const quizOf = (lesson) => [...quizBuilt(lesson).map((q) => (q?.kind === 'sentence' && !q.optionsSay ? { ...q, optionsSay: lesson.targetLocale || 'en-IN' } : q)), ...movedOf(lesson)];
/**
 * A unit's "More words" quiz (2026-11-17, the user, of "Listen, choose its meaning" again and again: "don't repeat the same
 * question — give different questions"): each new word asked twice, two different ways, taken from eight — what it means,
 * which word means it, heard and picked, heard and its meaning picked, its picture among others, the picture for it,
 * spelt from its letters, written — no way more than twice, never the same way twice running. It had been four ways,
 * "what does it mean" four times. Each id "top~mw~…": the quiz's own (a mistake is found again in it).
 */
const MORE_WAYS = ['meaning', 'listen', 'picture', 'word', 'hearMeaning', 'letters', 'see', 'spell'];
const moreWordsQuiz = (lesson) => {
    const words = lesson.words || [];
    const key = lesson.seedKey || idOf(lesson._id);
    const pics = require('./pictureAsk');
    const sayLang = lesson.course ? lesson.targetLocale || lesson.target : 'en-IN';
    const one = (w, k) => ({ key: `${key}:mw:${k}`, words: [w], module: 'vocabulary', course: lesson.course || null, helper: lesson.language, level: lesson.level, sayLang });
    const ask = (i, way) => {
        const w = words[i];
        const q = way === 'picture' ? pics.pictureFor(one(w, i)) : way === 'see' ? pics.seeFor(one(w, i)) : way === 'letters' ? pics.spellFor(one(w, i))
            : questionFor(words, i, way, `${key}:mw`);
        return q ? { ...q, id: `top~mw~${way}~${textKey(w.word)}`, way } : null;
    };
    const used = Object.fromEntries(MORE_WAYS.map((w) => [w, 0]));
    const rounds = [[], []];
    for (const r of [0, 1]) {
        words.forEach((_, i) => {
            const mine = rounds[0].find((q) => q.word === i)?.way;
            // The least used way that fits this word, from the word's own turn of the ways; not its other question's.
            const order = MORE_WAYS.map((_, k) => MORE_WAYS[(i * 2 + r * 3 + k) % MORE_WAYS.length]).filter((w) => w !== mine)
                .sort((a, b) => used[a] - used[b]);
            for (const way of order) {
                if (used[way] >= 2 && order.some((w) => used[w] < 2)) continue;
                const q = ask(i, way);
                if (q) { used[way] += 1; rounds[r].push({ ...q, word: i }); break; }
            }
        });
    }
    // Each round in its own order; never one way twice running.
    const out = [];
    for (const [r, list] of rounds.entries()) {
        const left = shuffle(list, seeded(`${key}:mw:order:${r}`));
        while (left.length) {
            const prev = out.at(-1);
            let k = left.findIndex((q) => q.way !== prev?.way && q.word !== prev?.word);
            if (k === -1) k = left.findIndex((q) => q.way !== prev?.way);
            out.push(...left.splice(k === -1 ? 0 : k, 1));
        }
    }
    // Any one way still twice running (the end of a round): swapped with another that fits both places.
    const fits = (list, i) => (i <= 0 || list[i].way !== list[i - 1].way) && (i >= list.length - 1 || list[i].way !== list[i + 1].way);
    for (let i = 1; i < out.length; i++) {
        if (out[i].way !== out[i - 1].way) continue;
        for (let j = 0; j < out.length; j++) {
            if (j === i || j === i - 1) continue;
            [out[i], out[j]] = [out[j], out[i]];
            if (fits(out, i) && fits(out, j)) break;
            [out[i], out[j]] = [out[j], out[i]];
        }
    }
    return out.map(({ word, way, ...q }) => q);
};

// Without what its unit asked before it (`notAsk`, 2026-11-18: no question twice in a unit).
const quizBuilt = (lesson) => {
    const qs = quizDrawn(lesson);
    return lesson?.notAsk?.size ? qs.filter((q) => !lesson.notAsk.has(questionKey(q))) : qs;
};
const quizDrawn = (lesson) => {
    if (lesson.module !== 'vocabulary') return lesson.quiz || [];
    // A level's word review asks ten of its words; its listening review, eight, by sound.
    const seed = idOf(lesson._id);
    if (lesson.review === 'words') return reviewQuiz(lesson.words, seed, 10, 'review');
    // A unit's "More words" (more.js, 2026-11-14): each new word asked twice, two ways.
    if (lesson.review === 'more') return moreWordsQuiz(lesson);
    if (lesson.review === 'listen') return reviewQuiz(lesson.words, seed, 8, 'hear');
    // A unit's Listening and its review ask each word in a way its lessons before did not (vocabQuiz.js, 2026-10-24);
    // the review also asks two words of the unit before and the unit's sentences (reviews.js).
    if (lesson.review === 'hear') return hearQuiz(lesson.words, seed);
    // A Letters lesson (alphabet.js, 2026-10-31): how a letter sounds, which letter makes a sound, a letter heard.
    if (lesson.review === 'letters') return alphabet.quizOf(lesson, seed);
    // The letters test (2026-11-12): 15 letters, each typed on the language's keyboard.
    if (lesson.review === 'lettersExam') return alphabet.examOf(lesson, seed);
    // A section's assessment (2026-10-29): 20 questions — its words, its grammar and its sentences (a course with
    // no grammar: words and sentences, ten each).
    if (lesson.review === 'assessment') return testOf(lesson, seed, 20);
    // A section's entry test (2026-10-31): ten on the section before it, ten on its own, each marked by its half.
    if (lesson.review === 'entry') return (lesson.entry?.halves || []).flatMap((h, k) => testOf(h, `${seed}:${h.level}`, 10).map((q) => ({ ...q, id: `h${k}~${q.id}` })));
    if (lesson.review === 'unit') {
        // Each unit its own ways, the unit before's words a way not asked before, and all in a mixed order (2026-11-14,
        // the user: "don't repeat the questions in every unit, ask different ones").
        const turn = ((Number(lesson.order) || 1) - 1) * parts.PARTS.length + (parts.partOf(lesson) - 1);
        const used = [];
        return shuffle([
            ...unitQuiz(lesson.words, seed, turn, used),
            ...beforeQuiz(lesson.earlier || [], `${seed}:before`, 2, turn - 1, used).map((q) => ({ ...q, id: `before~${q.id}` })),
            ...(lesson.sentences || []).map((s, k) => sentenceQuestion(s, k, lesson.pool || [], seed)).filter(Boolean)
        ], seeded(`${seed}:order`));
    }
    return lessonQuiz(lesson.words, idOf(lesson._id));
};

/**
 * A translation's word bank, as the page offers it (tap the words in order):
 * the model translation's words with a few from the lesson's other answers
 * mixed in, shuffled the same way every time. None for a passage, or a model
 * too long to build from tiles — those are typed.
 */
const bankWords = (text) => String(text || '').replace(/[.,!?;:"“”„«»()¿¡،؟۔।—–]/g, ' ').split(/\s+/).filter(Boolean);
const tilesOf = (x) => (x.tiles?.length ? x.tiles : bankWords(x.model));
const bankFor = (item, lesson) => {
    if (item.open || item.typed) return null;
    const words = tilesOf(item);
    if (!words.length || words.length > 14) return null;
    const lower = new Set(words.map((w) => w.toLowerCase()));
    // Extra tiles from the lesson's other answers in the same direction (a review mixes both, in two languages).
    const way = item.direction || lesson.direction;
    const all = [...(lesson.items || []), ...(lesson.quiz || [])].filter((x) => x.id !== item.id && !x.open);
    let others = [...new Set(all.filter((x) => (x.direction || lesson.direction) === way).flatMap(tilesOf))].filter((w) => !lower.has(w.toLowerCase()));
    // The only one its way in the lesson (2026-11-04, a short sentence to read in a lesson to write): extra tiles from the
    // other sentences' own words, which are in the language this one is answered in.
    if (others.length < 2) others = [...new Set([...others, ...all.filter((x) => (x.direction || lesson.direction) !== way).flatMap((x) => bankWords(x.source))])].filter((w) => !lower.has(w.toLowerCase()));
    const seed = `${idOf(lesson._id)}:${item.id}:bank`;
    const extra = shuffle(others, seeded(seed)).slice(0, Math.min(4, Math.max(2, Math.ceil(words.length / 2))));
    return shuffle([...words, ...extra], seeded(`${seed}:mix`));
};

/** The course's language, when its words and sentences have their sound in English letters (content/sounds). */
const soundsIn = (lesson) => (lesson.course && SOUND_CODES.includes(lesson.target) ? lesson.target : null);
/** A word of the language learnt quoted in a question — What does "食べ物、食事" mean? — with how it sounds. */
const QUOTED = /["“”„«»「」『』]([^"“”„«»「」『』]+)["“”„«»「」『』]/g;
const promptSayOf = (code, prompt) => {
    for (const m of String(prompt || '').matchAll(QUOTED)) {
        const text = m[1].trim(), say = sayOf(code, text);
        if (say) return { text, say, locale: courseInfo(code).locale };
    }
    return null;
};
/**
 * A question in the language learnt `code` (2026-10-27): its choices with how each sounds, and the word it
 * asks about, to hear and read in English letters (its meaning is the answer, so it is not given).
 */
const withSays = (code, q) => {
    if (!code || !SOUND_CODES.includes(code)) return q;
    const says = saysFor(code, q.options), promptSay = promptSayOf(code, q.prompt);
    return says || promptSay ? { ...q, ...(says ? { says } : {}), ...(promptSay ? { promptSay } : {}) } : q;
};
/** A checked answer in the language learnt, with how it sounds (2026-10-27). */
const withAnswerSay = (lesson, out) => {
    const code = soundsIn(lesson), say = code && out?.answer ? sayOf(code, out.answer) : null;
    return say ? { ...out, answerSay: say } : out;
};

const publicLesson = (lesson, entry, config) => {
    const seed = idOf(lesson._id);
    // How the language learnt sounds, in English letters (2026-10-27): a quiz's choices; a sentence to read,
    // or the word tiles to build one from.
    const sounds = soundsIn(lesson);
    const said = (it, bank) => {
        // A sentence to read — in another course the language learnt, in the English course the student's own — word by
        // word with two or three English meanings each, shown when a word is tapped (2026-11-06, as Duolingo's hints).
        const read = (it.direction || lesson.direction) === (lesson.course ? 'en-kn' : 'kn-en');
        // A word on its own (a quiz's unit words, 2026-11-05): its English is its meaning.
        const en = it.kind === 'word' ? (lesson.course ? it.en : [it.model, ...(it.accepted || [])].join('/')) : null;
        // An English sentence to write in the student's language: its words with theirs (2026-11-06, the user: "do both").
        const english = !lesson.course && (it.direction || lesson.direction) === 'en-kn';
        const hints = read ? hintsFor(lesson.course ? lesson.target : lesson.language || 'kn', it.source, en)
            : english ? englishHintsFor(lesson.language || 'kn', it.source, it.kind === 'word' ? { word: [it.model, ...(it.accepted || [])] } : { answer: it.model }) : null;
        // Tiles in the language learnt (a sentence built from them: 'kn-en' served), each with its meaning in English — or,
        // English learnt, in the student's language (2026-11-06, the user: "they answer in the language they learn: a word
        // tapped, its meaning").
        const who = { learnt: lesson.course ? lesson.target : 'en', helper: lesson.language || 'kn' };
        const meanings = (it.direction || lesson.direction) === 'kn-en' && bank?.length
            ? tileMeanings(who, bank, (t) => ({ en: lesson.course ? it.en : null, sentence: it.source, say: sounds ? tileSay(sounds, t) : null })) : null;
        const tiles = meanings ? { bankMeanings: meanings, meaningLang: lesson.course ? 'en' : who.helper } : {};
        // Hindi and Kannada have no sounds, but their sentences to read carry the English too, shown when tapped
        // (2026-11-02: "the users not able to understand that language — for all languages").
        if (!sounds) return { ...(lesson.course && read && it.en ? { sourceEn: it.en } : {}), ...(hints ? { sourceHints: hints } : {}), ...tiles };
        // A sentence to read also carries its English, whole and word by word, shown when tapped, as Duolingo's hints are.
        const out = read ? { sourceSay: sayOf(sounds, it.source), sourceEn: it.en, sourceHints: hints } : { bankSays: saysFor(sounds, bank, tileSay) };
        return { ...Object.fromEntries(Object.entries(out).filter(([, v]) => v)), ...tiles };
    };
    const out = {
        id: seed, version: versionOf(lesson), module: lesson.module, moduleLabel: MODULE_LABEL[lesson.module], level: lesson.level, order: lesson.order,
        title: lesson.title, summary: lesson.summary, direction: lesson.direction || null, learn: lesson.learn || {},
        language: lesson.language || 'kn', languageName: lesson.languageName || 'Kannada', ...(lesson.languageFallback ? { languageFallback: lesson.languageFallback } : {}),
        ...(lesson.course ? { course: lesson.course, target: lesson.target, targetName: lesson.targetName, targetLocale: lesson.targetLocale } : {}),
        passingScore: passMarkOf(lesson, config),
        progress: entry ? { status: entry.status, step: entry.step, bestScore: entry.bestScore, lastScore: entry.lastScore, attempts: entry.attempts } : { status: 'new', step: 'learn', bestScore: null, attempts: 0 }
    };
    // A listening review's and an assessment's words are asked, not shown first.
    // Each word with its picture, where it has one (2026-11-06, content/pictures.js).
    if (lesson.module === 'vocabulary') out.words = ['listen', 'assessment'].includes(lesson.review) ? [] : (lesson.words || []).map((w) => { const pic = w.pic || pictureOf(w.en || w.word); return pic ? { ...w, pic } : w; });
    if (lesson.review) out.review = lesson.review;
    // A Letters lesson of two consonants with their vowel signs (alphabet.js, 2026-11-13): its cards and matches by twins.
    if (lesson.twins) out.twins = true;
    // A few of the unit's words, to warm up on with matching pairs (units.js).
    if (lesson.warmup?.length) out.warmup = lesson.warmup;
    // The lesson's fill-in answers, for one with nothing else to choose from (fillChoices.js).
    const fillAnswers = [...(lesson.practice || []), ...(lesson.quiz || [])].filter((q) => q?.type === 'fill').map((q) => q.answer);
    if (lesson.module === 'grammar') out.practice = (lesson.practice || []).map((q) => publicQuestion(q, seed, fillAnswers));
    // Sentences to fill in with tiles (2026-11-05, blanks.js).
    if (lesson.blanks?.length) out.blanks = lesson.blanks.map((q) => publicQuestion(q, seed));
    if (lesson.hears?.length) out.hears = lesson.hears.map((q) => publicQuestion(q, seed));
    if (lesson.chats?.length) out.chats = lesson.chats.map((q) => publicQuestion(q, seed));
    // Choose the picture (2026-11-13): asked in the practice.
    if (lesson.sees?.length) out.sees = lesson.sees.map((q) => publicQuestion(q, seed));
    if (lesson.pictures?.length) out.pictures = lesson.pictures.map((q) => publicQuestion(q, seed));
    if (lesson.sayits?.length) out.sayits = lesson.sayits.map(({ id, type, say, sayLang }) => ({ id, type, say, sayLang }));
    // An Advanced article's writing is in its own lesson, in the Writing track (2026-10-29).
    if (lesson.module === 'reading' && !(isTracked(lesson.level) && !lesson.review)) {
        out.writing = (lesson.writing || []).map((t) => ({ id: t.id, type: t.type, prompt: t.prompt, ...(t.promptEn ? { promptEn: t.promptEn } : {}), minWords: t.minWords || 0, mustInclude: t.mustInclude || [], ...writeChecklistOf(t, lesson.course ? 'en' : lesson.language), ...(t.words ? { words: tiles(t.words, t.answer, `${seed}:${t.id}`) } : {}),
            // Taught first (2026-11-16, writeGuide.js): a few questions on this task, asked before it is written.
            ...(writeGuide.teaches(lesson, t) ? { asks: writeGuide.publicAsks(t, lesson.language || 'en', seed) } : {}) }));
        // …and before them, how an email, a letter or a paragraph is written: once a lesson for each kind it asks.
        const kinds = [...new Set((lesson.writing || []).filter((t) => writeGuide.teaches(lesson, t)).map((t) => t.type))];
        // Each with its unit's own example (2026-11-19: not the same paragraph in every unit), by its first task of that kind.
        if (kinds.length) out.writeGuides = Object.fromEntries(kinds.map((k) => [k, writeGuide.guideOf(k, lesson.language || 'en', (lesson.writing || []).find((t) => t.type === k))]));
    }
    // The checklist ticks itself from what is said (2026-10-28): the checks, for the page to run as the student speaks.
    if (lesson.module === 'speaking') out.speaking = { ...(lesson.speaking || {}), checks: speakChecks.checksFor(lesson), need: speakChecks.needed((lesson.speaking?.checklist || []).length), must: speakChecks.mustOf(lesson) };
    // Speak on a topic (talks.js): the task; its sample answer comes with the corrections.
    if (lesson.talk) out.talk = { ...lesson.talk, sample: undefined };
    // A picture story (comics.js, 2026-10-31): its panels, drawn by the app.
    if (lesson.comic) out.comic = lesson.comic;
    // A review's items each carry their own direction (it mixes both).
    const way = (it) => (it.direction ? { direction: it.direction } : {});
    if (lesson.module === 'translation') out.items = (lesson.items || []).map((it) => { const bank = bankFor(it, lesson); return { id: it.id, kind: it.kind, topic: it.topic, source: it.source, open: !!it.open, bank, ...way(it), ...said(it, bank) }; });
    out.quiz = lesson.module === 'translation'
        ? [...(lesson.quiz || []).map((it) => { const bank = bankFor(it, lesson); return { id: it.id, kind: it.kind, topic: it.topic, source: it.source, type: 'translation', bank, ...way(it), ...said(it, bank) }; }),
            ...movedOf(lesson).map((q) => withSays(sounds, publicQuestion(q, seed)))]
        : quizOf(lesson).map((q) => withSays(sounds, publicQuestion(q, seed, fillAnswers)));
    // Every word card with its meaning, shown when it is tapped (2026-11-19, the user, of "Tap what you hear" cards:
    // "where is the meaning of this card word"): a sentence heard, words put in order, a jumbled sentence to write — in
    // the student's language, English learnt; else in English. (A translation's and a blank's cards had theirs.)
    const who = { learnt: lesson.course ? lesson.target : 'en', helper: lesson.language || 'kn' };
    const meaningLang = lesson.course ? 'en' : who.helper;
    const withCards = (q) => {
        if (!q?.words?.length || q.wordMeanings || !['hear', 'rearrange', 'jumbled'].includes(q.type)) return q;
        const m = tileMeanings(who, q.words);
        return m ? { ...q, wordMeanings: m, meaningLang } : q;
    };
    for (const k of ['quiz', 'practice', 'hears', 'writing']) if (Array.isArray(out[k])) out[k] = out[k].map(withCards);
    return out;
};

/* ── Saving what happened ─────────────────────────────────────────────── */

const touchLesson = (progress, lesson, patch = {}) => {
    let e = lessonEntry(progress, lesson._id);
    if (!e) { progress.lessons.push({ lessonId: lesson._id, module: lesson.module, level: lesson.level }); e = progress.lessons[progress.lessons.length - 1]; }
    const STEPS = ['learn', 'practice', 'quiz', 'done'];
    // A lesson's step only moves forward, except back to the quiz for a retry.
    if (patch.step && (STEPS.indexOf(patch.step) > STEPS.indexOf(e.step) || patch.force)) e.step = patch.step;
    e.updatedAt = new Date();
    progress.lastLessonId = lesson._id;
    progress.lastActiveAt = new Date();
    return e;
};

/** Keep a wrong answer for revision, or clear it once answered right. */
const noteMistake = (progress, { lesson, section, qid, kind = 'question', prompt = '', given = '', correct }) => {
    const same = (m) => !m.resolvedAt && m.section === section && m.qid === qid && idOf(m.lessonId) === idOf(lesson?._id);
    const open = progress.mistakes.find(same);
    if (correct) { if (open) open.resolvedAt = new Date(); return; }
    if (open) { open.count += 1; open.given = String(given).slice(0, 500); open.lastAt = new Date(); return; }
    progress.mistakes.push({ lessonId: lesson?._id, section, qid, kind, module: lesson?.module, level: lesson?.level, prompt: String(prompt).slice(0, 300), given: String(given).slice(0, 500) });
    // Keep the list to the most recent few hundred.
    if (progress.mistakes.length > 400) progress.mistakes.splice(0, progress.mistakes.length - 400);
};

/**
 * The student's open mistakes in the course they are on (asked 2026-10-24: a
 * student learning Hindi was asked their English mistakes). A mistake's
 * course is its lesson's; the others wait for when they are back in theirs.
 */
const openMistakes = async (progress) => {
    const open = progress.mistakes.filter((m) => !m.resolvedAt);
    const ids = [...new Set(open.map((m) => idOf(m.lessonId)).filter((id) => mongoose.isValidObjectId(id)))];
    const course = courseOf(progress);
    const mine = new Set((await LinguisticLesson.find({ _id: { $in: ids } }).select('course').lean()).filter((l) => (l.course || 'en') === course).map((l) => idOf(l._id)));
    return open.filter((m) => mine.has(idOf(m.lessonId)));
};

const saveAttempt = (userId, lesson, kind, { score = 0, total = 0, passed = false, detail } = {}) => LinguisticAttempt.create({
    userId, lessonId: lesson?._id || null, module: lesson?.module || '', level: lesson?.level || '', kind,
    score, total, percent: total ? Math.round((score / total) * 100) : 0, passed, detail, day: dayKey()
});

const pay = async (userId, type, refId, meta = {}) => {
    const r = await safeRecordActivity({ userId, type, refId, meta });
    // Each XP with what it was for (2026-11-06, the user: "what is that 51?"): the result shows the parts of its total.
    r.events = (r.events || []).map((e) => (e.kind === 'xp' ? { ...e, source: type } : e));
    return { events: r.events || [], xp: r.duplicate ? 0 : (r.events || []).find((e) => e.kind === 'xp')?.amount || 0, again: !!r.duplicate };
};

/* ── Levels and certificates ──────────────────────────────────────────── */

// The number before 2026-11-11 (YATI-ENG-B-<card>): kept as a fallback, and still checked on the verify page.
const certificateNumber = (user, level, course = 'en') => `YATI-${course === 'en' ? 'ENG' : course.toUpperCase()}-${level[0].toUpperCase()}-${String(user.cardNumber || idOf(user._id).slice(-8)).toUpperCase()}`;
/*
 * In the student's one series of certificates since 2026-11-11 (the user: "every certificate id starts from the
 * YATI card number, then the series"): YATI<card>-001, -002… with their course and competition certificates
 * (services/certificateNumbers.js). A certificate earned before then, with the older number, takes the next
 * numbers the first time it is shown; numbers already given never change.
 */
const certificateNumbers = () => require('../services/certificateNumbers');
const seriesNumber = async (userId, cert) => {
    const { numbersFor, lingoKey } = certificateNumbers();
    const key = lingoKey(cert);
    return (await numbersFor(userId, [{ key, added: cert.issuedAt || new Date() }]))[key] || null;
};
const numberCertificates = async (userId, progress) => {
    const { numbersFor, lingoKey, FORMAT } = certificateNumbers();
    const old = (progress?.certificates || []).filter((c) => !FORMAT.test(String(c.number || '')));
    if (!old.length) return progress;
    const numbers = await numbersFor(userId, old.map((c) => ({ key: lingoKey(c), added: c.issuedAt })));
    let changed = false;
    for (const c of old) { const n = numbers[lingoKey(c)]; if (n) { c.number = n; changed = true; } }
    if (changed) { progress.markModified('certificates'); await progress.save(); }
    return progress;
};

/*
 * Two certificates only (2026-11-18, the user: "only two certificates, Beginner and Advanced; don't give any other in
 * language learning"): Beginner once Sections 1–3 are finished, Advanced once Sections 4–10 are — each section of the
 * part that has lessons in the course. Kept under the level 'beginner' / 'advanced'; one earned before stays as it was.
 */
const CERT_PARTS = { beginner: ['beginner', 'elementary', 'intermediate'], advanced: ['advanced', 'professional', 'everyday', 'services', 'workplace', 'opinions', 'society'] };
const partOf = (level) => Object.keys(CERT_PARTS).find((k) => CERT_PARTS[k].includes(level)) || null;
/** A part's sections with lessons in the course (`lessons`). */
const partLevels = (part, lessons) => CERT_PARTS[part].filter((l) => lessons.some((x) => x.level === l));
/** A part's certificate, earned and not hidden: { number, issuedAt }, or null. */
const partCert = (progress, part) => {
    const c = progress.certificates.find((x) => x.level === part && inCourse(x, courseOf(progress)));
    return c && !c.hiddenAt ? { number: c.number, issuedAt: c.issuedAt } : null;
};
/** On the last section of a part: its certificate's place — { part, label, complete, certificate } — else null. */
const certAt = (progress, lessons, level, complete) => {
    const part = partOf(level), ls = part ? partLevels(part, lessons) : [];
    if (!ls.length || ls[ls.length - 1] !== level) return null;
    return { part, label: LEVEL_LABEL[part], sections: ls.map((l) => LEVELS.indexOf(l) + 1), complete: ls.every(complete), certificate: partCert(progress, part) };
};

/**
 * After a lesson is passed: is its level now complete, and does it earn the
 * certificate? Every lesson of the level done, and the average best score at
 * or above the configured minimum. A level done below the average is marked
 * done (the next level opens) and earns the certificate once retakes bring
 * the average up.
 */
const checkLevel = async (user, progress, level, lessons, config) => {
    const at = lessons.filter((l) => l.level === level);
    if (!at.length || !at.every((l) => isDone(progress, l._id))) return { events: [], certificate: null };
    // (A lesson counted as done for them, added behind them, has no score: left out.)
    const scored = at.filter((l) => !lessonEntry(progress, l._id)?.carried);
    const scores = (scored.length ? scored : at).map((l) => lessonEntry(progress, l._id)?.bestScore || 0);
    const average = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
    const course = courseOf(progress);
    if (!progress.levelsCompleted.some((x) => x.level === level && inCourse(x, course))) progress.levelsCompleted.push({ level, completedAt: new Date(), average, course });
    if (average < config.certificateMinAverage) return { events: [], certificate: null, average };
    // The section's XP, as before (once: the same activity again is not paid).
    const { events } = await pay(user._id, 'linguistic_level', course === 'en' ? `level:${level}` : `level:${course}:${level}`, { level, course });
    // The certificate: only when this finishes its part (Beginner, Advanced), with the part's average high enough.
    const part = partOf(level);
    if (!part || progress.certificates.some((c) => c.level === part && inCourse(c, course))) return { events, certificate: null, average };
    const levels = partLevels(part, lessons);
    const finished = (l) => l === level || progress.levelsCompleted.some((x) => x.level === l && inCourse(x, course));
    if (!levels.every(finished)) return { events, certificate: null, average };
    // Each section's average by its lessons: its best scores, or the average it was finished with.
    const parts = levels.map((l) => {
        const xs = lessons.filter((x) => x.level === l);
        const live = xs.every((x) => isDone(progress, x._id));
        const own = xs.filter((x) => !lessonEntry(progress, x._id)?.carried);
        const a = live ? (own.length ? own.reduce((n, x) => n + (lessonEntry(progress, x._id)?.bestScore || 0), 0) / own.length : 100) : progress.levelsCompleted.find((x) => x.level === l && inCourse(x, course))?.average || 0;
        return [a, xs.length];
    });
    const partAverage = Math.round(parts.reduce((n, [a, k]) => n + a * k, 0) / Math.max(1, parts.reduce((n, [, k]) => n + k, 0)));
    if (partAverage < config.certificateMinAverage) return { events, certificate: null, average };
    const certificate = { level: part, number: '', issuedAt: new Date(), average: partAverage, course };
    certificate.number = (await seriesNumber(user._id, certificate).catch(() => null)) || certificateNumber(user, part, course);
    progress.certificates.push(certificate);
    return { events, certificate, average };
};

/* ── Grading ──────────────────────────────────────────────────────────── */

const findQuestion = (lesson, section, id) => {
    if (section === 'practice') return (lesson.practice || []).find((q) => q.id === id);
    // A vocabulary quiz as it was asked (a review's ways, its sentences, the words before it), else rebuilt from its id.
    const asked = () => quizOf(lesson).find((q) => q.id === id) || questionById(lesson.words || [], id, idOf(lesson._id));
    if (section === 'quiz') return lesson.module === 'vocabulary' ? asked() : (lesson.quiz || []).find((q) => q.id === id) || movedOf(lesson).find((q) => q.id === id);
    if (section === 'items') return (lesson.items || []).find((q) => q.id === id);
    if (section === 'vocab') return asked();
    if (section === 'spell') return questionById(lesson.words || [], id, idOf(lesson._id));
    if (section === 'blanks') return (lesson.blanks || []).find((q) => q.id === id);
    if (section === 'hear') return (lesson.hears || []).find((q) => q.id === id);
    if (section === 'chat') return (lesson.chats || []).find((q) => q.id === id);
    if (section === 'picture') return (lesson.pictures || []).find((q) => q.id === id);
    if (section === 'letters') return (lesson.spells || []).find((q) => q.id === id);
    if (section === 'see') return (lesson.sees || []).find((q) => q.id === id);
    // A question on a writing task, before it is written (2026-11-16).
    if (section === 'writeguide') return writeGuide.findAsk(lesson, id);
    return null;
};

/**
 * One answer judged, with what the student is shown afterwards — its explanation in the student's language in the
 * English course (2026-11-21, testing Kannada and Hindi: a translation's, the letters' and an assessment's were still
 * English — their questions are made after the lesson's own are put into the student's language).
 */
const judge = (lesson, q, given, section) => {
    const out = judgeRaw(lesson, q, given, section);
    return out?.explanation && !lesson?.course && lesson?.language ? { ...out, explanation: require('./explain').sayIn(lesson.language, out.explanation) } : out;
};
const judgeRaw = (lesson, q, given, section) => {
    // A sentence filled in with tiles (blanks.js): each blank its own word, in order.
    // Tap what you hear: the words in the order heard (hears.js).
    if (q.type === 'hear') return { correct: require('./hears').heardRight(q, given), answer: q.model, explanation: '' };
    // Complete the conversation: the reply chosen (chats.js); after, the right one's meaning.
    if (q.type === 'chat') return { correct: require('./chats').chatRight(q, given), answer: q.model, explanation: q.optionMeanings?.[q.answer] || '' };
    // Which of these is …: the card chosen (pictureAsk.js).
    if (q.type === 'picture') return { correct: require('./pictureAsk').pictureRight(q, given), answer: q.model, explanation: q.explanation || '' };
    // Spell the word: the letters in the order tapped.
    if (q.type === 'letters') return { correct: require('./pictureAsk').spellRight(q, given), answer: q.model, explanation: q.explanation || '' };
    // Choose the picture: the card chosen, by its meaning.
    if (q.type === 'seeword') return { correct: require('./pictureAsk').seeRight(q, given), answer: q.model, explanation: q.explanation || '' };
    if (q.type === 'blanks') {
        const got = String(given || '').trim().split(/\s+/).filter(Boolean);
        const same = (a, b) => normalize(a, lesson.target || 'en') === normalize(b, lesson.target || 'en');
        const correct = got.length === q.answers.length && got.every((w, k) => same(w, q.answers[k]));
        return { correct, answer: q.model, explanation: q.hint || '' };
    }
    // A choice in a translation lesson's quiz (its unit's words, made up to ten since 2026-11-16): the one chosen, not a translation.
    if (q.type === 'mcq') {
        const g = gradeQuestion(q, given);
        return { correct: g.correct, near: g.near, answer: q.answer, explanation: q.explanation || '' };
    }
    if (lesson.module === 'translation' && (section === 'items' || section === 'quiz')) {
        const dir = q.direction || lesson.direction, language = lesson.language || 'kn', target = lesson.target || 'en';
        // Typed in the language's own letters or in English letters, both right (2026-10-29): its sound in English
        // letters, and for Japanese its kana, are answers too; a Japanese answer typed in katakana is read as hiragana.
        const writtenIn = dir === 'kn-en' ? target : language;
        const also = spellingsOf(writtenIn, q);
        const ref = also.length ? { ...q, accepted: [...(q.accepted || []), ...also] } : q;
        let t = checkTranslation(ref, given, dir, language, target);
        if (!t.correct && writtenIn === 'ja' && hasKatakana(given)) {
            const kana = checkTranslation(ref, toHiragana(given), dir, language, target);
            if (kana.correct) t = kana;
        }
        // Built from its tiles (every word one of them): a wrong tile is a wrong word, not a slip of the keys, so only the
        // answer itself (or one accepted) is right — never "close" (2026-11-04, the user: "…as soon as position" marked
        // "Correct — mind the small differences"). A typed answer keeps its allowance for a small slip.
        const bank = t.correct && t.verdict === 'close' ? bankFor(q, lesson) : null;
        if (bank) {
            const tiles = new Set(bank.map((w) => w.toLowerCase()));
            if (bankWords(given).every((w) => tiles.has(w.toLowerCase()))) t = { ...t, correct: false, verdict: 'almost' };
        }
        return { correct: t.correct, verdict: t.verdict, closeness: t.closeness, diff: t.diff, closest: t.closest, answer: q.model, accepted: q.accepted || [], explanation: q.explanation || '', ...(t.accents ? { accents: true } : {}) };
    }
    const g = gradeQuestion(q, given);
    return { correct: g.correct, near: g.near, answer: q.answer, explanation: q.explanation || '' };
};

/** Practice: one question checked at once, with the answer and why. */
const checkPractice = async (user, lesson, section, id, given) => {
    const q = findQuestion(lesson, section, id);
    if (!q) return null;
    const out = judge(lesson, q, given, section);
    const progress = await progressOf(user._id);
    touchLesson(progress, lesson, { step: 'practice' });
    let events = [];
    let submission = null, grammar = null;
    if (out.verdict === 'review') {
        // A passage: never marked wrong by the machine, and not sent to a teacher (2026-10-26). Written in
        // English (an English course, into English), its grammar is corrected here, sentence by sentence.
        if (!lesson.course && (q.direction || lesson.direction) === 'kn-en') grammar = grammarOf(given);
        submission = await submit(user, lesson, { taskId: q.id, kind: 'translation', taskType: 'paragraph translation', prompt: q.source, answer: given, model: q.model, autoFeedback: [], sentences: grammar?.sentences }, 'checked');
    } else if (section !== 'writeguide') {
        // (Not a question on how to write a task, 2026-11-16: it is asked again before the task, not in the mistakes.)
        noteMistake(progress, { lesson, section, qid: q.id, kind: ['blanks', 'hear', 'chat', 'picture', 'letters', 'see'].includes(section) ? 'question' : lesson.module === 'translation' ? 'translation' : section === 'spell' ? 'word' : 'question', prompt: q.source || q.prompt, given, correct: out.correct });
        // No XP for a practice translation any more (2026-12-18, the user, of +44 and +54: "give round figures, 40 or 50,
        // the user is confused by that"): a lesson's XP is for finishing it, and more for a perfect score — no odd 2s.
    }
    await progress.save();
    await saveAttempt(user._id, lesson, 'check', { score: out.correct ? 1 : 0, total: 1, passed: !!out.correct, detail: { section, id: q.id, given: String(given).slice(0, 1500), correct: out.correct, verdict: out.verdict } });
    return { ...out, ...(grammar ? { ...localizeFeedback(languageOf(progress), grammar), ok: grammar.clean === grammar.total } : {}), events, submission: submission ? { id: idOf(submission._id), status: submission.status } : null };
};

/**
 * One quiz answer checked as it is given, for the feedback after each
 * question. Nothing is saved: the quiz counts when it is submitted
 * (submitQuiz), which judges every answer again.
 */
/**
 * A lesson's version: when it was last saved (an administrator's edit, a story replaced by seed.js). The page sends the
 * version it opened with each answer; another means the lesson changed while it was open (2026-11-27, the user's screen:
 * "Every Drop Counts" asked, marked against "The Puppy in the Rain" that replaced it) — the page opens it again, fresh,
 * rather than marking an old question against a new answer. No version sent (an older page): checked as before.
 */
const versionOf = (lesson) => (lesson?.updatedAt ? String(new Date(lesson.updatedAt).getTime()) : '');
const changedSince = (lesson, version) => !!version && !!versionOf(lesson) && String(version) !== versionOf(lesson);

const checkQuizAnswer = (lesson, id, given) => {
    const q = findQuestion(lesson, 'quiz', id);
    return q ? judge(lesson, q, given, 'quiz') : null;
};

/**
 * The quiz: every answer judged; at or above the passing score the lesson is
 * done. Returns the score, each answer with its correct one and explanation,
 * the next lesson, and the reward events.
 */
const submitQuiz = async (user, lesson, answers = {}) => {
    const config = await getConfig();
    // A writing lesson (Advanced's Writing track, 2026-10-29): done when every task has been written.
    // And a unit's new writing lesson (more.js, 2026-11-14).
    if (lesson.review === 'write' || require('./more').moreKind(lesson) === 'write') return finishWriting(user, lesson, config);
    const qs = quizOf(lesson);
    const results = qs.map((q) => {
        const given = String(answers?.[q.id] ?? '').slice(0, 1500);
        return { id: q.id, type: q.type, prompt: q.source || (['picture', 'chat', 'letters'].includes(q.type) ? q.ask : q.prompt), given, ...judge(lesson, q, given, 'quiz') };
    });
    const score = results.filter((r) => r.correct).length;
    const total = results.length;
    const percent = total ? Math.round((score / total) * 100) : 0;
    // An entry test (2026-10-31): half of each half right — knowing only the section before is not enough.
    const halves = lesson.review === 'entry' ? (lesson.entry?.halves || []).map((h, k) => { const mine = results.filter((r) => r.id.startsWith(`h${k}~`)); return { level: h.level, percent: mine.length ? Math.round((mine.filter((r) => r.correct).length / mine.length) * 100) : 0 }; }) : null;
    const passed = movesOnAnyScore(user) || (halves ? halves.length > 0 && halves.every((h) => h.percent >= passMarkOf(lesson, config)) : percent >= passMarkOf(lesson, config));

    const progress = await progressOf(user._id);
    const wasDone = isDone(progress, lesson._id);
    const e = touchLesson(progress, lesson, { step: passed ? 'done' : 'quiz' });
    e.attempts += 1;
    e.lastScore = percent;
    e.bestScore = Math.max(e.bestScore ?? 0, percent);
    if (passed && e.status !== 'completed') { e.status = 'completed'; e.completedAt = new Date(); }
    for (const r of results) {
        // A question never reached (the lesson ended when the student ran out
        // of hearts) counts as wrong in the score, but is not kept as a mistake.
        if (!r.given.trim()) continue;
        // A question moved into the quiz (2026-11-12) is kept under its own kind: the mistakes practice asks it as itself.
        // One that made the quiz up to ten (2026-11-16, "top~…") is the quiz's own: found there, asked as itself.
        const top = String(r.id).startsWith('top~');
        const moved = MOVED_TYPES.includes(r.type) && !top;
        const section = moved ? r.type : lesson.module === 'vocabulary' ? 'vocab' : 'quiz';
        noteMistake(progress, { lesson, section, qid: r.id, kind: moved || top ? 'question' : lesson.module === 'translation' ? 'translation' : lesson.module === 'vocabulary' ? 'word' : 'question', prompt: r.prompt, given: r.given, correct: r.correct });
    }
    // An entry test's one try (2026-10-31): passed, its section opens; not, the student learns the one before from its start.
    const jumping = lesson.review === 'entry' && jumpOf(progress)?.status !== 'passed' && jumpOf(progress)?.status !== 'failed' ? { level: lesson.level } : null;
    // The section the student comes from (2026-11-14: not always the one just before — Daily life and Intermediate came
    // before Advanced): where they learn from when the test is not passed.
    const cameFrom = jumping ? currentLevel(await lessonsFor(progress), progress) : null;
    if (jumping) setJump(progress, { level: lesson.level, status: passed ? 'passed' : 'failed', percent, halves, at: new Date() });
    // Passed (2026-11-04): the plan set by itself is made again for the section opened — 60 days of Advanced, from today.
    if (jumping && passed && (!planOf(progress) || planOf(progress).auto)) await makePlan(progress, autoDaysOf(progress), { auto: true });
    // A unit's "Jump here?" test (2026-11-13): passed, the jump is done (the chain opens the unit); not, it can be tried again.
    const uj = unitJumpOf(progress);
    const unitJumping = uj && uj.status !== 'passed' && uj.review === idOf(lesson._id) ? uj : null;
    if (unitJumping) setUnitJump(progress, { ...uj, status: passed ? 'passed' : 'open', percent, at: new Date() });

    const { events, level, next, xpBefore } = await settle(user, progress, lesson, percent, passed, config);
    await saveAttempt(user._id, lesson, 'quiz', { score, total, passed, detail: results.map((r) => ({ id: r.id, given: r.given, correct: r.correct })) });
    return {
        score, total, percent, passed, passingScore: passMarkOf(lesson, config), firstPass: passed && !wasDone, bestScore: e.bestScore,
        ...(jumping ? { jump: { from: cameFrom || lesson.entry?.from, to: lesson.level, passed, halves } } : {}),
        ...(unitJumping ? { unitJump: { to: unitJumping.unit, passed } } : {}),
        results, next: next ? { id: idOf(next._id), title: next.title, level: next.level, module: next.module } : null,
        certificate: level.certificate ? { level: level.certificate.level, number: level.certificate.number } : null,
        events, xpBefore
    };
};

/** A writing lesson finished: every one of its tasks written (each kept as a 'writing' attempt). */
const finishWriting = async (user, lesson, config) => {
    const tasks = (lesson.writing || []).map((t) => t.id);
    const written = new Set((await LinguisticAttempt.find({ userId: user._id, lessonId: lesson._id, kind: 'writing' }).select('detail.taskId').lean()).map((a) => a.detail?.taskId));
    const done = tasks.filter((id) => written.has(id)).length;
    const passed = tasks.length > 0 && done === tasks.length;
    const percent = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
    const progress = await progressOf(user._id);
    const wasDone = isDone(progress, lesson._id);
    const e = touchLesson(progress, lesson, { step: passed ? 'done' : 'practice' });
    e.attempts += 1;
    e.lastScore = percent;
    e.bestScore = Math.max(e.bestScore ?? 0, percent);
    if (passed && e.status !== 'completed') { e.status = 'completed'; e.completedAt = new Date(); }
    const { events, level, next, xpBefore } = await settle(user, progress, lesson, percent, passed, config);
    return {
        score: done, total: tasks.length, percent, passed, passingScore: 100, firstPass: passed && !wasDone, bestScore: e.bestScore, results: [],
        next: next ? { id: idOf(next._id), title: next.title, level: next.level, module: next.module } : null,
        certificate: level.certificate ? { level: level.certificate.level, number: level.certificate.number } : null,
        events, xpBefore
    };
};

/**
 * After a lesson's result is on the progress record: its points (passed, and
 * a perfect score), the level checked, the progress saved, and the next
 * lesson along the path.
 */
const settle = async (user, progress, lesson, percent, passed, config) => {
    const events = [];
    const paid = passed ? await pay(user._id, 'linguistic_lesson', `lesson:${idOf(lesson._id)}`, { module: lesson.module, level: lesson.level }) : null;
    if (paid) events.push(...paid.events);
    if (percent === 100) events.push(...(await pay(user._id, 'linguistic_perfect', `perfect:${idOf(lesson._id)}`)).events);
    const lessons = await lessonsFor(progress);
    const level = passed ? await checkLevel(user, progress, lesson.level, lessons, config) : { events: [], certificate: null };
    events.push(...level.events);
    await progress.save();
    const { lessonOpen } = access(lessons, progress);
    // Passed again (2026-11-07, the user's "+0 XP"): its XP was given the first time — the result says so, with no XP card.
    return { events, level, next: passed ? nextOnPath(lessons, progress, lessonOpen, lesson) : null, xpBefore: !!paid?.again };
};

/**
 * Speak on a topic (talks.js): what the student said, corrected sentence by
 * sentence (talkCheck.js). Done with enough words and the share of sentences
 * with no mistake at the level's pass mark; otherwise they read the
 * corrections and speak again.
 */
const submitTalk = async (user, lesson, text) => {
    const config = await getConfig();
    const passing = config.passingScore[lesson.level];
    const checked = checkTalk(text, lesson.talk || {}, passing);
    // The card that moves on whatever the score still has to say enough (2026-12-19, the user, of four words said out of
    // seventy: "don't allow the next lesson — the answer must follow the condition given").
    const r = movesOnAnyScore(user) && !checked.short && checked.total > 0 ? { ...checked, passed: true } : checked;
    const progress = await progressOf(user._id);
    const wasDone = isDone(progress, lesson._id);
    const e = touchLesson(progress, lesson, { step: r.passed ? 'done' : 'quiz' });
    e.attempts += 1;
    e.lastScore = r.percent;
    e.bestScore = Math.max(e.bestScore ?? 0, r.percent);
    if (r.passed && e.status !== 'completed') { e.status = 'completed'; e.completedAt = new Date(); }
    const { events, level, next, xpBefore } = await settle(user, progress, lesson, r.percent, r.passed, config);
    await saveAttempt(user._id, lesson, 'speaking', { score: r.clean, total: r.total, passed: r.passed, detail: { talk: true, words: r.words, mistakes: r.sentences.flatMap((x) => x.mistakes.map((m) => ({ wrong: m.wrong, right: m.right }))).slice(0, 50) } });
    return {
        ...localizeFeedback(languageOf(progress), r), passingScore: passing, firstPass: r.passed && !wasDone, bestScore: e.bestScore, sample: lesson.talk?.sample || '',
        next: next ? { id: idOf(next._id), title: next.title, level: next.level, module: next.module } : null,
        certificate: level.certificate ? { level: level.certificate.level, number: level.certificate.number } : null,
        events, xpBefore
    };
};

/* ── Writing and speaking ─────────────────────────────────────────────── */

const submit = async (user, lesson, fields, status = 'pending') => {
    // An answer still waiting for review (or one checked here) is replaced; once reviewed, a new one starts.
    const open = await LinguisticSubmission.findOne({ userId: user._id, lessonId: lesson._id, taskId: fields.taskId, status });
    const data = { ...fields, status, answer: String(fields.answer).slice(0, 6000), module: lesson.module, level: lesson.level, organizationId: user.organizationId || null };
    if (open) { Object.assign(open, data); return open.save(); }
    return LinguisticSubmission.create({ userId: user._id, lessonId: lesson._id, ...data });
};

/** The grammar of a piece of written English, sentence by sentence (talkCheck.js `checkWritten`): each one corrected, with the reason. */
// A letter's or an email's layout, not a sentence (2026-11-18, the user's letter that could not go on: "To:", "The
// Principal,", "[College Name]," were each told to end with a full stop): its address lines, "Dear Sir,", "Yours
// faithfully,", the date, "Subject: …", a name — a line ending with a comma or a colon, one with a heading word and a
// colon, or a short one without a full stop.
const LAYOUT_HEAD = /^(to|from|date|subject|sub|ref|reference|respected|dear|yours|sincerely|regards|warm regards|best regards|kind regards|thank you|thanks|thanking you|with regards|place|name|class|roll no|cc|bcc)\b/i;
const layoutLine = (line) => {
    const l = String(line || '').trim();
    if (!l) return true;
    const n = wordCount(l);
    if (/^\[[^\]]*\][.,:]?$/.test(l)) return true;
    if (/[,:;]$/.test(l) && n <= 8) return true;
    if (LAYOUT_HEAD.test(l) && (/^[^.!?]*:/.test(l) || n <= 4)) return true;
    return n <= 5 && !/[.!?]["'”’)\]]*$/.test(l);
};
const grammarOf = (text, type = null) => {
    // A new line ends a sentence too (2026-10-27: two lines, one without its full stop, were read as one).
    const lines = plainOf(text).split(/\n+/);
    const kept = ['letter', 'email'].includes(type) ? lines.filter((line) => !layoutLine(line)) : lines;
    const sentences = kept.flatMap((line) => sentencesOf(line.replace(/\s+/g, ' ').trim())).map(checkWritten);
    return { sentences, clean: sentences.filter((s) => !s.mistakes.length).length, total: sentences.length };
};

const submitWriting = async (user, lesson, taskId, answer) => {
    const task = (lesson.writing || []).find((t) => t.id === taskId);
    if (!task) return null;
    const text = String(answer || '').trim();
    let result;
    if (task.type === 'jumbled') {
        const g = gradeQuestion({ type: 'rearrange', answer: task.answer, accepted: task.accepted }, text);
        result = { correct: g.correct, findings: [], model: task.model || task.answer };
    } else {
        const w = checkWriting(text, task);
        const g = grammarOf(text, task.type);
        // A spelling slip put right in the sentences: "no common spelling mistakes" would say otherwise.
        if (g.sentences.some((x) => x.mistakes.some((m) => /^Spelling:/.test(m.why)))) w.findings = w.findings.filter((f) => !/No common spelling mistakes/.test(f.text));
        if (task.type === 'sentence') result = { correct: w.ok && g.clean === g.total, findings: w.findings, model: task.model, words: w.words, ...g };
        else {
            // Checked here, its grammar corrected sentence by sentence, and not sent to a teacher (2026-10-26:
            // "don't send the answers; correct the grammar here"). Kept for the student's Writing tab.
            const sub = text ? await submit(user, lesson, { taskId, kind: 'writing', taskType: task.type, prompt: task.prompt, answer: text, model: task.model, autoFeedback: w.findings, sentences: g.sentences }, 'checked') : null;
            // `ok`: written with no mistake to put right (2026-10-27): otherwise the same task again, until it is.
            result = { correct: null, checked: true, ok: w.ok && g.clean === g.total, findings: w.findings, words: w.words, ...g, submission: sub ? { id: idOf(sub._id), status: sub.status } : null };
        }
    }
    const progress = await progressOf(user._id);
    touchLesson(progress, lesson, { step: 'practice' });
    await progress.save();
    await saveAttempt(user._id, lesson, 'writing', { score: result.correct ? 1 : 0, total: 1, passed: !!result.correct, detail: { taskId, type: task.type, words: result.words } });
    return localizeFeedback(languageOf(progress), result);
};

/**
 * A speaking task, answered by voice (2026-10-28: "don't give a tick option manually"): what the browser wrote
 * down as the student spoke, and for how long. Each point of the checklist is ticked here from what was said.
 */
const saveSpeaking = async (user, lesson, said = '', seconds = 0) => {
    const items = lesson.speaking?.checklist || [];
    const ticks = speakChecks.ticksFor(lesson, said, seconds);
    const ticked = ticks.filter(Boolean).length;
    const progress = await progressOf(user._id);
    touchLesson(progress, lesson, { step: 'practice' });
    await progress.save();
    await saveAttempt(user._id, lesson, 'speaking', { score: ticked, total: items.length, passed: ticked === items.length && items.length > 0, detail: { checklist: ticks, recorded: true, said: said.slice(0, 2000), seconds } });
    return { ticked, total: items.length, ticks, sample: lesson.speaking?.sample || '' };
};

/* ── Placement test ───────────────────────────────────────────────────── */

const BANDS = ['beginner', 'intermediate', 'advanced'];
/**
 * The level the scores point to. Beginner basics must hold up (4 of 5) for
 * anything higher; then 3 of the 5 intermediate questions place a student at
 * Intermediate, and 4 of 5 at both upper bands place them at Advanced.
 */
const placementLevel = (bands) => {
    const ok = (b, need) => (bands[b]?.score ?? 0) >= need;
    if (ok('advanced', 4) && ok('intermediate', 4) && ok('beginner', 4)) return 'advanced';
    if (ok('intermediate', 3) && ok('beginner', 4)) return 'intermediate';
    return 'beginner';
};

const placementPublic = (lang = 'kn') => placementQuestions.map((x) => localizePlacement(x, lang)).map((q) => ({ id: q.id, band: q.band, type: q.type, prompt: q.prompt, ...(q.promptEn ? { promptEn: q.promptEn } : {}), options: mixed(q.options, `placement:${q.id}`) }));

const submitPlacement = async (user, answers = {}) => {
    const lang = languageOf(await progressOf(user._id));
    const results = placementQuestions.map((x) => localizePlacement(x, lang)).map((q) => {
        const given = String(answers?.[q.id] ?? '');
        return { id: q.id, band: q.band, prompt: q.prompt, given, correct: normalize(given) === normalize(q.answer), answer: q.answer, explanation: q.explanation };
    });
    const bands = Object.fromEntries(BANDS.map((b) => { const r = results.filter((x) => x.band === b); return [b, { score: r.filter((x) => x.correct).length, total: r.length }]; }));
    const score = results.filter((r) => r.correct).length;
    const level = placementLevel(bands);
    const progress = await progressOf(user._id);
    // The test shows the student's level, but never moves them on (2026-10-28: every student starts at Section 1,
    // and units and sections open only by finishing them). One with no place yet starts at Beginner.
    // The result is kept (`found`, the score: the First Step badge), the place they are at stays.
    const at = progress.placement?.level || 'beginner';
    progress.placement = { level: at, found: level, score, total: results.length, bands, takenAt: new Date() };
    const kept = at !== level ? at : null;
    progress.lastActiveAt = new Date();
    await retier(progress);
    await progress.save();
    await LinguisticAttempt.create({ userId: user._id, kind: 'placement', score, total: results.length, percent: Math.round((score / results.length) * 100), passed: true, detail: { level, bands }, day: dayKey() });
    const paid = await pay(user._id, 'linguistic_placement', 'placement');
    return { level, score, total: results.length, bands, results, events: paid.events, ...(kept ? { kept, keptLabel: LEVEL_LABEL[kept] } : {}) };
};

/* ── Daily vocabulary challenge ───────────────────────────────────────── */

const DAILY_KINDS = ['meaning', 'blank', 'spell', 'synonym', 'antonym'];
/** Today's questions for this student: words from vocabulary lessons at their level. */
const dailyQuestions = async (userId, level, size, lang = 'kn', course = 'en') => {
    const c = course === 'en' ? null : course;
    const fields = 'words seedKey module level course base';
    let pool = await LinguisticLesson.find({ module: 'vocabulary', status: 'published', deletedAt: null, level, course: c, review: null, part: null }).select(fields).lean();
    if (!pool.length) pool = await LinguisticLesson.find({ module: 'vocabulary', status: 'published', deletedAt: null, course: c, review: null, part: null }).select(fields).lean();
    pool = pool.map((l) => (l.course ? build(l, lang) : localize(l, lang)));
    const day = dayKey();
    const all = pool.flatMap((l) => (l.words || []).map((w, i) => ({ lesson: l, i, w })));
    const rnd = seeded(`daily:${userId}:${day}`);
    const picked = shuffle(all, rnd).slice(0, size);
    return picked.map((p, n) => {
        const kinds = p.w.course ? [n % 2 ? 'word' : 'meaning', 'meaning'] : [DAILY_KINDS[n % DAILY_KINDS.length], 'meaning'];
        for (const k of kinds) {
            const q = questionFor(p.lesson.words, p.i, k, `daily:${day}`);
            if (q) return { ...q, id: `${idOf(p.lesson._id)}~${q.id}`, lesson: p.lesson };
        }
        return null;
    }).filter(Boolean);
};
const rebuildDaily = async (id, lang = 'kn') => {
    const [lessonId, qid] = String(id).split('~');
    if (!mongoose.isValidObjectId(lessonId)) return null;
    const doc = await LinguisticLesson.findById(lessonId).select('words module level seedKey course base').lean();
    const lesson = doc?.course ? build(doc, lang) : localize(doc, lang);
    return lesson ? { lesson, q: questionById(lesson.words || [], qid, `daily:${dayKey()}`) } : null;
};

/* ── The dashboard ────────────────────────────────────────────────────── */

const dayNumber = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86400000);
/** The English learning streak, from the days the student did something here. */
const streakOf = async (userId) => {
    const days = (await LinguisticAttempt.distinct('day', { userId })).map(dayNumber).sort((a, b) => a - b);
    const today = dayNumber(dayKey());
    let longest = 0, run = 0;
    for (let i = 0; i < days.length; i++) { run = i && days[i] === days[i - 1] + 1 ? run + 1 : 1; longest = Math.max(longest, run); }
    let current = 0;
    if (days.length && today - days[days.length - 1] <= 1) { current = 1; for (let i = days.length - 1; i > 0 && days[i] === days[i - 1] + 1; i--) current++; }
    return { current, longest, today: days[days.length - 1] === today };
};

const pointsOf = async (userId) => {
    const XpTransaction = require('../rewards/models/XpTransaction');
    const [r] = await XpTransaction.aggregate([{ $match: { userId: new mongoose.Types.ObjectId(idOf(userId)), source: { $regex: '^linguistic_' } } }, { $group: { _id: null, xp: { $sum: '$amount' } } }]);
    return r?.xp || 0;
};

const ACHIEVEMENTS = [
    { key: 'first_step', emoji: '🧭', title: 'First Step', description: 'Take the placement test.', value: (s) => (s.placement && !s.placement.chosen ? 1 : 0), target: 1 },
    { key: 'first_lesson', emoji: '🌱', title: 'Off to a Start', description: 'Complete your first lesson.', value: (s) => s.completed, target: 1 },
    { key: 'ten_lessons', emoji: '📘', title: 'Keen Learner', description: 'Complete 10 lessons.', value: (s) => s.completed, target: 10 },
    { key: 'perfect', emoji: '💯', title: 'Perfect Score', description: 'Score 100% on a lesson quiz.', value: (s) => s.perfect, target: 1 },
    { key: 'translator', emoji: '🔁', title: 'Translator', description: 'Translate 10 items correctly.', value: (s) => s.translated, target: 10 },
    { key: 'streak_3', emoji: '🔥', title: 'Three-Day Streak', description: 'Practise English three days in a row.', value: (s) => s.longest, target: 3 },
    { key: 'streak_7', emoji: '⚡', title: 'Week of English', description: 'Practise English seven days in a row.', value: (s) => s.longest, target: 7 },
    { key: 'reviser', emoji: '🧠', title: 'Mistake Fixer', description: 'Fix 10 mistakes in revision.', value: (s) => s.fixed, target: 10 },
    // Beginner is Sections 1–3, Advanced Sections 4–10 (2026-11-18, the user: "Beginner is not completed till Section 3's end").
    { key: 'level_beginner', emoji: '🥉', title: 'Beginner Complete', description: 'Finish every lesson of Sections 1 to 3.', value: (s) => (s.parts?.beginner ? 1 : 0), target: 1 },
    // And the sections added on 2026-11-14.
    { key: 'level_elementary', emoji: '🏅', title: 'Daily Life Complete', description: 'Finish every Daily life lesson.', value: (s) => (s.levels.includes('elementary') ? 1 : 0), target: 1 },
    { key: 'level_intermediate', emoji: '🥈', title: 'Section 3 Complete', description: 'Finish every Section 3 lesson.', value: (s) => (s.levels.includes('intermediate') ? 1 : 0), target: 1 },
    { key: 'level_advanced', emoji: '🏆', title: 'Advanced Complete', description: 'Finish every lesson of Sections 4 to 10.', value: (s) => (s.parts?.advanced ? 1 : 0), target: 1 },
    { key: 'level_professional', emoji: '👑', title: 'Work and the World Complete', description: 'Finish every Work and the world lesson.', value: (s) => (s.levels.includes('professional') ? 1 : 0), target: 1 },
    // Sections 6–10 (2026-11-17).
    { key: 'level_everyday', emoji: '💬', title: 'Everyday Talk Complete', description: 'Finish every Everyday talk lesson.', value: (s) => (s.levels.includes('everyday') ? 1 : 0), target: 1 },
    { key: 'level_services', emoji: '🛠️', title: 'Getting Things Done Complete', description: 'Finish every Getting things done lesson.', value: (s) => (s.levels.includes('services') ? 1 : 0), target: 1 },
    { key: 'level_workplace', emoji: '💼', title: 'Talking at Work Complete', description: 'Finish every Talking at work lesson.', value: (s) => (s.levels.includes('workplace') ? 1 : 0), target: 1 },
    { key: 'level_opinions', emoji: '🗣️', title: 'Sharing Your Views Complete', description: 'Finish every Sharing your views lesson.', value: (s) => (s.levels.includes('opinions') ? 1 : 0), target: 1 },
    { key: 'level_society', emoji: '🌏', title: 'The World Around Us Complete', description: 'Finish every The world around us lesson.', value: (s) => (s.levels.includes('society') ? 1 : 0), target: 1 }
];

const dashboard = async (user) => {
    const [progress, config] = await Promise.all([progressOf(user._id).then((p) => numberCertificates(user._id, p).catch(() => p)), getConfig()]);
    // A plan from before the time went by the lessons: given its course's own time, once (sizePlan).
    if (await sizePlan(progress)) await progress.save().catch((e) => console.error('[linguistic] plan not resized:', e.message));
    const lessons = await lessonsFor(progress);
    const { lessonOpen, levelOpen } = access(lessons, progress);
    const done = (l) => isDone(progress, l._id);
    const best = (l) => lessonEntry(progress, l._id)?.bestScore;
    const level = currentLevel(lessons, progress);
    const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
    const modules = MODULES.map((m) => {
        const all = lessons.filter((l) => l.module === m);
        const atLevel = all.filter((l) => l.level === level);
        const next = nextIn(lessons, progress, lessonOpen, m);
        return {
            id: m, label: MODULE_LABEL[m], total: all.length, completed: all.filter(done).length,
            atLevel: { total: atLevel.length, completed: atLevel.filter(done).length },
            average: avg(all.filter(done).map(best).filter((x) => x !== null && x !== undefined)),
            next: next ? { id: idOf(next._id), title: next.title, level: next.level } : null,
            levels: levelOpen[m]
        };
    });
    const completedLessons = lessons.filter(done);
    const [streak, points, translated, dailyToday, pending] = await Promise.all([
        streakOf(user._id), pointsOf(user._id),
        LinguisticAttempt.aggregate([{ $match: { userId: user._id, kind: 'check', module: 'translation', 'detail.correct': true } }, { $group: { _id: { l: '$lessonId', i: '$detail.id' } } }, { $count: 'n' }]),
        LinguisticAttempt.findOne({ userId: user._id, kind: 'daily', day: dayKey() }).select('score total').lean(),
        LinguisticSubmission.countDocuments({ userId: user._id, status: 'pending' })
    ]);
    const stats = {
        placement: progress.placement, completed: completedLessons.length, perfect: completedLessons.filter((l) => best(l) === 100).length,
        translated: translated[0]?.n || 0, longest: streak.longest, fixed: progress.mistakes.filter((m) => m.resolvedAt).length,
        levels: progress.levelsCompleted.filter((x) => inCourse(x, courseOf(progress))).map((x) => x.level)
    };
    // Each part done (Beginner: Sections 1–3; Advanced: 4–10) — every section of it the course has (2026-11-18).
    stats.parts = Object.fromEntries(Object.keys(CERT_PARTS).map((p) => { const ls = partLevels(p, lessons); return [p, ls.length > 0 && ls.every((l) => stats.levels.includes(l))]; }));
    const timeline = await timelineOf(progress, lessons, progress.dailyGoal || DEFAULT_GOAL);
    const resumeLesson = progress.lastLessonId && lessons.find((l) => idOf(l._id) === idOf(progress.lastLessonId));
    const resumeEntry = resumeLesson && lessonEntry(progress, resumeLesson._id);
    return {
        level, levelLabel: LEVEL_LABEL[level], placement: progress.placement, ...languageView(progress),
        // Started: a level found by the test or chosen; until then the section asks first.
        started: !!placedLevel(progress), dailyGoal: progress.dailyGoal || DEFAULT_GOAL, goalSet: !!progress.dailyGoal,
        knows: progress.knows ? { speak: progress.knows.speak, write: progress.knows.write, read: progress.knows.read } : null,
        ...courseView(progress),
        ...(changesCourseFreely(user) ? { freeCourse: true } : {}),
        levels: LEVELS.map((l) => {
            const at = lessons.filter((x) => x.level === l);
            const cert = certAt(progress, lessons, l, (x) => stats.levels.includes(x));
            return { level: l, label: LEVEL_LABEL[l], total: at.length, completed: at.filter(done).length, passingScore: config.passingScore[l], complete: stats.levels.includes(l), certificate: cert?.certificate || null };
        }),
        // The two certificates (2026-11-18): Beginner (Sections 1–3) and Advanced (Sections 4–10).
        certs: Object.keys(CERT_PARTS).map((part) => {
            const ls = partLevels(part, lessons), at = lessons.filter((x) => ls.includes(x.level));
            return { level: part, label: LEVEL_LABEL[part], sections: ls.map((l) => LEVELS.indexOf(l) + 1), total: at.length, completed: at.filter(done).length, complete: ls.length > 0 && ls.every((l) => stats.levels.includes(l)), certificate: partCert(progress, part) };
        }).filter((c) => c.sections.length),
        modules,
        overall: { total: lessons.length, completed: completedLessons.length, percent: lessons.length ? Math.round((completedLessons.length / lessons.length) * 100) : 0 },
        quizAverage: avg(completedLessons.map(best).filter((x) => x !== null && x !== undefined)),
        points, streak,
        achievements: ACHIEVEMENTS.map((a) => { const v = a.value(stats); return { key: a.key, emoji: a.emoji, title: a.title, description: a.description, earned: v >= a.target, current: Math.min(v, a.target), target: a.target }; }),
        resume: resumeLesson && resumeEntry?.status !== 'completed' ? { id: idOf(resumeLesson._id), title: resumeLesson.title, module: resumeLesson.module, moduleLabel: MODULE_LABEL[resumeLesson.module], level: resumeLesson.level, step: resumeEntry?.step || 'learn' } : null,
        daily: { done: !!dailyToday, score: dailyToday?.score ?? null, total: dailyToday?.total ?? config.dailyChallengeSize },
        mistakes: (await openMistakes(progress)).length,
        pendingReviews: pending,
        today: await todayOf(user._id, progress),
        timeline,
        // The learning plan (2026-10-24): today's lessons and whether the student is on track; null without one.
        plan: roadmapOf(progress, lessons, { summary: true }),
        certificateMinAverage: config.certificateMinAverage
    };
};

/* ── The timeline (asked 2026-10-24) ──────────────────────────────────── */

const DAY_MS = 86400e3;
const PACE_DAYS = 14;
/** "2026-12-08", `days` from today. */
const dateIn = (days) => new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10);

/**
 * In how many days the student finishes the language: every lesson left in
 * their course, from their own level on (a level placed past is not owed),
 * at the lessons a day their daily XP goal comes to (a lesson pays
 * `linguistic_lesson` XP). Each level's own finishing day, one after another;
 * the days at each goal, to pick a faster one; and — once they have done a
 * few lessons in the last two weeks — the days at the pace they really keep.
 */
const timelineOf = async (progress, lessons, goal) => {
    const xpPerLesson = (await require('../rewards/services/configService').xpFor('linguistic_lesson')) || 20;
    const perDayAt = (xp) => Math.max(0.5, xp / xpPerLesson);
    const from = lvl(START);
    const finished = (l) => progress.levelsCompleted.some((x) => x.level === l && inCourse(x, courseOf(progress)));
    const rows = LEVELS.map((l, i) => {
        const at = lessons.filter((x) => x.level === l);
        const left = i < from || finished(l) ? 0 : at.filter((x) => !isDone(progress, x._id)).length;
        return { level: l, label: LEVEL_LABEL[l], total: at.length, left, skipped: i < from, done: finished(l) || (at.length > 0 && left === 0 && i >= from) };
    });
    const remaining = rows.reduce((n, r) => n + r.left, 0);
    const daysAt = (perDay, upTo = remaining) => Math.ceil(upTo / perDay);
    const perDay = perDayAt(goal);
    let before = 0;
    const levels = rows.map((r) => {
        before += r.left;
        const days = r.left ? daysAt(perDay, before) : 0;
        return { ...r, days, finishOn: r.left ? dateIn(days) : null };
    });
    // The pace kept: lessons finished in the last two weeks (or since the first one, if sooner).
    const ids = new Set(lessons.map((l) => idOf(l._id)));
    const doneAt = progress.lessons.filter((e) => e.status === 'completed' && e.completedAt && ids.has(idOf(e.lessonId))).map((e) => new Date(e.completedAt).getTime());
    const recent = doneAt.filter((t) => t >= Date.now() - PACE_DAYS * DAY_MS);
    const span = doneAt.length ? Math.min(PACE_DAYS, Math.max(1, Math.ceil((Date.now() - Math.min(...doneAt)) / DAY_MS))) : 0;
    const pace = recent.length >= 3 && remaining ? recent.length / span : null;
    return {
        goal, xpPerLesson, lessonsPerDay: Math.round(perDay * 10) / 10,
        remaining, days: daysAt(perDay), finishOn: remaining ? dateIn(daysAt(perDay)) : null,
        levels,
        goals: GOALS.map((xp) => ({ xp, lessonsPerDay: Math.round(perDayAt(xp) * 10) / 10, days: daysAt(perDayAt(xp)) })),
        pace: pace ? { lessonsPerDay: Math.round(pace * 10) / 10, days: daysAt(pace), finishOn: dateIn(daysAt(pace)) } : null
    };
};

/**
 * The learning path: every level as a section, every module as a unit in it,
 * and its lessons in order, with what is open and what is done. `current` is
 * the lesson to take next: the first open one not done, from the student's
 * own level on (a student placed at Intermediate is not sent back to the
 * first Beginner lesson), else from the start.
 */
/** A unit's id on the path, kept when units are added (a chest stays opened): "beginner-1", a topic's second unit "beginner-1-2", the level's review "beginner-review". */
// A track's later units of six (2026-11-14): "advanced-words-2"…; its first keeps "advanced-words".
const unitIdOf = (u, level) => (u.kind === 'review' ? `${level}-review` : u.kind === 'track' ? `${level}-${u.track}${u.trackPart > 1 ? `-${u.trackPart}` : ''}` : `${level}-${u.order}${u.part > 1 ? `-${u.part}` : ''}`);

/*
 * "Jump here?" on a unit (2026-11-13, the user's Duolingo picture "UP NEXT … JUMP HERE?" — "give both options: what is
 * there now, and this"; chose "the unit just before it" and "skipped units open, still to do"): the test is the unit
 * review of the unit before the one jumped to. Passed, that review is done — so the unit after it opens, and every
 * lesson before it (the path's chain); those stay to do. Not passed, nothing opens, and it can be tried again. Going
 * unit by unit stays as it was.
 */
const unitJumpKey = (progress) => `unit:${courseOf(progress)}`;
/*
 * A unit's "Jump here?" test: the review of the unit before it — or, for a unit before it with no review (2026-11-16, the
 * user's picture "UP NEXT … JUMP HERE?" on every next unit: the Letters unit, the new sections' units), that unit's last
 * lesson: passed, it is done, and the chain opens the unit after it, as a review's does.
 */
const jumpTestOf = (lessons) => { const real = (lessons || []).filter((x) => !x.stop); return real.find((x) => x.review === 'unit') || real.at(-1) || null; };
const unitJumpOf = (progress) => progress?.jumps?.[unitJumpKey(progress)] || null;
const setUnitJump = (progress, j) => { progress.jumps = { ...(progress.jumps || {}), [unitJumpKey(progress)]: j }; progress.markModified('jumps'); };
/** Whether `doc` is the unit review a student is jumping by now (open to them though the path has not reached it). */
const unitJumpAllowed = (progress, doc) => { const j = unitJumpOf(progress); return !!j && j.status !== 'passed' && j.review === idOf(doc._id); };
/** Start the jump to a unit: → { unit, lesson, module } (its test, the unit review before it) or { error, status }. */
const startUnitJump = async (user, unitId) => {
    const progress = await progressOf(user._id);
    const lessons = await lessonsFor(progress);
    const { lessonOpen, levelOpen } = access(lessons, progress);
    for (const level of LEVELS) {
        if (isTracked(level)) continue;
        const units = unitsOf(lessons.filter((x) => x.level === level));
        const i = units.findIndex((u) => unitIdOf(u, level) === unitId);
        if (i < 0) continue;
        const target = units[i];
        const review = jumpTestOf(units[i - 1]?.lessons);
        if (target.kind === 'review') return { error: 'Finish the units of this section to reach its review.', status: 409 };
        if (!levelOpen[MODULES[0]][level]) return { error: 'This section is not open yet.', status: 409 };
        if (target.lessons.some((x) => lessonOpen.get(idOf(x._id)))) return { error: 'This unit is open already.', status: 409 };
        if (!review) return { error: 'This unit has no test to jump to it.', status: 409 };
        const tried = [...new Set([...(unitJumpOf(progress)?.tried || []), idOf(review._id)])];
        setUnitJump(progress, { unit: unitId, review: idOf(review._id), status: 'open', startedAt: new Date(), tried });
        await progress.save();
        return { unit: unitId, lesson: idOf(review._id), module: review.module };
    }
    return { error: 'That unit was not found.', status: 404 };
};

const pathView = async (user) => {
    const [progress, config] = await Promise.all([progressOf(user._id), getConfig()]);
    const lessons = await lessonsFor(progress);
    const { lessonOpen, levelOpen } = access(lessons, progress);
    const level = currentLevel(lessons, progress);
    // A section not open yet that a jump test reaches (2026-10-31): the test, and how the one try went; a section
    // reached by it says so.
    const j = jumpOf(progress);
    const entries = await entriesOf(progress);
    const jumpFor = (l, i) => {
        const mine = j && j.level === l ? { status: j.status, ...(j.percent != null ? { percent: j.percent } : {}), ...(j.halves ? { halves: j.halves } : {}) } : null;
        const from = openBefore(levelOpen, i) || LEVELS[i - 1];
        const testable = i > 0 && !levelOpen[MODULES[0]][l] && !!openBefore(levelOpen, i) && entries.some((x) => x.level === l);
        return testable ? { from, status: 'new', ...mine } : mine?.status === 'passed' ? { from, ...mine } : null;
    };
    const levels = LEVELS.map((l, li) => {
        // Topic units (units.js, 2026-10-24): each with a lesson of each kind and its review; the level's review last.
        const grouped = unitsOf(lessons.filter((x) => x.level === l));
        const lettersFirst = grouped[0]?.kind === 'topic' && grouped[0]?.order === 0;
        const units = grouped.map((u) => ({
            // Kept when units are added (a chest stays opened): "beginner-1", a topic's second unit "beginner-1-2", the level's review "beginner-review".
            // The Letters unit comes before Section 1's units and is not numbered (2026-11-12, "don't name it as a section … then
            // section 1 and unit 1 will come"): `letters`, and the units after it counted from 1.
            id: unitIdOf(u, l), index: u.index, look: u.index, kind: u.kind, title: u.title, ...(u.note ? { note: u.note } : {}), ...(lettersFirst && u.order === 0 ? { letters: true } : {}),
            ...(u.kind === 'track' ? { skill: u.skill, skills: u.skills, skillTitle: u.skillTitle, trackPart: u.trackPart, trackParts: u.trackParts } : {}),
            lessons: u.lessons.map((x) => {
                const e = lessonEntry(progress, x._id);
                return {
                    id: idOf(x._id), type: typeOf(x), title: x.title, summary: x.summary, order: x.order, module: x.module, moduleLabel: MODULE_LABEL[x.module], review: x.review || null,
                    direction: x.direction || null, open: !!lessonOpen.get(idOf(x._id)), status: e?.status || 'new', bestScore: e?.bestScore ?? null, attempts: e?.attempts || 0
                };
            })
        })).map((u) => ({ ...u, open: levelOpen[MODULES[0]][l] && u.lessons.some((x) => x.open), lessons: withStops(u, progress) }))
            // "Jump here?" (2026-11-13): a shut topic unit in an open section, by the review of the unit before it.
            .map((u, ui, arr) => {
                const review = jumpTestOf(arr[ui - 1]?.lessons);
                if (isTracked(l) || !levelOpen[MODULES[0]][l] || u.open || u.kind === 'review' || !review || arr[ui - 1]?.letters) return u;
                const uj = unitJumpOf(progress);
                return { ...u, jump: { review: review.id, ...(uj?.unit === u.id && uj.percent != null ? { percent: uj.percent } : {}) } };
            });
        // The Letters unit is Section 1, Unit 1 again (2026-11-13), counted with the section.
        const all = units.flatMap((u) => u.lessons.filter((x) => !x.stop));
        const finished = (x) => progress.levelsCompleted.some((c) => c.level === x && inCourse(c, courseOf(progress)));
        // Its part's certificate, at the end of the part's last section only (2026-11-18: Beginner and Advanced, no other).
        const cert = certAt(progress, lessons, l, finished);
        return {
            level: l, label: LEVEL_LABEL[l], passingScore: config.passingScore[l], open: levelOpen[MODULES[0]][l], jump: jumpFor(l, li),
            total: all.length, completed: all.filter((x) => x.status === 'completed').length,
            complete: finished(l), certificate: cert?.certificate || null, cert, units
        };
    });
    const order = (from) => levels.slice(from).flatMap((s) => s.units.flatMap((u) => u.lessons.filter((x) => !x.stop)));
    const next = (xs) => xs.find((x) => x.open && x.status !== 'completed');
    const current = next(order(lvl(level))) || next(order(0)) || null;
    return { level, levelLabel: LEVEL_LABEL[level], placement: progress.placement, ...languageView(progress), ...courseView(progress), current: current ? current.id : null, certificateMinAverage: config.certificateMinAverage, levels };
};

/*
 * The two stops on a unit's path that are not lessons (asked 2026-10-24, the
 * Duolingo way): a treasure chest after the unit's story (or its second
 * lesson), opened once for bonus XP when the lesson before it is done; and
 * practice of the student's own mistakes before the unit review, open once
 * any of the unit's lessons is done. Neither holds the path back.
 */
const withStops = (unit, progress) => {
    const nodes = [...unit.lessons];
    // The Letters unit (2026-10-31): no chest or practice stop; first, every letter on one page.
    if (unit.id.endsWith('-0') && nodes.length) {
        return [{ id: 'letters-chart', stop: 'chart', type: 'chart', title: 'All letters', summary: 'Every letter on one page, with its sound. Tap one to hear it.', open: true, status: 'new' }, ...nodes];
    }
    if (unit.kind !== 'topic' || !nodes.length) return nodes;
    const story = nodes.findIndex((n) => n.type === 'story');
    const after = story >= 0 ? story : Math.min(1, nodes.length - 1);
    const key = `${courseOf(progress)}:${unit.id}`;
    nodes.splice(after + 1, 0, {
        id: `chest-${unit.id}`, stop: 'chest', type: 'chest', title: 'Treasure chest', summary: 'Bonus XP for getting this far.',
        // Open for the accounts with everything open too (developer and demo cards, 2026-11-05).
        open: opensAll(progress) || nodes[after].status === 'completed', status: (progress.chests || []).includes(key) ? 'completed' : 'new'
    });
    const review = nodes.findIndex((n) => n.review === 'unit');
    nodes.splice(review >= 0 ? review : nodes.length, 0, {
        id: `practice-${unit.id}`, stop: 'practice', type: 'practice', title: 'Practice', summary: 'Practise the answers you got wrong until they are right.',
        open: opensAll(progress) || nodes.some((n) => !n.stop && n.status === 'completed'), status: 'new'
    });
    return nodes;
};

/*
 * Notes (asked 2026-11-02: "make notes of what he learnt, so he can go and see any topic at once"; chose: words with
 * their meanings, letters, sentences and picture stories — written by themselves, from the lessons finished): each
 * section's units in path order, and in each the lessons done with what they taught. Reviews repeat what the
 * lessons taught, so they add nothing; grammar, reading, speaking and talks are not in the notes (not asked).
 */
const compact = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== ''));
// Every lesson that teaches something (2026-11-18, the user: "what the student learns comes to the notes"): the topic
// lessons, More words / sentences / stories / conversations (`more`, Sections 6–10 too), grammar, stories and
// conversations — not the tests and reviews, which only ask again what was taught.
const noteOf = (doc, progress) => {
    if (doc.review && !['letters', 'comic', 'more'].includes(doc.review)) return null;
    const l = serveOwn(doc, progress);
    if (!l) return null;
    // (A grammar lesson's title in the student's language, 2026-11-18.)
    const head = { id: idOf(doc._id), title: (doc.module === 'grammar' && l.title) || doc.title };
    if (doc.review === 'comic') return l.comic ? { ...head, story: compact({ title: l.comic.title, moral: l.comic.moral, moralLabel: l.comic.moralLabel, locale: l.comic.locale }) } : null;
    if (doc.review === 'letters') {
        return { ...head, letters: (l.words || []).map((w) => compact({ letter: w.word, sound: w.kannada, speak: w.speak, word: w.for, pic: w.pic, wordSound: w.forSound, sentence: w.sentence, sentenceSound: w.sentenceSound, sentenceEn: w.sentenceEn, locale: w.locale })) };
    }
    if (doc.module === 'vocabulary') {
        const english = languageOf(progress) === 'en';
        return { ...head, words: (l.words || []).map((w) => compact({ word: w.word, say: w.say, meaning: w.kannada, en: english || !w.course ? null : w.en, audio: w.audio, locale: w.locale })) };
    }
    if (doc.module === 'translation') {
        const sounds = soundsIn(l);
        // 'en-kn' is always "the language learnt → the student's": the sentence learnt is the one read, else the one written.
        // (A `more` lesson's sentences are in its quiz too: all of them.)
        const all = [...(l.items || []), ...(doc.review === 'more' ? (l.quiz || []).filter((q) => q.kind === 'sentence') : [])];
        const sentences = all.filter((it) => !it.open && it.source && it.model).map((it) => {
            const reads = (it.direction || l.direction) === 'en-kn', text = reads ? it.source : it.model;
            return compact({ text, say: sounds ? sayOf(sounds, text) : null, meaning: reads ? it.model : it.source, en: it.en && it.en !== text ? it.en : null });
        });
        return { ...head, sentences, ...(l.targetLocale ? { locale: l.targetLocale } : {}) };
    }
    const learn = l.learn || {};
    const locale = l.targetLocale || learn.dialogue?.locale;
    // A story read: its title and its text.
    if (learn.passage?.text) return { ...head, story: compact({ title: learn.passage.title || doc.title, text: learn.passage.text, locale }) };
    // A conversation: its lines (each with its meaning where it has one), and its useful phrases.
    if (learn.dialogue?.lines?.length) {
        return { ...head, talk: compact({ scenario: learn.dialogue.scenario, locale, lines: learn.dialogue.lines.map((x) => compact({ speaker: x.speaker, text: x.text, meaning: x.meaning || x.en })), phrases: (learn.phrases || []).length ? learn.phrases : null }) };
    }
    // A grammar lesson: the rule, its points and its examples.
    if (doc.module === 'grammar' && (learn.intro || learn.points?.length)) return { ...head, rule: compact({ intro: learn.intro, points: (learn.points || []).length ? learn.points : null, examples: (learn.examples || []).length ? learn.examples : null }) };
    return null;
};
const notesOf = async (user) => {
    const progress = await progressOf(user._id);
    const lessons = await lessonsFor(progress);
    const done = (x) => lessonEntry(progress, x._id)?.status === 'completed';
    const levels = LEVELS.map((level) => ({
        level, label: LEVEL_LABEL[level],
        units: unitsOf(lessons.filter((x) => x.level === level))
            .map((u) => ({ id: unitIdOf(u, level), number: u.index, title: u.title, lessons: u.lessons.filter(done).map((x) => noteOf(x, progress)).filter((n) => n && (n.story || n.talk || n.rule || n.letters?.length || n.words?.length || n.sentences?.length)) }))
            .filter((u) => u.lessons.length)
    })).filter((x) => x.units.length);
    return { ...languageView(progress), ...courseView(progress), levels };
};

/** Open a unit's treasure chest: bonus XP, once, when the lesson before it is done. */
const openChest = async (user, unitId) => {
    const path = await pathView(user);
    const node = path.levels.flatMap((l) => l.units).find((u) => u.id === unitId)?.lessons.find((n) => n.stop === 'chest');
    if (!node) return { error: 'There is no chest there.', status: 404 };
    if (node.status === 'completed') return { error: 'This chest is already open.', status: 409 };
    if (!node.open) return { error: 'Finish the lessons before it to open this chest.', status: 409 };
    const progress = await progressOf(user._id);
    const key = `${courseOf(progress)}:${unitId}`;
    const done = await LinguisticProgress.updateOne({ _id: progress._id, chests: { $ne: key } }, { $push: { chests: key } });
    if (!done.modifiedCount) return { error: 'This chest is already open.', status: 409 };
    const paid = await pay(user._id, 'linguistic_chest', `chest:${key}`, { unit: unitId, course: courseOf(progress) });
    return { opened: true, xp: paid.xp, events: paid.events };
};

/* ── The learning plan (asked 2026-10-24) ─────────────────────────────── */

/*
 * "When the user enters, ask how much time they need to learn the language,
 * and make their roadmap from it." The student picks a time; the roadmap
 * fits it. With room for every lesson at no more than FULL_PER_DAY a day it
 * has them all; with less time it keeps the main lessons — the topics' own,
 * each level's checkpoint and the Advanced talks — and leaves out the extra
 * practice (unit reviews, listening, the level's word and sentence reviews),
 * which come back with a longer plan. Then the lessons left are spread over
 * the days left, one day after another: today's, and the days to come.
 */
const PLAN_DAYS = [14, 30, 60, 90, 180];
const FULL_PER_DAY = 3;
const MINUTES_PER_LESSON = 7;
const EXTRA = ['unit', 'hear', 'words', 'listen', 'sentences'];
const isExtra = (l) => EXTRA.includes(l.review);
// The learning plan can be taken out of Language Learning with LINGUISTIC_PLAN=off (and the student app's
// parts/plan.js PLAN_ON false): then no student has one, every lesson is on the path and nothing is shared out by
// days; what students had stays in the database. On unless set so (2026-12-24: taken out, then put back the same day).
const planOn = () => process.env.LINGUISTIC_PLAN !== 'off';
const planOf = (progress) => (planOn() ? (progress?.plans || []).find((p) => inCourse(p, courseOf(progress))) || null : null);
/*
 * The time is set by itself (2026-11-04, "set the time automatically; don't give the learning days to choose"):
 * 90 days from Section 1 for a Beginner; 60 days of the Advanced lessons for one who passed the Advanced entry test.
 * A plan made so is marked `auto`; one a student chose before then keeps its days.
 */
const AUTO_DAYS = { beginner: 90, advanced: 60 };
/*
 * The time by the course's own lessons (2026-12-24, the owner: "for each language, based on the lessons, make the time
 * period and fix that"): a language with more lessons gets more days, at LESSONS_PER_DAY lessons a day (about twenty
 * minutes), in whole weeks. It counts every lesson of the plan from where the student starts — Section 1, or the
 * section their entry test opened — so a course's time is the same for everyone who starts there, and does not move as
 * lessons are finished. The 90 and 60 days above are only what is used when a course's lessons cannot be counted.
 */
const LESSONS_PER_DAY = 3;
/*
 * A harder language is learnt more slowly, so the same number of lessons gets more days (2026-12-24, the owner: "why
 * all other languages only 8 weeks? some languages are tough to learn"). Lessons a day, by the language learnt:
 *   3     English, Kannada, Hindi — the languages most students here already meet every day
 *   2.5   Spanish, Portuguese, French, German — a new language in letters the student already reads
 *   2     the other languages of India, Urdu and Russian — a new script to learn as well
 *   1.5   Arabic, Chinese, Japanese, Korean — a new script and sounds or grammar far from the student's own
 * The owner's to change: a language's pace is its line here.
 */
const PACE = { en: 3, kn: 3, hi: 3, es: 2.5, pt: 2.5, fr: 2.5, de: 2.5, ar: 1.5, zh: 1.5, ja: 1.5, ko: 1.5 };
const paceOf = (course) => PACE[course || 'en'] || 2;
const sizedDays = (count, course) => Math.max(7, Math.ceil(count / (course === undefined ? LESSONS_PER_DAY : paceOf(course)) / 7) * 7);
/**
 * A plan made before the time went by the lessons (the 90 days, or a time the student once chose — "2 weeks") is given
 * its course's own time: its first day stays where it was, so "Day 14" is still Day 14, of the new number. True when
 * the plan was changed (it is then to be saved).
 */
const sizePlan = async (progress) => {
    const p = planOf(progress);
    const course = courseOf(progress);
    // Done already at this language's pace; or a time chosen since (setPlan), which is kept as chosen.
    if (!p || (p.sized && (!p.auto || (p.pace === paceOf(course) && p.span === PLAN_SPAN)))) return false;
    const lessons = await allLessonsFor(progress);
    const walk = walkFrom(lessons, startOf(progress));
    if (!walk.length) return false;
    // The lessons stay as they were (2026-12-24, the owner: "don't add the lessons, keep the same as before" — a plan of
    // the main lessons, given more days, brought the extra practice back: Beginner went from 113 lessons to 151 and a
    // finished part was "in progress" again). A plan of the main lessons stays one; only its days change, counted from
    // the lessons it has.
    const tier = p.tier === 'main' ? 'main' : 'full';
    p.days = sizedDays((tier === 'main' ? walk.filter((l) => !isExtra(l)) : walk).length, course);
    p.pace = paceOf(course);
    p.span = PLAN_SPAN;
    p.tier = tier;
    p.auto = true;
    p.sized = true;
    progress.markModified('plans');
    return true;
};
/** Where a student's roadmap starts: the section their entry test opened, else Section 1. */
const startOf = (progress) => { const j = jumpOf(progress); return j?.status === 'passed' ? j.level : START; };
const autoDaysOf = (progress) => AUTO_DAYS[startOf(progress)] || AUTO_DAYS.beginner;

/** The lessons from a level on, in path order (units.js): the roadmap's order. */
// The plan covers every section, 1 to 10 (2026-12-26, the owner: "make the roadmap cover all 10 sections" — its card
// said 161 / 208 lessons beside section cards that add up to 388). Till then it stopped at Section 5, and Sections
// 6–10 (2026-11-17, real-life speaking) followed at the student's own pace. `span` on a plan is how many sections it
// was sized for: one sized for five is given its days again, for ten (sizePlan).
const PLAN_LEVELS = [...LEVELS];
const PLAN_SPAN = PLAN_LEVELS.length;
const walkFrom = (lessons, level) => LEVELS.slice(lvl(level || 'beginner')).filter((l) => PLAN_LEVELS.includes(l)).flatMap((l) => pathOrder(lessons.filter((x) => x.level === l)));
/** What a plan of `days` would hold, with `left` of every lesson still to do and `leftMain` of the main ones. */
const planFor = (days, left, leftMain) => {
    const tier = left / days <= FULL_PER_DAY ? 'full' : 'main';
    const lessons = tier === 'full' ? left : leftMain;
    const perDay = lessons / days;
    return { days, tier, lessons, perDay: Math.round(perDay * 10) / 10, minutes: Math.max(5, Math.ceil((Math.max(1, perDay) * MINUTES_PER_LESSON) / 5) * 5) };
};
/** Every plan to choose from, for these lessons from `level` on. */
const optionsFor = (lessons, progress, level) => {
    const left = walkFrom(lessons, level).filter((l) => !isDone(progress, l._id));
    return PLAN_DAYS.map((d) => planFor(d, left.length, left.filter((l) => !isExtra(l)).length));
};

/** The choices for a student not yet started (the start screens): their course, language and level as they said them. */
const planChoices = async (user, { course, language, level } = {}) => {
    const progress = await progressOf(user._id);
    const as = { ...progress.toObject(), course: course && course !== 'en' ? course : null, language: language || progress.language };
    const lessons = forStudent(await publishedLessons(courseOf(as)), as);
    return optionsFor(lessons, progress, LEVELS.includes(level) ? level : START);
};

/** A plan's tier again, after the student's level or course changed (the placement test after the start screens). */
const retier = async (progress) => {
    const p = planOf(progress);
    if (!p) return;
    const lessons = await allLessonsFor(progress);
    const left = walkFrom(lessons, startOf(progress)).filter((l) => !isDone(progress, l._id));
    p.tier = planFor(p.days, left.length, left.filter((l) => !isExtra(l)).length).tier;
    progress.markModified('plans');
};

/**
 * A course begun after the student has made a plan in another: the same time
 * again, from today (asked 2026-10-26: what they answered once is not asked
 * again). A student who never made one is asked (PlanQuestion.jsx).
 */
const carryPlan = async (progress) => {
    if (!planOn()) return;
    if (planOf(progress) || !(progress.plans || []).length) return;
    const last = [...progress.plans].sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt))[0];
    // A plan set by itself is set by itself again, for where this course starts (2026-11-04).
    if (last.auto) { await makePlan(progress, autoDaysOf(progress), { auto: true }); return; }
    const lessons = await allLessonsFor(progress);
    const left = walkFrom(lessons, startOf(progress)).filter((l) => !isDone(progress, l._id));
    progress.plans.push({ course: courseOf(progress), days: last.days, tier: planFor(last.days, left.length, left.filter((l) => !isExtra(l)).length).tier, startedAt: new Date() });
    progress.markModified('plans');
};

/** The plan in this course, `days` from today (`auto`: set by itself), with the daily goal to match; not saved here. */
const makePlan = async (progress, days, { auto = false } = {}) => {
    if (!planOn()) return; // no plans while the plan is taken out
    const course = courseOf(progress);
    progress.plans = (progress.plans || []).filter((p) => !inCourse(p, course));
    const lessons = await allLessonsFor(progress);
    const walk = walkFrom(lessons, startOf(progress));
    const left = walk.filter((l) => !isDone(progress, l._id));
    // Set by itself: the course's own time, by its lessons (sizedDays); the days passed in are for a time that was chosen.
    const length = auto && walk.length ? sizedDays(walk.length, course) : Number(days);
    const plan = planFor(length, left.length, left.filter((l) => !isExtra(l)).length);
    progress.plans.push({ course, days: plan.days, tier: plan.tier, startedAt: new Date(), ...(auto ? { auto: true, ...(walk.length ? { sized: true, pace: paceOf(course), span: PLAN_SPAN } : {}) } : { sized: true }) });
    // (A time chosen from now on — setPlan — is kept as chosen: only plans from before 2026-12-24 are given the course's own.)
    // The daily goal to match: the XP of the day's lessons.
    const xp = Math.ceil(plan.perDay) * ((await require('../rewards/services/configService').xpFor('linguistic_lesson')) || 20);
    progress.dailyGoal = GOALS.find((g) => g >= xp) || GOALS[GOALS.length - 1];
    progress.markModified('plans');
};

/** Make (or change) the plan: `days` from today; null takes it away (every lesson, at their own pace). */
const setPlan = async (user, days) => {
    const progress = await progressOf(user._id);
    if (days != null) {
        if (!PLAN_DAYS.includes(Number(days))) return { error: 'Choose 2 weeks, 1 month, 2, 3 or 6 months.' };
        await makePlan(progress, days);
    } else {
        progress.plans = (progress.plans || []).filter((p) => !inCourse(p, courseOf(progress)));
        progress.markModified('plans');
    }
    progress.lastActiveAt = new Date();
    await progress.save();
    return roadmapView(user);
};

/**
 * The plan set by itself (2026-11-04: the student no longer chooses the days): 90 days for a Beginner, 60 for one
 * who passed the Advanced entry test. A plan already made in this course stays as it is.
 */
const autoPlan = async (user) => {
    const progress = await progressOf(user._id);
    if (planOf(progress)) return roadmapView(user);
    await makePlan(progress, autoDaysOf(progress), { auto: true });
    progress.lastActiveAt = new Date();
    await progress.save();
    return roadmapView(user);
};

/** A day of the plan: 1 on the day it was made. */
const dayOfPlan = (plan, date = new Date()) => dayNumber(dayKey(date)) - dayNumber(dayKey(plan.startedAt)) + 1;

/**
 * The roadmap: the plan's days, each with its lessons. Days gone show what
 * was done on them; today and the days to come share out the lessons left
 * (today's done ones first), evenly. `summary` leaves out all but today.
 */
const roadmapOf = (progress, lessons, { summary = false } = {}) => {
    const plan = planOf(progress);
    if (!plan) return null;
    const walk = walkFrom(lessons, startOf(progress));
    const unitOf = new Map();
    for (const l of LEVELS) for (const u of unitsOf(lessons.filter((x) => x.level === l))) for (const x of u.lessons) unitOf.set(idOf(x._id), u.title);
    const { lessonOpen } = access(lessons, progress);
    const info = (x) => {
        const e = lessonEntry(progress, x._id);
        return { id: idOf(x._id), title: x.title, module: x.module, type: typeOf(x), level: x.level, unit: unitOf.get(idOf(x._id)) || '', status: e?.status || 'new', open: !!lessonOpen.get(idOf(x._id)) };
    };
    const today = dayOfPlan(plan);
    const doneOn = (x) => { const e = lessonEntry(progress, x._id); return e?.status === 'completed' && e.completedAt ? dayOfPlan(plan, e.completedAt) : null; };
    const left = walk.filter((x) => !isDone(progress, x._id));
    const doneToday = walk.filter((x) => doneOn(x) === today);
    const daysLeft = Math.max(1, plan.days - today + 1);
    const queue = [...doneToday, ...left];
    const ahead = Array.from({ length: daysLeft }, (_, k) => ({
        day: today + k, today: k === 0,
        lessons: queue.slice(Math.floor((k * queue.length) / daysLeft), Math.floor(((k + 1) * queue.length) / daysLeft)).map(info)
    }));
    const done = walk.length - left.length;
    // On track: the lessons the plan expected by the end of yesterday, against those done before today.
    const expected = Math.min(walk.length, Math.round(((Math.min(today, plan.days + 1) - 1) * walk.length) / plan.days));
    const behind = Math.max(0, expected - (done - doneToday.length));
    const out = {
        days: plan.days, tier: plan.tier, day: today, daysLeft: Math.max(0, plan.days - today + 1), over: today > plan.days,
        total: walk.length, done, left: left.length, behind, minutesPerLesson: MINUTES_PER_LESSON, today: ahead[0]
    };
    if (summary) return out;
    const gone = Array.from({ length: Math.max(0, Math.min(today, plan.days + 1) - 1) }, (_, k) => ({ day: k + 1, past: true, lessons: walk.filter((x) => doneOn(x) === k + 1).map(info) }));
    return { ...out, schedule: [...gone, ...ahead] };
};

/** The roadmap page: the plan and its days, and the plans to choose from (to make one, or change it). */
const roadmapView = async (user) => {
    const progress = await progressOf(user._id);
    if (await sizePlan(progress)) await progress.save();
    const lessons = await lessonsFor(progress);
    return {
        ...courseView(progress), plan: roadmapOf(progress, lessons),
        options: optionsFor(await allLessonsFor(progress), progress, START), level: placedLevel(progress),
        // What they said in the start screens (2026-10-26): the skills and topics they want, and when they like to learn.
        about: { focus: progress.focus || [], topics: progress.topics || [], studyTime: progress.studyTime || null, aim: progress.aim || null, practiceMinutes: progress.practiceMinutes ?? null }
    };
};

/* ── Starting out (asked 2026-10-23) ──────────────────────────────────── */

const GOALS = [10, 20, 30, 50];
const DEFAULT_GOAL = 30;

/**
 * Going straight to a section not open yet (2026-10-31, `jumpOf`): its entry test, opened for one try.
 * → { level, lesson, module } or { error, status }.
 */
const startJump = async (user, level) => {
    const i = lvl(level);
    if (i < 1) return { error: 'Choose a section after the first one.', status: 400 };
    const progress = await progressOf(user._id);
    const lessons = await lessonsFor(progress);
    const { levelOpen } = access(lessons, progress);
    // A testing account with every section open (opensAll, 2026-11-12): the test all the same, and again after a try.
    const all = opensAll(progress);
    if (levelOpen[MODULES[0]][level] && !all) return { error: `${LEVEL_LABEL[level]} is open already.`, status: 409 };
    const gate = (await entriesOf(progress)).find((l) => l.level === level);
    const from = openBefore(levelOpen, i);
    if (!gate || !from) return { error: `${LEVEL_LABEL[level]} has no entry test yet.`, status: 409 };
    const j = jumpOf(progress);
    if (j?.status === 'failed' && !all) return { error: `You took the test once: you learn ${LEVEL_LABEL[from]} from its start. Finish the sections before ${LEVEL_LABEL[level]} to open it.`, status: 409 };
    if (!(j?.status === 'open' && j.level === level)) setJump(progress, { level, status: 'open', startedAt: new Date() });
    await progress.save();
    return { level, lesson: idOf(gate._id), module: gate.module };
};

/** The student picks their level themselves instead of taking the test: it opens that level as the test would. */
const chooseLevel = async (user, level) => {
    if (!LEVELS.includes(level)) return null;
    const progress = await progressOf(user._id);
    // No level above the one they are at is opened by saying it (2026-10-28): everyone starts at Beginner.
    if (lvl(level) > lvl(progress.placement?.level || 'beginner')) return { error: 'Everyone starts at Section 1. Finish your units and sections to move on to the next level.' };
    progress.placement = { level, score: null, total: null, bands: null, takenAt: new Date(), chosen: true };
    progress.lastActiveAt = new Date();
    await retier(progress);
    await progress.save();
    return { level, levelLabel: LEVEL_LABEL[level], placement: progress.placement };
};

/** XP a day to aim for: 10 (casual), 20 (regular), 30 (serious) or 50 (intense). */
const setGoal = async (user, xp) => {
    const goal = Number(xp);
    if (!GOALS.includes(goal)) return null;
    const progress = await progressOf(user._id);
    progress.dailyGoal = goal;
    await progress.save();
    return { dailyGoal: goal };
};

const REASONS = ['school', 'career', 'people', 'travel', 'fun', 'brain', 'research', 'abroad', 'other'];
const AIMS = ['basics', 'speaking', 'fluent', 'unsure'];
const STYLES = ['speaking', 'reading', 'listening', 'none'];
const AGE_BANDS = ['under18', '18-24', '25-34', '35-44', '45-54', '55+'];
const PRACTICE_MINUTES = [5, 15, 30, 60, 0];
const FOCUS = ['speaking', 'listening', 'reading', 'writing', 'grammar', 'vocabulary'];
const TOPICS = ['daily', 'travel', 'work', 'studies', 'health', 'money', 'technology', 'culture'];
const STUDY_TIMES = ['morning', 'afternoon', 'evening', 'night'];
/**
 * Why they are learning, and how much English they said they know (0 new …
 * 4 most topics); and, since 2026-10-26, what they want to get better at,
 * the topics they like and when they like to learn (each optional, kept when
 * not sent).
 */
const setAbout = async (user, { reason, know, focus, topics, studyTime, aim, style, ageBand, practiceMinutes } = {}) => {
    const k = Number(know);
    if (!REASONS.includes(reason) || !Number.isInteger(k) || k < 0 || k > 4) return null;
    const list = (xs, known) => (Array.isArray(xs) ? [...new Set(xs)].filter((x) => known.includes(x)) : null);
    const f = list(focus, FOCUS), t = list(topics, TOPICS);
    if ((focus !== undefined && !f?.length) || (topics !== undefined && !t?.length) || (studyTime !== undefined && !STUDY_TIMES.includes(studyTime))) return null;
    const one = (v, known) => v === undefined || known.includes(v);
    if (!one(aim, AIMS) || !one(style, STYLES) || !one(ageBand, AGE_BANDS) || !one(practiceMinutes, PRACTICE_MINUTES)) return null;
    const progress = await progressOf(user._id);
    progress.reason = reason;
    progress.selfRating = k;
    if (f) progress.focus = f;
    if (t) progress.topics = t;
    if (studyTime !== undefined) progress.studyTime = studyTime;
    if (aim !== undefined) progress.aim = aim;
    if (style !== undefined) progress.style = style;
    if (ageBand !== undefined) progress.ageBand = ageBand;
    if (practiceMinutes !== undefined) progress.practiceMinutes = practiceMinutes;
    await progress.save();
    return { reason, selfRating: k, focus: progress.focus, topics: progress.topics, studyTime: progress.studyTime, aim: progress.aim, style: progress.style, ageBand: progress.ageBand, practiceMinutes: progress.practiceMinutes };
};

/*
 * The languages open to learn (2026-11-13, the user: "except Kannada, Hindi and English, lock the other languages for
 * every card except DEVICE_LIMIT_EXEMPT_CARDS"): English, Kannada and Hindi. Every other course is shown, locked, and
 * cannot be chosen — except by the developer cards (services/deviceGuard isExemptCard, DEVICE_LIMIT_EXEMPT_CARDS),
 * noted on each request as `noteOpenAll` is. A student already on a locked course keeps it. LINGUISTIC_OPEN_COURSES
 * ("en,kn,hi", or "all") changes the list; the tests open them all (tests/helpers.js).
 */
const openCourses = () => {
    // Tulu too since 2026-12-26 (the owner: "don't lock the Tulu language").
    const set = String(process.env.LINGUISTIC_OPEN_COURSES || 'en,kn,hi,tcy').trim().toLowerCase();
    return set === 'all' ? null : set.split(',').map((x) => x.trim()).filter(Boolean);
};
const allCoursesUsers = new Set();
// Plus Akanksha's card (2026-11-18): every language may be chosen.
const ALL_COURSE_CARDS = new Set(['240100019664']);
const noteAllCourses = (user) => { if (user?._id && (ALL_COURSE_CARDS.has(normaliseCardNumber(user.cardNumber)) || require('../services/deviceGuard').isExemptCard(user.cardNumber))) allCoursesUsers.add(String(user._id)); };
/*
 * The demo cards (services/fullAccess.js; 2026-11-19, the owner: "English to Kannada is already downloaded — play our
 * TTS voice only; the other languages locked, working on it"). The voices of English and Kannada are the ones made
 * and kept, so a presentation never waits for a voice: for a demo card only those two can be spoken or learnt, in
 * either direction; every other language is shown, locked, as being worked on (`soon`). A new demo account starts as
 * an English speaker learning Kannada (presetDemo). DEMO_LINGO_LANGS ("en,kn": the language spoken, then the one
 * learnt, then any others left open) changes it. Noted on each request, as `noteOpenAll` is.
 */
const demoLangs = () => String(process.env.DEMO_LINGO_LANGS || 'en,kn').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
const demoUsers = new Set();
const noteDemo = (user) => { if (user?._id && require('../services/fullAccess').hasFullAccess(user)) demoUsers.add(String(user._id)); };
const isDemo = (progress) => demoUsers.has(String(progress?.userId));
const WORKING_ON_IT = (name) => `${name} is being worked on. English and Kannada are ready.`;
const courseLocked = (progress, code) => {
    if (isDemo(progress)) return !demoLangs().includes(code);
    const open = openCourses();
    return !!open && !open.includes(code) && code !== courseOf(progress) && !allCoursesUsers.has(String(progress?.userId));
};

/** The course the student is on, and every course there is. */
/** The course the student is on, and every course, with the ones they have begun (to ask where to start in a new one). */
const courseView = (progress) => ({
    course: { ...courseInfo(courseOf(progress)), full: courseOf(progress) === 'en' },
    // Finished (2026-10-28): every section of the course done — the next language can be chosen.
    courseDone: courseDone(progress),
    // Then the languages on their way (courses.js COMING — Tulu): shown, "working on it", never to be chosen.
    courses: [...courses().map((c) => ({ ...c, begun: c.code === 'en' ? !!progress.placement?.level : !!progress.courseStart?.[c.code], done: courseDone(progress, c.code), ...(courseLocked(progress, c.code) ? { locked: true, ...(isDemo(progress) ? { soon: true } : {}) } : {}) })),
        ...require('./courses').comingCourses().map((c) => ({ ...c, begun: false, done: false }))]
});

/**
 * Learn another language (or English again): the course, and for a course
 * other than English, the level to start at (Beginner, or the level they
 * said). Their own language cannot be the course, except English for an
 * English speaker. One language at a time: another only before the course is started, or once it is finished.
 */
const setCourse = async (user, course, start) => {
    if (!courseCodes().includes(course)) return { error: 'That course is not available.' };
    const progress = await progressOf(user._id);
    // Locked (2026-11-13): English, Kannada and Hindi only, except for the developer cards.
    noteAllCourses(user); noteDemo(user);
    if (courseLocked(progress, course)) return { error: isDemo(progress) ? WORKING_ON_IT(courseInfo(course).name) : `${courseInfo(course).name} is not open yet. You can learn English, Kannada or Hindi.` };
    if (course !== 'en' && course === languageOf(progress)) return { error: 'That is the language you speak. Choose another to learn.' };
    if (start != null && !LEVELS.includes(start)) return { error: 'Choose Beginner, Intermediate or Advanced.' };
    // One language at a time (2026-10-27, user): once the student has started a course, they keep it — until they
    // finish every section of it (2026-10-28: "after completing that, they choose the next language").
    if (placedLevel(progress) && course !== courseOf(progress) && !courseDone(progress) && !changesCourseFreely(user)) return { error: `You are learning ${courseInfo(courseOf(progress)).name}. Finish all its sections, then choose your next language.` };
    // A course starts at Beginner (2026-10-28): a later level opens only by finishing the one before.
    if (start && start !== 'beginner') start = null;
    progress.course = course === 'en' ? null : course;
    if (course !== 'en' && (start || !progress.courseStart?.[course])) {
        progress.courseStart = { ...(progress.courseStart || {}), [course]: start || 'beginner' };
        progress.markModified('courseStart');
    }
    progress.lastActiveAt = new Date();
    await retier(progress);
    await carryPlan(progress);
    await progress.save();
    return { ...courseView(progress), started: !!placedLevel(progress), ...(changesCourseFreely(user) ? { freeCourse: true } : {}) };
};

/**
 * The languages the student speaks, writes and reads (2026-10-28): each a list of one or more language
 * codes the section knows; null when one is missing or holds an unknown code.
 */
const KNOWS = ['speak', 'write', 'read'];
const setKnows = async (user, body = {}) => {
    const codes = new Set(languages().map((l) => l.code)), out = {};
    for (const k of KNOWS) {
        const list = Array.isArray(body[k]) ? [...new Set(body[k].map(String))] : [];
        if (!list.length || list.length > 30 || !list.every((c) => codes.has(c))) return null;
        out[k] = list;
    }
    const progress = await progressOf(user._id);
    progress.knows = out;
    await progress.save();
    return { knows: out };
};

/** The student's language, whether they chose it, and every language there is. */
// For a demo card, every language but its own two is shown locked, as being worked on (demoLangs above).
const languageView = (progress) => ({
    language: infoOf(languageOf(progress)), languageChosen: !!progress.language,
    // Then the languages on their way (courses.js COMING — Tulu, 2026-12-26: "in both I speak and I want to learn"): shown
    // as a language spoken too, "working on it", not to be chosen — the lessons' meanings and tips are not written in it.
    languages: [...(isDemo(progress) ? languages().map((l) => (demoLangs().includes(l.code) ? l : { ...l, locked: true, soon: true })) : languages()),
        ...require('./courses').comingCourses().map((c) => ({ code: c.code, name: c.name, native: c.native, locale: c.locale, group: c.group, mark: c.mark, locked: true, soon: true }))]
});

/** Choose the language meanings and translations are shown in. */
const setLanguage = async (user, code) => {
    if (!languages().some((l) => l.code === code)) return null;
    const progress = await progressOf(user._id);
    noteDemo(user);
    if (isDemo(progress) && !demoLangs().includes(code)) return { error: WORKING_ON_IT(infoOf(code).name) };
    if (code === progress.course) return { error: `You are learning ${courseInfo(code).name}. Choose another language, or change your course first.` };
    progress.language = code;
    await progress.save();
    return languageView(progress);
};

/**
 * A demo card that has not begun (2026-11-19): an English speaker learning Kannada — the first two of demoLangs —
 * so a presentation opens on the course whose voices are ready, with nothing to choose first. Only what is not set
 * yet: a language already chosen, or a course already started, is left alone (and comes back after a reset).
 */
const presetDemo = async (user) => {
    if (!user?._id || !require('../services/fullAccess').hasFullAccess(user)) return;
    const [speak, learn] = demoLangs();
    const progress = await progressOf(user._id);
    let changed = false;
    if (speak && !progress.language && languages().some((l) => l.code === speak) && speak !== progress.course) { progress.language = speak; changed = true; }
    if (learn && !placedLevel(progress) && courseOf(progress) !== learn && courseCodes().includes(learn) && (learn === 'en' || learn !== languageOf(progress))) {
        progress.course = learn === 'en' ? null : learn;
        if (learn !== 'en' && !progress.courseStart?.[learn]) {
            progress.courseStart = { ...(progress.courseStart || {}), [learn]: 'beginner' };
            progress.markModified('courseStart');
        }
        await retier(progress);
        await carryPlan(progress);
        changed = true;
    }
    // Half of the section it is in counts as done (the owner, 2026-12-21: every demo card opens at 50%,
    // services/demoProgress.js): the first half of its path, `carried` — done, with no score of its own.
    if (placedLevel(progress)) {
        const lessons = await lessonsFor(progress);
        const level = currentLevel(lessons, progress);
        const walk = pathOrder(lessons.filter((l) => l.level === level));
        const target = require('../services/demoProgress').halfOf(walk.length);
        let done = walk.filter((l) => isDone(progress, l._id)).length;
        for (const l of walk) {
            if (done >= target) break;
            if (isDone(progress, l._id)) continue;
            const e = lessonEntry(progress, l._id);
            if (e) Object.assign(e, { status: 'completed', step: 'done', completedAt: new Date(), carried: true });
            else progress.lessons.push({ lessonId: l._id, module: l.module, level: l.level, status: 'completed', step: 'done', completedAt: new Date(), carried: true });
            done++; changed = true;
        }
    }
    if (changed) await progress.save();
};

/** Today so far: XP earned here and lessons completed, for the daily quests. */
const todayOf = async (userId, progress) => {
    const XpTransaction = require('../rewards/models/XpTransaction');
    const since = startOfDay(dayKey());
    const [r] = await XpTransaction.aggregate([{ $match: { userId: new mongoose.Types.ObjectId(idOf(userId)), source: { $regex: '^linguistic_' }, createdAt: { $gte: since } } }, { $group: { _id: null, xp: { $sum: '$amount' } } }]);
    return { xp: r?.xp || 0, lessons: progress.lessons.filter((l) => l.completedAt && l.completedAt >= since).length };
};

/** A module's lessons at every level, with what is open and what is done. */
const moduleView = async (user, module) => {
    const [progress, config] = await Promise.all([progressOf(user._id), getConfig()]);
    const lessons = await lessonsFor(progress);
    const { lessonOpen, levelOpen } = access(lessons, progress);
    return {
        module, label: MODULE_LABEL[module], level: currentLevel(lessons, progress), placement: progress.placement,
        levels: LEVELS.map((l) => ({
            level: l, label: LEVEL_LABEL[l], open: levelOpen[module][l], passingScore: config.passingScore[l],
            lessons: lessons.filter((x) => x.module === module && x.level === l).map((x) => {
                const e = lessonEntry(progress, x._id);
                return { id: idOf(x._id), title: x.title, summary: x.summary, order: x.order, direction: x.direction || null, open: lessonOpen.get(idOf(x._id)), status: e?.status || 'new', step: e?.step || 'learn', bestScore: e?.bestScore ?? null, attempts: e?.attempts || 0 };
            })
        }))
    };
};

module.exports = {
    numberCertificates,
    MODULE_LABEL, LEVEL_LABEL, grammarOf, publishedLessons, progressOf, access, currentLevel, publicLesson, touchLesson, noteMistake, saveAttempt, pay,
    checkPractice, submitQuiz, submitTalk, submitWriting, saveSpeaking, placementPublic, submitPlacement, placementLevel, dailyQuestions, rebuildDaily,
    sizedDays, paceOf,
    versionOf, changedSince, noteOpenAll, noteAllCourses, noteDemo, presetDemo, opensAll, startJump, jumpOf, entryAllowed, startUnitJump, unitJumpAllowed, rightAnswerOf, dashboard, moduleView, pathView, notesOf, withAnswerSay, setKnows, withSays, soundsIn, openChest, openMistakes, setPlan, autoPlan, AUTO_DAYS, roadmapView, planChoices, PLAN_DAYS, forStudent, lessonsFor, serve, setCourse, courseView, placedLevel, inCourse, checkQuizAnswer, bankFor, bankWords, setLanguage, chooseLevel, setGoal, setAbout, GOALS, REASONS, languageView, localize, languageOf, findQuestion, judge, streakOf, pointsOf, lessonEntry, isDone, publicQuestion, quizOf, certificateNumber, checkLevel
};
