/**
 * Nothing told twice in the English course (2026-12-01, the user: "test the English language … if the lessons are repeat in
 * same unit correct that, and if any story is repeat that also correct"): no two lessons of a unit with the same name, no
 * sentence review asking again what its unit's lessons just had, and no story or conversation telling another's again
 * ("My Morning" was "Ravi's Day"; the shoe-size help-desk call was Section 8's "Calling customer care"; the plastic-waste
 * meeting was "A Greener Campus"; the failed payment's education loan was Section 4's "At the bank").
 */
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { connect } = require('../helpers');
const svc = require('../../src/linguistic/service');
const { unitsOf } = require('../../src/linguistic/units');
const { SHOWN } = require('../../src/linguistic/levels');

const progressIn = (language) => ({ userId: new mongoose.Types.ObjectId(), course: 'en', language, lessons: [], levelsCompleted: [], plans: [] });

describe('the English course tells nothing twice', () => {
    const paths = {};
    before(async () => {
        await connect();
        await require('../../src/linguistic/seed').seed();
        for (const helper of ['en', 'kn']) {
            const progress = progressIn(helper);
            const lessons = await svc.lessonsFor(progress);
            paths[helper] = { progress, units: SHOWN.flatMap((level) => unitsOf(lessons.filter((x) => x.level === level)).map((u) => ({ ...u, level }))) };
        }
    });
    after(async () => { await mongoose.disconnect().catch(() => {}); });

    test('no two lessons of a unit have the same name (Advanced: "Listening: Making your case", not "Listening" twice)', () => {
        for (const helper of ['en', 'kn']) {
            for (const u of paths[helper].units) {
                const titles = u.lessons.map((l) => l.title);
                assert.equal(new Set(titles).size, titles.length, `${helper} ${u.level} "${u.title}": ${titles.join(' | ')}`);
            }
        }
    });

    test('a sentence review does not ask again the sentences its unit\'s lessons just had', () => {
        const { progress, units } = paths.kn;
        const unit = units.find((u) => u.lessons.some((l) => l.review === 'sentences') && u.lessons.some((l) => l.module === 'translation' && !l.review));
        assert.ok(unit, 'Advanced: the sentence review sits in a Translation unit');
        const key = (it) => `${it.source}|${it.model}`;
        const had = new Set(unit.lessons.filter((l) => l.module === 'translation' && !l.review).flatMap((l) => (svc.serve(l, progress).items || []).map(key)));
        const review = svc.serve(unit.lessons.find((l) => l.review === 'sentences'), progress);
        assert.ok(review.items.length > 0, 'the section\'s other sentences');
        assert.deepEqual(review.items.filter((it) => had.has(key(it))).map(key), []);
    });

    test('no story or conversation tells another\'s again: each title once, each of the repeated scenes in one story only', () => {
        const { progress, units } = paths.en;
        const stories = units.flatMap((u) => u.lessons.map((l) => {
            const s = svc.serve(l, progress), learn = s?.learn || {};
            const text = [learn.passage?.text, ...(learn.dialogue?.lines || []).map((x) => x.text)].filter(Boolean).join(' ');
            return text ? { title: learn.passage?.title || l.title, where: `${l.title} (${u.level})`, text } : null;
        })).filter(Boolean);
        assert.ok(stories.length > 100, `${stories.length} stories and conversations`);
        const titles = stories.map((x) => x.title.toLowerCase());
        assert.deepEqual(titles.filter((t, i) => titles.indexOf(t) !== i), [], 'each title once');
        const SCENES = {
            'a morning: up at six, teeth, a glass of milk': /up at six[^.]*\.[^.]*teeth[^.]*glass of milk/i,
            'a wrong size or item sent': /wrong (size|item)/i,
            'plastic banned in the canteen': /plastic[^.]*banned|banned[^.]*plastic/i,
            'an education loan': /education loan/i,
            'leaking taps and water tankers': /leaking tap[\s\S]*tanker|tanker[\s\S]*leaking tap/i
        };
        for (const [scene, re] of Object.entries(SCENES)) {
            const told = stories.filter((x) => re.test(x.text)).map((x) => x.where);
            assert.ok(told.length <= 1, `${scene}: ${told.join(' | ')}`);
        }
    });
});
