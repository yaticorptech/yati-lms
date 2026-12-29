/**
 * Beginner from scratch (asked 2026-10-31: "give the basics like the varnamala of every language, like ABCD in
 * English"): every course's Beginner starts with a Letters unit — a lesson for each group of the language's letters,
 * each letter with its sound in English letters; matched to its sound; then a quiz in the student's own language.
 */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const alphabet = require('../../src/linguistic/alphabet');
const { groupsOf } = require('../../src/linguistic/content/letters');
const courses = require('../../src/linguistic/courses');
const svc = require('../../src/linguistic/service');
const { gradeQuestion } = require('../../src/linguistic/check');
const { connect, makeUser, startApp, cleanup } = require('../helpers');
const { before, after } = require('node:test');

const lessonOf = (key, helper) => ({ ...alphabet.build(alphabet.stubs().find((s) => s.seedKey === key), helper), _id: `x-${key}` });

describe('the Letters unit', () => {
    test('every course has its letters, each with a sound, no two the same in a lesson', () => {
        for (const code of courses.courseCodes()) {
            const groups = groupsOf(code);
            assert.ok(groups.length >= 3, `${code}: groups`);
            for (const g of groups) {
                assert.ok(g.letters.length >= 4, `${code} ${g.id}`);
                const says = g.letters.map((l) => l.say);
                assert.equal(new Set(says).size, says.length, `${code} ${g.id}: sounds told apart`);
                assert.ok(g.letters.every((l) => l.char && l.say), `${code} ${g.id}: each letter and its sound`);
            }
        }
        assert.deepEqual(groupsOf('kn')[0].letters.slice(0, 4).map((l) => `${l.char} ${l.say}`), ['ಅ a', 'ಆ ā', 'ಇ i', 'ಈ ī'], 'Kannada vowels');
        assert.deepEqual(groupsOf('hi')[3].letters.slice(0, 3).map((l) => `${l.char} ${l.say}`), ['का kaa', 'कि ki', 'की kii'], 'the barakhadi');
        assert.equal(groupsOf('en')[0].letters[0].example, 'A is for apple.');
        assert.deepEqual(groupsOf('ja')[0].letters.slice(0, 6).map((l) => l.say), ['a', 'i', 'u', 'e', 'o', 'ka']);
        // What the voice is given (2026-10-31, "the correct pronunciation"): an English letter's name; a Korean letter with its vowel.
        assert.deepEqual(groupsOf('en')[0].letters.slice(0, 3).map((l) => l.speak), ['a', 'b', 'c'], 'the small letter: said once, by its name (2026-11-07; "ee" was read "E, E", a capital alone "capital E", "S." as "Saint")');
        assert.deepEqual(groupsOf('ko')[0].letters.slice(0, 3).map((l) => l.speak), ['가', '나', '다']);
        assert.deepEqual(groupsOf('ko')[1].letters.slice(0, 3).map((l) => l.speak), ['아', '야', '어']);
        assert.equal(groupsOf('kn')[0].letters[0].speak, undefined, 'a Kannada letter is said as it is');
        // Chinese (2026-12-04, "the correct letters for the Chinese learner"): the pinyin initials and finals, each heard as its example character.
        assert.deepEqual(groupsOf('zh').map((g) => g.id), ['initials', 'finals', 'tones', 'numbers', 'first-1', 'first-2']);
        assert.deepEqual(groupsOf('zh')[0].letters.filter((l) => ['b', 'zh', 'w'].includes(l.char)).map((l) => `${l.char} ${l.say} ${l.pinyin} ${l.speak}`), ['b bwo 玻 bō 玻', 'zh jrr 知 zhī 知', 'w woo 乌 wū 乌']);
        assert.deepEqual(groupsOf('zh')[1].letters.filter((l) => ['a', 'ü', 'ong'].includes(l.char)).map((l) => `${l.char} ${l.say} ${l.pinyin} ${l.speak}`), ['a aa 啊 ā 啊', 'ü yoo (round lips) 迂 yū 迂', 'ong oong 轰 hōng 轰']);
        assert.deepEqual([groupsOf('zh')[0].letters.length, groupsOf('zh')[1].letters.length], [23, 24], 'the whole Hanyu Pinyin scheme');
        assert.deepEqual(groupsOf('zh')[3].letters.map((l) => `${l.char}${l.pinyin}`), ['一1', '二2', '三3', '四4', '五5', '六6', '七7', '八8', '九9', '十10'], 'the numbers with their figures (2026-12-04)');
    });

    test('a lesson: its letters as cards, a ten-question quiz in the student\'s language, every answer among its choices', () => {
        // Letters with no words (Chinese tones, 2026-11-02 — every language's letters have words now): learnt by their sounds.
        const l = lessonOf('zh:letters-beginner-3', 'kn');
        assert.deepEqual([l.title, l.review, l.module, l.order, l.target], ['Letters: The four tones', 'letters', 'vocabulary', 0, 'zh']);
        assert.deepEqual(l.words[0], { word: '妈', kannada: 'mā (maa, 1st tone, high)', pos: '', example: '', locale: 'zh-CN' });
        const quiz = svc.quizOf(l);
        // Ten questions at least (2026-11-16): each of its five tones, then each again, another way.
        assert.equal(quiz.length, 10, 'each of its five tones, twice');
        assert.equal(new Set(quiz.map((q) => q.id)).size, 10, 'never the same question twice');
        assert.deepEqual([...new Set(quiz.map((q) => q.kind))].sort(), ['letterSound', 'listen', 'soundLetter']);
        assert.ok(quiz.every((q) => q.options.includes(q.answer) && new Set(q.options).size === q.options.length));
        assert.match(quiz.find((q) => q.kind === 'letterSound').prompt, /ಹೇಗೆ ಉಚ್ಚರಿಸಲಾಗುತ್ತದೆ/, 'asked in Kannada');
        const hear = quiz.find((q) => q.kind === 'listen');
        assert.deepEqual([hear.say, hear.sayLang], [hear.answer, 'zh-CN'], 'heard in Chinese');
        assert.equal(gradeQuestion(hear, hear.answer).correct, true);
    });

    test('Chinese pinyin (2026-12-05, "ask the question in English letters and the answer in Chinese, or the vice versa"): never "ui" asked with "ui" its answer', () => {
        const han = (s) => /\p{Script=Han}/u.test(s);
        const asked = (q) => q.prompt.match(/“(.+?)”/)?.[1] ?? q.meaning;
        const l = lessonOf('zh:letters-beginner-2', 'en');
        assert.deepEqual(l.words.filter((w) => ['ui', 'ü'].includes(w.word)).map((w) => `${w.word} ${w.kannada}`), ['ü 迂', 'ui 威'], 'matched with its character');
        const quiz = svc.quizOf(l);
        assert.match(quiz.find((q) => q.kind === 'letterSound').prompt, /^Which Chinese character goes with “/);
        for (const q of quiz) {
            assert.notEqual(han(asked(q)), han(q.answer), `${q.prompt}: asked and answered in two scripts`);
            assert.ok(q.options.every((o) => han(o) === han(q.answer)), `${q.prompt}: its choices in the answer's script`);
        }
        const exam = alphabet.build(alphabet.stubs().find((s) => s.course === 'zh' && s.review === 'lettersExam'), 'en');
        const qs = [1, 2, 3].flatMap((k) => alphabet.examOf(exam, `seed${k}`)).filter((q) => /~(char|pinyin)$/.test(q.id));
        assert.deepEqual([...new Set(qs.map((q) => q.id.split('~')[2]))].sort(), ['char', 'pinyin'], 'both ways, in turn');
        for (const q of qs) {
            assert.notEqual(han(asked(q)), han(q.answer), `${q.prompt}: asked and answered in two scripts`);
            assert.ok(q.keys.includes(q.answer) && q.keys.every((k) => han(k) === han(q.answer)), `${q.prompt}: a keyboard of the answer's script`);
            assert.ok(!han(q.meaning) && q.meaning !== q.answer, '"can\'t hear it" shows its pinyin, not the answer');
        }
        const yi = alphabet.examOf(exam, 'seed1').concat(alphabet.examOf(exam, 'seed2'), alphabet.examOf(exam, 'seed3'));
        const shown = yi.find((q) => q.id.endsWith('~pinyin') && ['y', 'i'].includes(q.answer));
        if (shown) assert.deepEqual([shown.answer, ...shown.accepted].sort(), ['i', 'y'], '衣 is y or i');
    });

    test('English (2026-10-31, "not the matching question — one word, like A for apple, for every letter"): each letter with its word and picture; the quiz asks "A is for …" and "… is for 🍎 apple"', () => {
        // A–Z (the letter pairs, vowel teams and blends after them, 2026-11-14, have their own test in more.test.js).
        const all = groupsOf('en').slice(0, 3).flatMap((g) => g.letters);
        assert.equal(all.length, 26);
        assert.ok(all.every((l) => l.word && l.pic && l.word[0].toUpperCase() === l.char), 'every letter, its word starting with it');
        assert.ok(all.every((l) => l.sentence && l.sentence.toLowerCase().includes(l.word.toLowerCase())), 'and a sentence using its word');
        const l = lessonOf('letters-beginner-1', 'kn');
        assert.deepEqual([l.words[0].word, l.words[0].pic, l.words[0].for, l.words[0].forSay], ['A', '🍎', 'apple', 'a for apple'], 'said "a for apple": the letter once, by its name (2026-11-07)');
        assert.match(l.learn.intro, /A for apple/);
        const quiz = svc.quizOf(l);
        // Ten at least (2026-11-16): its nine letters, then one again, the other way.
        assert.equal(quiz.length, 10, 'one for each of its nine letters, and one more');
        assert.equal(new Set(quiz.map((q) => q.id)).size, 10, 'never the same question twice');
        assert.deepEqual([...new Set(quiz.map((q) => q.kind))].sort(), ['letterWord', 'wordLetter'], 'no matching of sounds');
        assert.ok(quiz.every((q) => q.options.includes(q.answer) && new Set(q.options).size === q.options.length));
        const word = quiz.find((q) => q.kind === 'letterWord');
        // Asked in the student's language (2026-11-02, "change the way of the question" — not "H is for …").
        assert.match(word.prompt, /^“[A-I]” ಅಕ್ಷರದಿಂದ ಶುರುವಾಗುವ ಪದ ಯಾವ ವಾಕ್ಯದಲ್ಲಿದೆ\?$/);
        assert.ok(word.options.every((o) => /^\S+ [A-Z].+\.$/.test(o)), `a sentence to choose, not one word (${word.options})`);
        assert.match(quiz.find((q) => q.kind === 'wordLetter').prompt, /^“[\w ]+” ಯಾವ ಅಕ್ಷರದಿಂದ ಶುರುವಾಗುತ್ತದೆ\? \S+ [A-Z].+\.$/);
        const inEnglish = svc.quizOf(lessonOf('letters-beginner-1', 'en'));
        assert.match(inEnglish.find((q) => q.kind === 'letterWord').prompt, /^Which sentence has a word that starts with “[A-I]”\?$/);
        assert.match(inEnglish.find((q) => q.kind === 'wordLetter').prompt, /^Which letter does “[\w ]+” start with\? \S+ [A-Z].+\.$/);
        assert.equal(gradeQuestion(word, word.answer).correct, true);
        // The sentences to choose are read aloud as each is tapped (2026-11-12, the user: "why is this sentence's voice
        // not coming"): in English. The letters to choose too ("give the voice for this also"), each by its name once.
        assert.equal(word.optionsSay, 'en-IN');
        assert.equal(svc.publicQuestion(word, 'x').optionsSay, 'en-IN', 'sent to the app');
        const letter = svc.publicQuestion(quiz.find((q) => q.kind === 'wordLetter'), 'x');
        assert.equal(letter.optionsSay, 'en-IN');
        assert.deepEqual(Object.entries(letter.optionsSpeak).sort(), letter.options.map((o) => [o, o.toLowerCase()]).sort(), 'each letter said once by its name: "u" for U, not "capital U"');
    });
});

