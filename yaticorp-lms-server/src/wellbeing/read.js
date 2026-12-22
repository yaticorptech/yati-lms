/**
 * Digital Wellbeing for a child's parent (2026-12-18). Read only. Returns null for an 18-or-over student (the feature
 * is under-18 only) and for a student with no date of birth on record AND no wellbeing at all — so the card appears
 * only once there is something to show or someone known to be eligible. Otherwise it returns a status the parent can
 * read: whether sharing is on, today's screen time, unlocks and late-night use, the last 7 days, and time per app.
 */
const { ageFromDob, dobOf } = require('./age');

const wellbeingOf = async (userId) => {
    const { WellbeingDay, WellbeingState } = require('./models');
    const { dayKey, addDays } = require('../rewards/config/constants');

    const state = await WellbeingState.findOne({ userId }).lean();
    const dob = await dobOf(userId, state?.dateOfBirth);
    const age = ageFromDob(dob);
    // Under-18 only. An 18+ student is never shown, even if old data exists.
    if (age != null && age >= 18) return null;

    const today = dayKey();
    const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)); // oldest first
    const rows = await WellbeingDay.find({ userId, day: { $in: days } }).lean();
    // Nothing to show and no one known to be eligible yet: don't surface the card at all.
    if (!rows.length && !state && age == null) return null;

    const byDay = new Map(rows.map((r) => [r.day, r]));
    const week = days.map((d) => ({ day: d, screenTimeMin: byDay.get(d)?.screenTimeMin || 0 }));
    const withData = rows.filter((r) => (r.screenTimeMin || 0) > 0);
    const avg7Min = withData.length ? Math.round(withData.reduce((s, r) => s + (r.screenTimeMin || 0), 0) / withData.length) : 0;
    const todayRow = byDay.get(today) || null;
    const yRow = byDay.get(addDays(today, -1)) || null;

    // Category totals across the week (for the "time by category" breakdown).
    const cat = {};
    for (const r of rows) for (const a of (r.apps || [])) cat[a.category || 'other'] = (cat[a.category || 'other'] || 0) + (a.min || 0);
    const categories = Object.entries(cat).map(([key, min]) => ({ key, min })).sort((a, b) => b.min - a.min);

    return {
        available: true,
        age: age ?? null,
        sharing: state?.sharing || 'off',           // active | paused | off
        since: state?.since || null,
        pausedAt: state?.pausedAt || null,
        lastSyncAt: state?.lastSyncAt || null,
        lastActiveAt: state?.lastActiveAt || null,
        lastApp: state?.lastApp || '',
        device: state?.device || '',
        hasData: rows.length > 0,
        today: todayRow ? {
            screenTimeMin: todayRow.screenTimeMin || 0,
            unlocks: todayRow.unlocks || 0,
            nightMin: todayRow.nightMin || 0,
            firstUse: todayRow.firstUse || '',
            lastUse: todayRow.lastUse || ''
        } : null,
        yesterdayScreenMin: yRow ? (yRow.screenTimeMin || 0) : null,
        avg7Min,
        week,
        apps: (todayRow?.apps || []).slice().sort((a, b) => (b.min || 0) - (a.min || 0)).slice(0, 6)
            .map((a) => ({ name: a.name, min: a.min || 0, category: a.category || 'other' })),
        categories
    };
};

module.exports = { wellbeingOf };
