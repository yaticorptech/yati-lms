/**
 * Courses in the other languages (asked 2026-10-23): a student can learn any
 * language there are words and sentences for, from their own language — a
 * Hindi speaker learning Kannada, a Kannada speaker learning Japanese. Such a
 * course is Vocabulary and Translation, Beginner to Advanced; its levels and
 * certificates are its own, apart from the English course.
 */
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { connect, makeUser, makeAdmin, startApp, cleanup, fakeDrive } = require('../helpers');
const { LinguisticLesson } = require('../../src/linguistic/models');
const svc = require('../../src/linguistic/service');
const courses = require('../../src/linguistic/courses');
const { unlockIds, moveCourse } = require('./unlock');
/** A level's lessons along the path (topic units, 2026-10-24). */
const lessonsOf = (level) => level.units.flatMap((u) => u.lessons.filter((x) => !x.stop));

let app, hindi, kannada, admin, api, knApi, adminApi;
const others = [];
before(async () => {
    await connect();
    app = startApp({ mount: '/api/linguistic', router: require('../../src/linguistic') });
    hindi = await makeUser('Ling Course Hindi'); kannada = await makeUser('Ling Course Kannada'); admin = await makeAdmin('Ling Course');
    api = app.call(hindi.token); knApi = app.call(kannada.token); adminApi = app.call(admin.token);
    await require('../../src/linguistic/seed').ensureSeeded();
});
after(async () => {
    await require('../../src/models/Admin').deleteMany({ _id: admin.admin._id });
    await cleanup([hindi.user, kannada.user, ...others], app.server);
});

/** The answers to a lesson's quiz, worked out here as the server would (the student never sees them). */
const answersFor = async (id, language) => {
    const lesson = svc.serve(await LinguisticLesson.findById(id).lean(), { language });
    return Object.fromEntries(svc.quizOf(lesson).map((q) => [q.id, svc.rightAnswerOf(lesson, q)]));
};
const KANNADA = /[ಀ-೿]/, DEVANAGARI = /[ऀ-ॿ]/, JAPANESE = /[぀-ヿ一-鿿]/;