describe('A for apple in Kannada and Hindi (2026-11-02, "apply for all languages" — these two first)', () => {
    test('every letter has a word, with its picture and a sentence using it: one that starts with it, else (2026-11-04) one with it inside', () => {
        for (const code of ['kn', 'hi']) {
            const all = groupsOf(code).flatMap((g) => g.letters);
            // ka's vowel signs still every one (2026-11-04); the other consonants' with them (ಖ, ಗ ಘ… 2026-11-13) where an
            // everyday word has the syllable — the rest shown with their sound (twins.test.js).
            const ka = code === 'kn' ? 'ಕ' : 'क';
            assert.equal(all.filter((l) => !l.word && (!l.twin || l.char.startsWith(ka))).map((l) => l.char).join(' '), '', `${code}: every letter, vowel signs on ka too (2026-11-04, "give the word for that letter")`);
            for (const l of all.filter((x) => x.word)) {
                if (l.inside) assert.ok(l.word.includes(l.inside) && l.char.includes(l.inside) && !l.word.startsWith(l.char), `${code} ${l.char}: ${l.word} has it inside (${l.inside})`);
                else assert.ok(l.word.startsWith(l.char), `${code} ${l.char}: ${l.word} starts with it`);
                assert.ok(l.pic && l.wordSay && l.sentenceSay && l.sentenceEn, `${code} ${l.char}: its picture, sounds and meaning`);
                assert.ok(l.sentence.includes(l.word.slice(0, Math.max(2, l.word.length - 1))), `${code} ${l.char}: its sentence uses ${l.word}`);
            }
        }
    });

    test('a Kannada lesson: its cards, then "Which sentence has a word that starts with “ಕ”?" with sentences to choose; a letter with no word asked by its sound', () => {
        const l = lessonOf('kn:letters-beginner-2', 'en');
        const ka = l.words.find((w) => w.word === 'ಕ');
        assert.deepEqual([ka.for, ka.pic, ka.forSound, ka.forSay], ['ಕಪ್ಪೆ', '🐸', 'kappe', 'ಕ, ಕಪ್ಪೆ']);
        const quiz = svc.quizOf(l);
        assert.ok(quiz.every((q) => q.options.includes(q.answer) && new Set(q.options).size === q.options.length));
        const byWord = quiz.filter((q) => q.kind === 'letterWord');
        assert.ok(byWord.length > 0 && byWord.every((q) => /^Which sentence has a word that starts with “\S+”\?$/.test(q.prompt) && q.options.every((o) => /^\S+ .+\.$/.test(o))), 'a sentence to choose');
        assert.equal(quiz.filter((q) => ['letterSound', 'soundLetter', 'listen'].includes(q.kind)).length, 0, 'none by its sound: every letter has its word now (2026-11-04)');
        assert.match(l.learn.intro, /A for apple/);
    });

    test('a letter no word starts with (2026-11-04, "give the word for that letter"): a word with it inside, coloured on its card; asked "Which sentence has a word with “ಙ” in it?"', () => {
        const l = lessonOf('kn:letters-beginner-2', 'en');
        const nga = l.words.find((w) => w.word === 'ಙ');
        assert.deepEqual([nga.for, nga.pic, nga.inside, nga.forSound], ['ವಾಙ್ಮಯ', '📚', 'ಙ', 'vāṅmaya']);
        assert.ok(l.words.filter((w) => w.inside).length >= 3, 'ಙ ಞ ಣ ಥ…');
        // Whatever ten the quiz picks: each one inside a word is asked the new way, with only one sentence holding it.
        for (let seed = 0; seed < 12; seed++) {
            for (const q of svc.quizOf({ ...l, _id: `seed-${seed}` }).filter((x) => x.kind === 'letterIn')) {
                const w = l.words.find((x) => q.prompt.includes(`“${x.word}”`) && x.inside);
                assert.ok(w, q.prompt);
                assert.match(q.prompt, /^Which sentence has a word with “\S+” in it\?$/);
                assert.deepEqual(q.options.filter((o) => o.includes(w.inside)), [q.answer], `${q.prompt}: one sentence has it`);
            }
        }
        const kn = svc.quizOf(lessonOf('kn:letters-beginner-2', 'kn')).find((q) => q.kind === 'letterIn');
        assert.ok(!kn || /ಅಕ್ಷರ ಇರುವ ಪದ ಯಾವ ವಾಕ್ಯದಲ್ಲಿದೆ\?$/.test(kn.prompt), 'in the student\'s language');
    });
});

