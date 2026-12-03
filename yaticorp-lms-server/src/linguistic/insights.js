/**
 * Multilingo insights for the super admin's sidebar page (asked 2026-11-28: "which language students are
 * learning most … information of multilingo"): which languages students learn and speak, how many are
 * active, what they have finished, and who is most active. Figures only — nothing here changes anything.
 */
const mongoose = require('mongoose');
const { LinguisticProgress, LinguisticAttempt, LinguisticSubmission } = require('./models');
const { courseInfo } = require('./courses');
const { infoOf } = require('./languages');
const User = require('../models/User');
require('./ielts/routes'); // registers the IeltsAttempt model

const DAY = 864e5;
const TZ = 'Asia/Kolkata';
/** YYYY-MM-DD on the platform's clock, the same key the aggregation below writes. */
const dayOf = (date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

const insights = async () => {
    const now = Date.now();
    const d7 = new Date(now - 7 * DAY);
    const d14 = new Date(now - 14 * DAY);
    const d30 = new Date(now - 30 * DAY);
    const Ielts = mongoose.models.IeltsAttempt;
    const [progress, pendingReviews, dailyChallenges30, ieltsTotal, ieltsMonth, topRows, dayRows] = await Promise.all([
        LinguisticProgress.find({}).select('userId course language lastActiveAt lessons.status certificates.level certificates.hiddenAt placement.level createdAt').lean(),
        LinguisticSubmission.countDocuments({ status: 'pending' }),
        LinguisticAttempt.countDocuments({ kind: 'daily', createdAt: { $gte: d30 } }),
        Ielts ? Ielts.countDocuments({}) : 0,
        Ielts ? Ielts.countDocuments({ createdAt: { $gte: d30 } }) : 0,
        LinguisticAttempt.aggregate([
            { $match: { createdAt: { $gte: d30 } } },
            { $group: { _id: '$userId', attempts: { $sum: 1 }, lastAt: { $max: '$createdAt' } } },
            { $sort: { attempts: -1 } }, { $limit: 10 }
        ]),
        LinguisticAttempt.aggregate([
            { $match: { createdAt: { $gte: d14 } } },
            { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: TZ } }, count: { $sum: 1 } } }
        ])
    ]);

    // Students by a code (the course learnt, the language spoken), most first, with how many were active this week.
    const tally = (keyOf, infoFor) => {
        const m = new Map();
        for (const p of progress) {
            const code = keyOf(p);
            const e = m.get(code) || { code, ...infoFor(code), students: 0, active7: 0 };
            e.students += 1;
            if (p.lastActiveAt && p.lastActiveAt >= d7) e.active7 += 1;
            m.set(code, e);
        }
        return [...m.values()].sort((a, b) => b.students - a.students || a.name.localeCompare(b.name));
    };
    const named = (i) => ({ name: i.name, native: i.native });
    const courses = tally((p) => p.course || 'en', (c) => named(courseInfo(c)));
    // null = not chosen, which the section treats as Kannada (models.js).
    const languages = tally((p) => p.language || 'kn', (c) => named(infoOf(c)));

    const levels = { beginner: 0, intermediate: 0, advanced: 0, none: 0 };
    const certificates = { total: 0, beginner: 0, intermediate: 0, advanced: 0 };
    let lessonsCompleted = 0;
    let active7 = 0; let active30 = 0; let newThisMonth = 0;
    for (const p of progress) {
        const level = p.placement?.level;
        levels[level && levels[level] !== undefined ? level : 'none'] += 1;
        lessonsCompleted += (p.lessons || []).filter((l) => l.status === 'completed').length;
        for (const c of p.certificates || []) {
            if (c.hiddenAt) continue;
            certificates.total += 1;
            if (certificates[c.level] !== undefined) certificates[c.level] += 1;
        }
        if (p.lastActiveAt && p.lastActiveAt >= d7) active7 += 1;
        if (p.lastActiveAt && p.lastActiveAt >= d30) active30 += 1;
        if (p.createdAt && p.createdAt >= d30) newThisMonth += 1;
    }

    const byProgress = new Map(progress.map((p) => [String(p.userId), p]));
    const users = topRows.length ? await User.find({ _id: { $in: topRows.map((r) => r._id) } }).select('name cardNumber institution').lean() : [];
    const byUser = new Map(users.map((u) => [String(u._id), u]));
    const topStudents = topRows.map((r) => {
        const u = byUser.get(String(r._id));
        const p = byProgress.get(String(r._id));
        return { id: String(r._id), name: u?.name || 'Student', card: u?.cardNumber || '', institution: u?.institution || '', course: courseInfo(p?.course || 'en').name, attempts: r.attempts, lastAt: r.lastAt };
    });

    const counts = new Map(dayRows.map((d) => [d._id, d.count]));
    const byDay = Array.from({ length: 14 }, (_, i) => { const day = dayOf(new Date(now - (13 - i) * DAY)); return { day, count: counts.get(day) || 0 }; });

    return {
        students: { total: progress.length, active7, active30, newThisMonth },
        lessonsCompleted, certificates, dailyChallenges30, pendingReviews,
        ielts: { total: ieltsTotal, month: ieltsMonth },
        courses, languages, levels, topStudents, byDay
    };
};

module.exports = { insights };
