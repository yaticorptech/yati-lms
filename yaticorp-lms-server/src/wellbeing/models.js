/**
 * Digital Wellbeing (2026-12-18): a student's phone-use summary, collected by the YATICORPX3 Android app and shown to
 * a linked parent — data only, no controls. For students under 18. Two collections:
 *   WellbeingDay   — one row per student per local day (screen time, unlocks, time per app).
 *   WellbeingState — the student's current sharing (active / paused / off), last sync and last-active, their device.
 * The app writes both (src/wellbeing/index.js); the parent dashboard reads them (src/wellbeing/read.js). Nothing on
 * the parent side ever writes here.
 */
const mongoose = require('mongoose');

/** One app's time today. category: how it is grouped in the week view. */
const appSchema = new mongoose.Schema({
    name: { type: String, required: true },      // "YouTube"
    pkg: { type: String, default: '' },          // "com.google.android.youtube"
    min: { type: Number, default: 0 },           // minutes of foreground use today
    category: { type: String, enum: ['social', 'games', 'learning', 'video', 'communication', 'other'], default: 'other' }
}, { _id: false });

const daySchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    day: { type: String, required: true },       // YYYY-MM-DD, the student's local day
    screenTimeMin: { type: Number, default: 0 }, // total foreground minutes
    unlocks: { type: Number, default: 0 },
    nightMin: { type: Number, default: 0 },      // minutes used after 23:00 local
    firstUse: { type: String, default: '' },     // "07:40" local
    lastUse: { type: String, default: '' },      // "22:15" local
    apps: { type: [appSchema], default: [] },
    source: { type: String, default: 'android' },
    // Only the last 7 days are kept (2026-12-18, the user): each row is set to fall away 8 days after its own day, so
    // the 7-day window the parent sees stays whole and nothing older lingers. MongoDB's TTL sweep deletes it.
    expiresAt: { type: Date, default: null }
}, { timestamps: true });
daySchema.index({ userId: 1, day: 1 }, { unique: true });
daySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const stateSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    sharing: { type: String, enum: ['active', 'paused', 'off'], default: 'off' },
    dateOfBirth: { type: Date, default: null },  // as the student confirmed it when turning sharing on
    since: { type: Date, default: null },        // when sharing was first turned on
    pausedAt: { type: Date, default: null },     // when the student last paused
    lastSyncAt: { type: Date, default: null },   // last summary received
    lastActiveAt: { type: Date, default: null }, // the phone was last used at (from the app)
    lastApp: { type: String, default: '' },      // the app in use at the last sync
    device: { type: String, default: '' },       // "Redmi Note 12"
    appVersion: { type: String, default: '' }
}, { timestamps: true });

module.exports = {
    WellbeingDay: mongoose.models.WellbeingDay || mongoose.model('WellbeingDay', daySchema),
    WellbeingState: mongoose.models.WellbeingState || mongoose.model('WellbeingState', stateSchema)
};