describe('A for apple in every language (2026-11-02, "make the last changes to all languages")', () => {
    const INI = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'], MED = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'];
    // A word starts with its letter: as written, in small letters, or (Korean) its first syllable made with it.
    const startsWith = (word, ch) => {
        if (word.toLocaleLowerCase().startsWith(ch.toLocaleLowerCase())) return true;
        const c = word.codePointAt(0) - 0xac00;
        return c >= 0 && c < 11172 && (INI[Math.floor(c / 588)] === ch || MED[Math.floor((c % 588) / 28)] === ch);
    };
    const LATIN = ['es', 'fr', 'de', 'pt'];
    // Not a draft language (Tulu, 2026-12-26): its letters have no words of their own yet.
    for (const code of require('../../src/linguistic/courses').courseCodes().filter((c) => c !== 'en' && !require('../../src/linguistic/languages').isDraft(c))) {
        test(`${code}: its letters with a word, a picture and a sentence using it`, () => {
            // Chinese: its numbers and first characters (its pinyin and tones are learnt by their sound).
            // The vowel-sign lessons (ಕ ಖ, ಗ ಘ… 2026-11-13): words where an everyday one starts with the syllable, tested below.
            const all = groupsOf(code).filter((g) => !String(g.id).startsWith('signs') && !['tones', 'initials', 'finals'].includes(g.id)).flatMap((g) => g.letters);
            const worded = all.filter((l) => l.word);
            // Every letter (2026-11-04), but those no everyday word has: Punjabi ਅਃ ਙ ਞ, Odia ଵ, Japanese ヲ (and among the
            // vowel signs, not counted here, Tamil கஂ and Punjabi ਕਂ).
            const left = { pa: 'ਅਃ ਙ ਞ', or: 'ଵ', ja: 'ヲ' };
            assert.equal(all.filter((l) => !l.word).map((l) => l.char).join(' '), left[code] || '', `${code}: every letter has a word`);
            for (const l of worded) {
                if (l.inside) assert.ok(l.word.toLocaleLowerCase().includes(l.inside.toLocaleLowerCase()) && (l.char.toLocaleLowerCase().includes(l.inside.toLocaleLowerCase()) || l.inside.toLocaleLowerCase().includes(l.char.toLocaleLowerCase())), `${code} ${l.char}: ${l.word} has it inside (${l.inside})`);
                else assert.ok(startsWith(l.word, l.char), `${code} ${l.char}: ${l.word} starts with it`);
                assert.ok(l.pic && l.sentence && l.sentenceEn, `${code} ${l.char}: its picture, sentence and meaning`);
                assert.ok(l.sentence.toLocaleLowerCase().includes(l.word.slice(0, Math.max(2, l.word.length - 1)).toLocaleLowerCase()), `${code} ${l.char}: its sentence uses ${l.word}`);
                assert.ok(l.wordSay && (LATIN.includes(code) || l.sentenceSay), `${code} ${l.char}: how it sounds in English letters`);
            }
            const quiz = svc.quizOf(lessonOf(`${code}:letters-beginner-1`, 'en'));
            assert.ok(quiz.every((q) => q.options.includes(q.answer) && new Set(q.options).size === q.options.length), `${code}: every answer among different choices`);
        });
    }
});

