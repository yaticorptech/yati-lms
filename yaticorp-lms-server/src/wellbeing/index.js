/**
 * Digital Wellbeing ingest, at /api/wellbeing (2026-12-18). The YATICORPX3 Android app calls these as the signed-in
 * student (protectUser). The student turns sharing on themselves and can pause or stop it any time — the parent only
 * reads the result (src/wellbeing/read.js, src/parent). Under-18 only.
 *
 * Routes:
 *   GET  /me        the student's own sharing status
 *   POST /consent   turn sharing on   { dateOfBirth?, device?, appVersion? }   (under-18 gate here)
 *   POST /pause     pause sharing (keeps history, stops new data)
 *   POST /resume    resume after a pause
 *   POST /off       stop sharing
 *   POST /sync      a usage summary   { days:[{ day, screenTimeMin, unlocks, nightMin, firstUse, lastUse, apps:[] }], active?, device?, appVersion? }
 */
const express = require('express');
const { protectUser } = require('../middleware/authMiddleware');
const { WellbeingDay, WellbeingState } = require('./models');
const { ageFromDob, dobOf } = require('./age');

const router = express.Router();
router.use(protectUser);

const CATS = new Set(['social', 'games', 'learning', 'video', 'communication', 'other']);
const clampMin = (n) => Math.max(0, Math.min(24 * 60, Math.round(Number(n) || 0)));
const clampInt = (n, hi) => Math.max(0, Math.min(hi, Math.round(Number(n) || 0)));
const hhmm = (s) => (/^\d{1,2}:\d{2}$/.test(String(s || '')) ? String(s) : '');
const dayOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
// Keep only the last 7 days: a day's row is dropped 8 days after that day (TTL sweep in models.js).
const expireAt = (day) => new Date(new Date(`${day}T00:00:00Z`).getTime() + 8 * 864e5);

const cleanApps = (apps) => (Array.isArray(apps) ? apps : [])
    .filter((a) => a && a.name)
    .slice(0, 50)
    .map((a) => ({
        name: String(a.name).slice(0, 60),
        pkg: String(a.pkg || '').slice(0, 120),
        min: clampMin(a.min),
        category: CATS.has(a.category) ? a.category : 'other'
    }))
    .filter((a) => a.min > 0);

const statusView = (state, age) => ({
    sharing: state?.sharing || 'off',
    under18: age == null ? null : age < 18,
    age: age ?? null,
    since: state?.since || null,
    lastSyncAt: state?.lastSyncAt || null,
    device: state?.device || ''
});

/** The student's own status, for the app's Digital Wellbeing screen. */
router.get('/me', async (req, res, next) => {
    try {
        const userId = req.user._id;
        const state = await WellbeingState.findOne({ userId }).lean();
        const age = ageFromDob(await dobOf(userId, state?.dateOfBirth));
        res.json(statusView(state, age));
    } catch (err) { next(err); }
});

/** Turn sharing on. Under-18 only — the date of birth is taken here (body, or what we already have on file). */
router.post('/consent', async (req, res, next) => {
    try {
        const userId = req.user._id;
        const bodyDob = req.body?.dateOfBirth ? new Date(req.body.dateOfBirth) : null;
        const dob = await dobOf(userId, bodyDob && !Number.isNaN(bodyDob.getTime()) ? bodyDob : null);
        const age = ageFromDob(dob);
        if (age == null) return res.status(400).json({ code: 'DOB_REQUIRED', message: 'Please confirm your date of birth to turn this on.' });
        if (age >= 18) return res.status(403).json({ code: 'OVER_18', message: 'Digital Wellbeing sharing is for students under 18.' });
        const now = new Date();
        const state = await WellbeingState.findOneAndUpdate(
            { userId },
            {
                $set: {
                    sharing: 'active', dateOfBirth: dob, pausedAt: null,
                    device: String(req.body?.device || '').slice(0, 80), appVersion: String(req.body?.appVersion || '').slice(0, 40)
                },
                $setOnInsert: { since: now }
            },
            { new: true, upsert: true, setDefaultsOnInsert: true }
        );
        // First time on after a reset left `since` empty: stamp it now.
        if (!state.since) { state.since = now; await state.save(); }
        res.json(statusView(state, age));
    } catch (err) { next(err); }
});

const setSharing = (sharing, extra = {}) => async (req, res, next) => {
    try {
        const userId = req.user._id;
        const state = await WellbeingState.findOneAndUpdate({ userId }, { $set: { sharing, ...extra } }, { new: true, upsert: true, setDefaultsOnInsert: true });
        const age = ageFromDob(await dobOf(userId, state.dateOfBirth));
        res.json(statusView(state, age));
    } catch (err) { next(err); }
};
router.post('/pause', setSharing('paused', { pausedAt: new Date() }));
router.post('/resume', setSharing('active', { pausedAt: null }));
router.post('/off', setSharing('off', { pausedAt: new Date() }));

/** A usage summary from the app. Ignored unless sharing is on and the student is under 18. */
router.post('/sync', async (req, res, next) => {
    try {
        const userId = req.user._id;
        const state = await WellbeingState.findOne({ userId });
        if (!state || state.sharing !== 'active') return res.status(409).json({ code: 'NOT_SHARING', message: 'Sharing is not on.' });
        const age = ageFromDob(await dobOf(userId, state.dateOfBirth));
        if (age != null && age >= 18) {
            state.sharing = 'off'; await state.save();
            return res.status(403).json({ code: 'OVER_18', message: 'Sharing has stopped because the student is 18 or older.' });
        }

        const days = Array.isArray(req.body?.days) ? req.body.days.slice(0, 14) : [];
        let saved = 0;
        for (const d of days) {
            if (!dayOk(d?.day)) continue;
            await WellbeingDay.updateOne(
                { userId, day: d.day },
                { $set: {
                    screenTimeMin: clampMin(d.screenTimeMin),
                    unlocks: clampInt(d.unlocks, 2000),
                    nightMin: clampMin(d.nightMin),
                    firstUse: hhmm(d.firstUse),
                    lastUse: hhmm(d.lastUse),
                    apps: cleanApps(d.apps),
                    source: 'android',
                    expiresAt: expireAt(d.day)
                } },
                { upsert: true }
            );
            saved += 1;
        }

        const now = new Date();
        const active = req.body?.active;
        state.lastSyncAt = now;
        if (active?.at && !Number.isNaN(new Date(active.at).getTime())) state.lastActiveAt = new Date(active.at);
        else state.lastActiveAt = now;
        if (active?.app) state.lastApp = String(active.app).slice(0, 60);
        if (req.body?.device) state.device = String(req.body.device).slice(0, 80);
        if (req.body?.appVersion) state.appVersion = String(req.body.appVersion).slice(0, 40);
        await state.save();

        res.json({ saved, sharing: state.sharing, lastSyncAt: state.lastSyncAt });
    } catch (err) { next(err); }
});

// eslint-disable-next-line no-unused-vars
router.use((err, req, res, _next) => {
    console.error('[wellbeing]', err.message);
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
});

module.exports = router;
