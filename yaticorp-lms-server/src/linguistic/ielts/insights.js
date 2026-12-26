/**
 * IELTS mock-test reporting for the super admin (2026-12-22, the user: "after Multilingo add an IELTS section").
 * GET /api/linguistic/admin/ielts (adminRoutes.js, superAdminOnly). Read-only: nothing here changes an attempt.
 *
 * An attempt (routes.js) holds a band for each of the four sections as the student submits them; when all four are
 * in, `overall` and `finishedAt` are set.
 */
const mongoose = require('mongoose');
const User = require('../../models/User');
const { TESTS, testOf } = require('./content');
require('./routes'); // registers the IeltsAttempt model

const SECTIONS = ['listening', 'reading', 'writing', 'speaking'];
const DAY = 864e5;
const RECENT = 25;
const TOP = 10;

const avg = (list) => (list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : null);
const bandOf = (part) => (typeof part?.band === 'number' ? part.band : null);

// Overall bands grouped the way IELTS results are usually read.
const BUCKETS = [
    { key: 'lt4', label: 'Below 4', test: (b) => b < 4 },
    { key: '4', label: '4 – 4.5', test: (b) => b >= 4 && b < 5 },
    { key: '5', label: '5 – 5.5', test: (b) => b >= 5 && b < 6 },
    { key: '6', label: '6 – 6.5', test: (b) => b >= 6 && b < 7 },
    { key: '7', label: '7 – 7.5', test: (b) => b >= 7 && b < 8 },
    { key: '8', label: '8 and above', test: (b) => b >= 8 }
];

const ieltsInsights = async () => {
    const Ielts = mongoose.models.IeltsAttempt;
    const d30 = new Date(Date.now() - 30 * DAY);
    // Only the bands and dates: the answers and the examiner's notes can be long.
    const project = { userId: 1, testId: 1, overall: 1, finishedAt: 1, createdAt: 1, 'listening.band': 1, 'reading.band': 1, 'writing.band': 1, 'speaking.band': 1 };
    const attempts = await Ielts.find({}, project).sort({ createdAt: -1 }).lean();

    const finished = attempts.filter((a) => typeof a.overall === 'number');
    const students = new Set(attempts.map((a) => String(a.userId)));
    const finishers = new Set(finished.map((a) => String(a.userId)));

    // Per section: how many submitted it, and the average band.
    const sections = SECTIONS.map((s) => {
        const bands = attempts.map((a) => bandOf(a[s])).filter((b) => b !== null);
        return { key: s, submitted: bands.length, average: avg(bands) };
    });

    const spread = BUCKETS.map((b) => ({ key: b.key, label: b.label, count: finished.filter((a) => b.test(a.overall)).length }));

    // Each mock test, including ones nobody has taken yet.
    const tests = TESTS.map((t) => {
        const of = attempts.filter((a) => a.testId === t.id);
        const done = of.filter((a) => typeof a.overall === 'number');
        return { id: t.id, title: t.title, attempts: of.length, finished: done.length, average: avg(done.map((a) => a.overall)) };
    });

    // Names for the people the tables show.
    const best = new Map();
    for (const a of finished) {
        const k = String(a.userId);
        const cur = best.get(k);
        if (!cur || a.overall > cur.overall) best.set(k, { overall: a.overall, testId: a.testId, at: a.finishedAt });
    }
    const topIds = [...best.entries()].sort((x, y) => y[1].overall - x[1].overall).slice(0, TOP).map(([k]) => k);
    const recent = attempts.slice(0, RECENT);
    const ids = [...new Set([...topIds, ...recent.map((a) => String(a.userId))])];
    const users = await User.find({ _id: { $in: ids } }, { name: 1, cardNumber: 1 }).lean();
    const who = new Map(users.map((u) => [String(u._id), { name: u.name || 'Student', card: u.cardNumber || '' }]));
    const person = (id) => who.get(String(id)) || { name: 'Deleted student', card: '' };
    const attemptsBy = new Map();
    for (const a of attempts) attemptsBy.set(String(a.userId), (attemptsBy.get(String(a.userId)) || 0) + 1);

    return {
        totals: {
            attempts: attempts.length,
            month: attempts.filter((a) => a.createdAt >= d30).length,
            finished: finished.length,
            finishedMonth: finished.filter((a) => a.finishedAt && a.finishedAt >= d30).length,
            students: students.size,
            finishers: finishers.size,
            average: avg(finished.map((a) => a.overall)),
            best: finished.length ? Math.max(...finished.map((a) => a.overall)) : null
        },
        sections,
        spread,
        tests,
        top: topIds.map((id) => ({ ...person(id), id, ...best.get(id), attempts: attemptsBy.get(id) || 0, test: testOf(best.get(id).testId)?.title || best.get(id).testId })),
        recent: recent.map((a) => ({
            id: String(a._id),
            ...person(a.userId),
            test: testOf(a.testId)?.title || a.testId,
            bands: Object.fromEntries(SECTIONS.map((s) => [s, bandOf(a[s])])),
            overall: typeof a.overall === 'number' ? a.overall : null,
            startedAt: a.createdAt,
            finishedAt: a.finishedAt
        }))
    };
};

module.exports = { ieltsInsights };