describe('courses', () => {
    test('every language with words and sentences is a course; English by default', async () => {
        const d = (await api('GET', '/')).body;
        assert.equal(d.course.code, 'en');
        assert.equal(d.courses.length, 22, 'Tulu too since 2026-12-26');
        assert.deepEqual(d.courses.slice(0, 3).map((c) => c.code), ['en', 'kn', 'hi']);
        assert.ok(d.courses.find((c) => c.code === 'ja' && !c.full));
    });

    test('choosing one: not an unknown language, not the one you speak, a real level', async () => {
        assert.equal((await api('POST', '/language', { language: 'hi' })).status, 200);
        assert.equal((await api('POST', '/course', { course: 'xx' })).status, 400);
        assert.equal((await api('POST', '/course', { course: 'hi' })).status, 400, 'Hindi is their own');
        assert.equal((await api('POST', '/course', { course: 'kn', start: 'expert' })).status, 400);
        const r = await api('POST', '/course', { course: 'kn', start: 'beginner' });
        assert.equal(r.status, 200);
        assert.deepEqual([r.body.course.code, r.body.course.name, r.body.started], ['kn', 'Kannada', true]);
        assert.equal((await api('POST', '/language', { language: 'kn' })).status, 400, 'nor can they say they speak the language they learn');
    });

    test('one language only (2026-10-27): once a course is started, another is refused', async () => {
        for (const course of ['en', 'ja']) {
            const r = await api('POST', '/course', { course });
            assert.equal(r.status, 400, course);
            assert.match(r.body.message, /You are learning Kannada\. Finish all its sections, then choose your next language\./);
        }
        assert.equal((await api('GET', '/')).body.course.code, 'kn', 'still Kannada');
        // An English lesson's link (an old one, or the Writing tab's) says so, for the page to go to the path instead.
        const en = await LinguisticLesson.findOne({ seedKey: 'vocab-beginner-2' }).select('_id').lean();
        const r = await api('GET', `/lessons/${en._id}`);
        assert.deepEqual([r.status, r.body.code], [404, 'NOT_IN_COURSE']);
    });

    test('the course path: Vocabulary and Translation only, Beginner open', async () => {
        const path = (await api('GET', '/path')).body;
        assert.equal(path.course.code, 'kn');
        const modules = new Set(path.levels.flatMap((l) => lessonsOf(l).filter((x) => x.review !== 'comic').map((x) => x.module)));
        // And the Level review's story (more.js, 2026-11-14: six lessons a unit) — the only reading.
        // And the new sections' conversations (2026-11-14).
        assert.deepEqual([...modules].sort(), ['reading', 'speaking', 'translation', 'vocabulary']);
        // And the picture stories in Kannada, in Advanced (2026-11-02); the second a story film since 2026-11-07.
        assert.deepEqual(lessonsOf(path.levels.find((l) => l.level === 'advanced')).filter((x) => x.review === 'comic').map((x) => x.title), ['ಚಿತ್ರಕಥೆ: ಹಂಚಿಕೊಂಡ ಬಾವಿ', 'ಕಥಾಚಿತ್ರ: ಎಲ್ಲವನ್ನೂ ಬದಲಿಸಿದ ಅಪರಿಚಿತ', 'ಚಿತ್ರಕಥೆ: ರಸ್ತೆ ಮತ್ತು ಆಲದ ಮರ', 'ಚಿತ್ರಕಥೆ: ಪ್ರಾಮಾಣಿಕ ದೋಣಿಯವನು']);
        assert.equal(path.levels.find((l) => l.level === 'beginner').open, true);
        assert.equal(path.levels.find((l) => l.level === 'advanced').open, false);
        assert.deepEqual(path.levels[0].units.map((u) => u.title), ['Letters', 'Family', 'Food, size and feelings', 'School and friends', 'Read and write', 'Getting around', 'Weather', 'Time and days', 'My day', 'Level review'], 'the same units as English, the Kannada letters first (2026-10-31)');
        assert.deepEqual(path.levels[0].units[0].lessons.map((x) => x.title), ['All letters', 'Letters test', 'Letters: Vowels', 'Letters: Consonants 1', 'Letters: Consonants 2', 'Letters: ಕ ಖ with vowel signs', 'Letters: Joined letters 1: ಕ್ಕ ತ್ತ ಪ್ಪ', 'Letters: Joined letters 2: ಕ್ರ ಪ್ರ ತ್ರ'], 'the varnamala, first all on one page, then its test (2026-11-13), then the lessons — the joined letters too (2026-11-16)');
        // Family's More words and More sentences (2026-11-17: six lessons in Family too).
        assert.deepEqual(path.levels[0].units[1].lessons.map((x) => x.stop || x.review || x.module), ['vocabulary', 'more', 'chest', 'translation', 'more', 'hear', 'practice', 'unit']);
        assert.ok(lessonsOf(path.levels[0]).some((x) => /write in Kannada/.test(x.title)));
    });

    test('a vocabulary lesson: Kannada words, their meanings in Hindi, questions both ways', async () => {
        const path = (await api('GET', '/path')).body;
        const first = path.levels[0].units[1].lessons[0];
        // Past the Kannada letters (the first unit since 2026-10-31), as a student who learnt them.
        await unlockIds(hindi.user, [first.id]);
        const l = (await api('GET', `/lessons/${first.id}`)).body;
        assert.deepEqual([l.target, l.targetName, l.language], ['kn', 'Kannada', 'hi']);
        assert.equal(l.words.length, 4, 'the first unit\'s half of the topic\'s words');
        for (const w of l.words) { assert.match(w.word, KANNADA); assert.match(w.kannada, DEVANAGARI); }
        // Asked in the language they know (Hindi), answered in the one they learn (Kannada) — 2026-10-24.
        const prompts = l.quiz.map((q) => q.prompt).join('\n');
        assert.match(prompts, /"[ಀ-೿, ]+" का अर्थ क्या है\?/, 'what a Kannada word means, asked in Hindi');
        assert.match(prompts, /किस शब्द का अर्थ "[ऀ-ॿ, ]+" है\?/, 'which word means a Hindi meaning, asked in Hindi');
        const which = l.quiz.find((q) => /किस शब्द/.test(q.prompt));
        assert.ok(which.options.every((o) => KANNADA.test(o)), 'its choices are Kannada words');
        // Picture, spell and hear questions are worded by the app in the student's language (student sayScreens.js);
        // their prompt here is only the English fallback.
        const worded = l.quiz.filter((q) => !['picture', 'letters', 'hear'].includes(q.type)).map((q) => q.prompt);
        assert.ok(!worded.some((p) => /[A-Za-z]{3}/.test(p)), `no English in the questions: ${worded.filter((p) => /[A-Za-z]{3}/.test(p)).join(' | ')}`);
        assert.ok(!l.quiz.some((q) => 'answer' in q), 'no answers sent ahead');
    });

    test('each level has four reviews, locked until the unit’s lessons are done; Listen and pick asks by sound', async () => {
        const path = (await api('GET', '/path')).body;
        const unitEnd = path.levels[0].units[1].lessons.at(-1);
        assert.deepEqual([unitEnd.title, unitEnd.open], ['Unit review', false], 'each unit ends with its review');
        const levelReview = path.levels[0].units.at(-1);
        // With its new story (2026-11-14: six lessons a unit).
        assert.deepEqual(levelReview.lessons.map((l) => [l.title, l.open]), [['Word review', false], ['Listen and pick', false], ['Story: A day at the fair', false], ['Sentence review', false], ['Level checkpoint', false], ['Beginner assessment', false]], 'and the assessment that opens Advanced (2026-10-29)');
        const byTitle = (t) => levelReview.lessons.find((l) => l.title === t).id;
        const listen = svc.serve(await LinguisticLesson.findById(byTitle('Listen and pick')).lean(), { language: 'hi' });
        const q = svc.quizOf(listen)[0];
        assert.match(q.say, KANNADA); assert.equal(q.sayLang, 'kn-IN'); assert.ok(q.options.includes(q.answer));
        assert.deepEqual(Object.keys(svc.publicQuestion(q, 's')).sort(), ['audio', 'id', 'meaning', 'options', 'prompt', 'promptEn', 'say', 'sayLang', 'type']);
        assert.equal(q.prompt, 'सुनिए, और जो शब्द सुनाई दे उसे चुनिए', 'asked in Hindi');
        const check = svc.serve(await LinguisticLesson.findById(byTitle('Level checkpoint')).lean(), { language: 'hi' });
        assert.deepEqual([...new Set(check.quiz.map((x) => x.direction))].sort(), ['en-kn', 'kn-en'], 'both directions');
    });

    test('finishing Beginner: a Kannada certificate, and the English course untouched', async () => {
        for (let guard = 0; guard < 120; guard++) {
            const path = (await api('GET', '/path')).body;
            const next = lessonsOf(path.levels[0]).find((x) => x.open && x.status !== 'completed');
            if (!next) break;
            const r = await api('POST', `/lessons/${next.id}/quiz`, { answers: await answersFor(next.id, 'hi') });
            assert.equal(r.body.passed, true, `${next.title} passed`);
        }
        // Two certificates only (2026-11-18): with Sections 2 and 3 finished too, the last lesson again earns the Beginner one.
        const done = await svc.progressOf(hindi.user._id);
        done.levelsCompleted.push(...['elementary', 'intermediate'].map((level) => ({ level, completedAt: new Date(), average: 90, course: 'kn' })));
        await done.save();
        const lastOne = lessonsOf((await api('GET', '/path')).body.levels[0]).filter((x) => x.status === 'completed').at(-1);
        assert.equal((await api('POST', `/lessons/${lastOne.id}/quiz`, { answers: await answersFor(lastOne.id, 'hi') })).body.certificate?.level, 'beginner');
        const path = (await api('GET', '/path')).body;
        const beginner = path.levels.find((l) => l.level === 'beginner');
        assert.equal(beginner.complete, true);
        // On the path at the end of Section 3 (Beginner's last); numbered in the student's one series (2026-11-11).
        const third = path.levels.find((l) => l.level === 'intermediate');
        assert.match(third.cert?.certificate?.number || '', /^YATI[^-]+-\d{3,}$/, 'the Beginner certificate, at the end of Section 3');
        assert.equal(path.levels.find((l) => l.level === 'elementary').open, true, 'its assessment passed with the rest: the next section opens (Daily life, 2026-11-14)');

        const certs = (await api('GET', '/certificates')).body.certificates;
        assert.deepEqual(certs.map((c) => [c.level, c.course, c.courseName]), [['beginner', 'kn', 'Kannada']]);
        // A download needs Drive linked (2026-11-05).
        const drive = fakeDrive();
        try {
            assert.equal((await api('GET', '/certificates/beginner/pdf?course=kn')).status, 409, 'not before Drive is linked');
            drive.link(hindi.user._id);
            const pdf = await api('GET', '/certificates/beginner/pdf?course=kn');
            assert.equal(pdf.status, 200);
            assert.equal((await api('GET', '/certificates/beginner/pdf?course=en')).status, 404);
        } finally { drive.restore(); }

        // A student who had begun two courses before 27 Oct, back in English: its own path, nothing completed there, not started.
        await moveCourse(hindi.user, 'en');
        const back = (await api('GET', '/')).body;
        assert.deepEqual([back.course.code, back.started], ['en', false]);
        const en = (await api('GET', '/path')).body;
        assert.ok(lessonsOf(en.levels[0]).some((x) => x.module === 'grammar'));
        assert.equal(en.levels.find((l) => l.level === 'beginner').complete, false);
        // And to Kannada again: still where they were.
        await moveCourse(hindi.user, 'kn');
        assert.equal((await api('GET', '/path')).body.levels.find((l) => l.level === 'beginner').complete, true);
    });

    test('a unit\'s treasure chest: opened once for bonus XP, once the lesson before it is done', async () => {
        const before = (await api('GET', '/path')).body.levels[0].units[1].lessons.find((n) => n.stop === 'chest');
        assert.deepEqual([before.open, before.status], [true, 'new']);
        const r = await api('POST', '/chest/beginner-1');
        assert.equal(r.status, 200, JSON.stringify(r.body));
        assert.equal(r.body.opened, true); assert.ok(r.body.xp > 0, 'bonus XP');
        assert.equal((await api('POST', '/chest/beginner-1')).status, 409, 'once');
        assert.equal((await api('POST', '/chest/advanced-1')).status, 404, 'Advanced has tracks, no chests (2026-10-29)');
        assert.equal((await api('POST', '/chest/nowhere-9')).status, 404);
        const after = (await api('GET', '/path')).body.levels[0].units[1].lessons.find((n) => n.stop === 'chest');
        assert.equal(after.status, 'completed');
    });

    test('the daily challenge is about the course’s words', async () => {
        const d = (await api('GET', '/daily')).body;
        assert.ok(d.questions.length > 0);
        for (const q of d.questions) {
            assert.ok(/[ऀ-ॿ]/.test(q.prompt) && !/[A-Za-z]{3}/.test(q.prompt), `asked in Hindi: ${q.prompt}`);
            assert.ok(KANNADA.test(q.prompt) || q.options.every((o) => KANNADA.test(o)), `about Kannada words: ${q.prompt}`);
        }
    });

    test('a Kannada speaker learning Japanese: write Japanese from Kannada, read it back', async () => {
        assert.equal((await knApi('POST', '/language', { language: 'kn' })).status, 200);
        assert.equal((await knApi('POST', '/course', { course: 'ja' })).body.started, true, 'from scratch: Beginner');
        const path = (await knApi('GET', '/path')).body;
        const lessons = lessonsOf(path.levels[0]).filter((x) => x.module === 'translation');
        assert.ok(lessons.every((x) => !x.open), 'along the path: the unit\'s Words come first');
        await unlockIds(kannada.user, lessons.map((x) => x.id));
        // (A topic's own lessons: a unit's More sentences, 2026-11-18 in every course, mix reading and writing.)
        const write = lessons.find((x) => x.direction === 'kn-en' && x.review !== 'more'), read = lessons.find((x) => x.direction === 'en-kn' && x.review !== 'more');
        assert.ok(write && read, 'both directions');

        const w = (await knApi('GET', `/lessons/${write.id}`)).body;
        assert.deepEqual([w.target, w.language], ['ja', 'kn']);
        const item = w.items.find((i) => !i.open);
        assert.match(item.source, KANNADA);
        const doc = svc.serve(await LinguisticLesson.findById(write.id).lean(), { language: 'kn' });
        const model = doc.items.find((i) => i.id === item.id).model;
        assert.match(model, JAPANESE);
        const ok = (await knApi('POST', `/lessons/${write.id}/check`, { section: 'items', id: item.id, given: model })).body;
        assert.equal(ok.verdict, 'exact');
        const wrong = (await knApi('POST', `/lessons/${write.id}/check`, { section: 'items', id: item.id, given: 'こんにちは' })).body;
        assert.equal(wrong.correct, false);

        const r = (await knApi('GET', `/lessons/${read.id}`)).body;
        const ri = r.items.find((i) => !i.open);
        assert.match(ri.source, JAPANESE);
        const rdoc = svc.serve(await LinguisticLesson.findById(read.id).lean(), { language: 'kn' });
        assert.match(rdoc.items.find((i) => i.id === ri.id).model, KANNADA);
        // Japanese with no tiles cut for it is typed, never one tile holding the whole answer.
        for (const x of [...w.items, ...r.items]) if (x.bank) assert.ok(x.bank.length > 1, `${x.id}: a real word bank`);
    });

    test('every course lesson builds, in every language a student can speak', () => {
        for (const stub of courses.stubs()) {
            for (const helper of courses.courseCodes().filter((c) => c !== stub.course)) {
                const l = courses.build(stub, helper);
                const n = stub.module === 'vocabulary' ? l.words.length : l.items.length + l.quiz.length;
                assert.ok(n > 0, `${stub.seedKey} from ${helper}`);
            }
        }
    });

    test('the next language (2026-10-28): only once every section of the one learnt is finished; then that one is kept until it is finished too', async () => {
        const s = await makeUser('Ling Course Next');
        others.push(s.user);
        const sApi = app.call(s.token);
        assert.equal((await sApi('POST', '/language', { language: 'hi' })).status, 200);
        assert.equal((await sApi('POST', '/course', { course: 'kn', start: 'beginner' })).status, 200);
        const progress = await svc.progressOf(s.user._id);
        progress.levelsCompleted.push({ level: 'beginner', completedAt: new Date(), average: 90, course: 'kn' }, { level: 'intermediate', completedAt: new Date(), average: 90, course: 'kn' });
        await progress.save();
        let d = (await sApi('GET', '/')).body;
        assert.equal(d.courseDone, false);
        const early = await sApi('POST', '/course', { course: 'ja' });
        assert.equal(early.status, 400, 'two of three sections done: not yet');
        assert.match(early.body.message, /Finish all its sections/);
        const again = await svc.progressOf(s.user._id);
        // And the sections added on 2026-11-14, and Sections 6–10 (2026-11-17).
        again.levelsCompleted.push(...['elementary', 'advanced', 'professional', 'everyday', 'services', 'workplace', 'opinions', 'society'].map((level) => ({ level, completedAt: new Date(), average: 90, course: 'kn' })));
        await again.save();
        d = (await sApi('GET', '/')).body;
        assert.equal(d.courseDone, true, 'Kannada finished');
        assert.equal(d.courses.find((c) => c.code === 'kn').done, true);
        const next = await sApi('POST', '/course', { course: 'ja', start: 'beginner' });
        assert.equal(next.status, 200, 'the next language');
        assert.deepEqual([next.body.course.code, next.body.courseDone], ['ja', false]);
        const back = await sApi('POST', '/course', { course: 'en' });
        assert.equal(back.status, 400, 'Japanese begun: kept until it is finished');
        assert.match(back.body.message, /You are learning Japanese\./);
        assert.equal((await sApi('GET', '/')).body.course.code, 'ja');
    });

    test('Bhagyashree\'s two accounts (2026-10-28) change the language they learn without finishing it; no one else does', async () => {
        const s = await makeUser('Ling Course Free');
        others.push(s.user);
        const sApi = app.call(s.token);
        assert.equal((await sApi('POST', '/language', { language: 'hi' })).status, 200);
        assert.equal((await sApi('POST', '/course', { course: 'kn', start: 'beginner' })).status, 200);
        assert.equal((await sApi('POST', '/course', { course: 'ja' })).status, 400, 'an ordinary card: Kannada is kept');
        assert.equal((await sApi('GET', '/')).body.freeCourse, undefined);
        // The same student, as one of her cards (written with spaces, as some are stored).
        for (const [cardNumber, course] of [['2401 0004 5056', 'ja'], ['240100019423', 'en']]) {
            const r = await svc.setCourse({ _id: s.user._id, cardNumber }, course, 'beginner');
            assert.equal(r.error, undefined, `${cardNumber} to ${course}`);
            assert.deepEqual([r.course.code, r.freeCourse], [course, true]);
        }
        assert.equal((await svc.dashboard({ ...s.user.toObject?.() ?? s.user, cardNumber: '240100045056' })).freeCourse, true, 'the dashboard opens her picker');
    });

    test('administrators manage the English lessons; the course stubs are not in their list', async () => {
        const r = await adminApi('GET', '/admin/lessons');
        assert.equal(r.status, 200);
        assert.ok(r.body.lessons.length > 0);
        assert.ok(!r.body.lessons.some((l) => String(l.seedKey || '').includes(':') || l.course), 'no course stubs');
    });
});