describe('every letter on one page (2026-10-31)', () => {
    let app, s, api;
    before(async () => {
        await connect();
        app = startApp({ mount: '/api/linguistic', router: require('../../src/linguistic') });
        await require('../../src/linguistic/seed').ensureSeeded();
        s = await makeUser('Ling Letters Chart');
        api = app.call(s.token);
    });
    after(async () => { await cleanup([s.user], app.server); });

    test('the course\'s letters, each with its sound; for Kannada the kagunita, each consonant with each vowel sign', async () => {
        assert.equal((await api('POST', '/language', { language: 'hi' })).status, 200);
        assert.equal((await api('POST', '/course', { course: 'kn', start: 'beginner' })).status, 200);
        const c = (await api('GET', '/letters')).body;
        assert.deepEqual([c.course.code, c.locale], ['kn', 'kn-IN']);
        assert.deepEqual(c.groups.map((g) => g.title), ['Vowels', 'Consonants 1', 'Consonants 2', 'ಕ ಖ with vowel signs', 'Joined letters 1: ಕ್ಕ ತ್ತ ಪ್ಪ', 'Joined letters 2: ಕ್ರ ಪ್ರ ತ್ರ']);
        assert.deepEqual(c.table.columns.slice(0, 4).map((x) => x.say), ['a', 'aa', 'i', 'ii']);
        const ka = c.table.rows[0];
        assert.deepEqual(ka.cells.slice(0, 4).map((x) => `${x.char} ${x.say}`), ['ಕ ka', 'ಕಾ kaa', 'ಕಿ ki', 'ಕೀ kii']);
        assert.deepEqual(c.table.rows.slice(-2).map((r) => r.say), ['ksha', 'jña'], 'ksha and jña too');
        assert.ok(c.table.rows.every((r) => r.cells.length === c.table.columns.length));
        const path = (await api('GET', '/path')).body;
        assert.deepEqual(path.levels[0].units[0].lessons[0], { id: 'letters-chart', stop: 'chart', type: 'chart', title: 'All letters', summary: 'Every letter on one page, with its sound. Tap one to hear it.', open: true, status: 'new' }, 'the first stop of the Letters unit');
    });
});
