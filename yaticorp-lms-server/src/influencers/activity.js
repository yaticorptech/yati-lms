/**
 * What influencers do in their portal (2026-12-16): every sign-in, and each thing they then use — the portal,
 * the studio, their profile, payout details, quotes, scripts and video links. Admin → Influencers → Activity log
 * reads it, and the Influencers dashboard counts who was active.
 *
 * Rows live in the organizations' audit collection (org_audit_logs), like the admin audit trail
 * (models/AdminAuditLog.js): the Atlas cluster is at its collection limit. They carry `scope: 'influencer'`,
 * `role: 'influencer'` and no adminId or orgId, so neither the Admin audit log (platform roles only) nor an
 * organization's own audit view (by orgId) ever sees them.
 *
 * Best-effort: a failed write is logged and never fails the request it describes. Nothing typed is stored —
 * no passwords, bank details or script text — only which quote or platform it was about.
 */
const mongoose = require('mongoose');

const MINUTE = 60 * 1000;

/**
 * action → [kind (the log's filter), what the log says, minutes in which a repeat folds into the same row].
 * Reads repeat on every page load, so they fold; a thing sent is always its own row.
 */
const ACTIONS = {
    registered: ['signin', 'Created their account', 0],
    signin: ['signin', 'Signed in', 0],
    locked: ['signin', 'Locked out after 5 wrong passwords', 0],
    visit: ['visit', 'Used the portal', 30],
    dashboard: ['visit', 'Opened their dashboard', 30],
    studio: ['visit', 'Opened the studio (products and quotes)', 30],
    channel_check: ['profile', 'Checked a channel link', 10],
    profile_saved: ['profile', 'Saved their profile', 10],
    // The application as it is filled in (2026-12-16): the form saves a draft after each detail, and this is that.
    application_draft: ['profile', 'Filling in their application', 10],
    application_sent: ['profile', 'Sent their application for approval', 0],
    payout_saved: ['profile', 'Saved their payout details', 0],
    quote_sent: ['quote', 'Sent a signed quote', 0],
    quote_revised: ['quote', 'Sent a revised quote', 0],
    script_sent: ['script', 'Sent a script for approval', 0],
    video_sent: ['video', 'Sent published video links', 0]
};
const KINDS = ['signin', 'visit', 'profile', 'quote', 'script', 'video'];

const activitySchema = new mongoose.Schema({
    scope: { type: String, default: 'influencer' },
    role: { type: String, default: 'influencer' },
    influencerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Influencer', default: null },
    // Copied at write time so the row still reads after the account is gone.
    name: { type: String, default: '' },
    email: { type: String, default: '' },
    channel: { type: String, default: '' },
    action: { type: String, required: true, maxlength: 80 },
    kind: { type: String, default: '' },
    label: { type: String, default: '', maxlength: 160 },
    method: { type: String, default: '' },
    path: { type: String, default: '', maxlength: 500 },
    ip: { type: String, default: '' },
    device: { type: String, default: '' },
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
    // The same thing again inside its window counts here; `at` stays the first time and `lastAt` moves on.
    repeats: { type: Number, default: 0 },
    at: { type: Date, default: Date.now },
    lastAt: { type: Date, default: Date.now }
}, { versionKey: false });

// Only influencer rows are indexed here; the collection's other rows have their own indexes.
activitySchema.index({ scope: 1, at: -1 }, { partialFilterExpression: { scope: 'influencer' } });
activitySchema.index({ influencerId: 1, at: -1 }, { partialFilterExpression: { scope: 'influencer' } });

const Activity = mongoose.models.InfluencerActivity || mongoose.model('InfluencerActivity', activitySchema, 'org_audit_logs');

const clientIp = (req) => String(req?.headers?.['x-forwarded-for'] || '').split(',')[0].trim() || req?.ip || '';

/** A user-agent → "Chrome · Windows", "App · Android"… */
const deviceOf = (ua = '') => {
    const s = String(ua);
    if (!s) return '';
    const os = /Android/i.test(s) ? 'Android' : /iPhone|iPad|iPod/i.test(s) ? 'iOS' : /Windows/i.test(s) ? 'Windows' : /Macintosh|Mac OS X/i.test(s) ? 'Mac' : /Linux/i.test(s) ? 'Linux' : '';
    // Our mobile app is a web view: Android says "; wv)", iOS leaves "Safari/" out.
    const app = /; wv\)/.test(s) || (os === 'iOS' && !/Safari\//.test(s));
    const browser = app ? 'App' : /Edg\//.test(s) ? 'Edge' : /OPR\/|Opera/.test(s) ? 'Opera' : /SamsungBrowser/.test(s) ? 'Samsung Internet'
        : /Firefox\//.test(s) ? 'Firefox' : /Chrome\//.test(s) ? 'Chrome' : /Safari\//.test(s) ? 'Safari' : '';
    return [browser, os].filter(Boolean).join(' · ');
};

// Rows still being written (each lands just after its response has gone out).
const pending = new Set();
/** Wait for every row still being written (tests clean up after them). */
Activity.settle = () => Promise.allSettled([...pending]);

// Writes for the same person and action go one after another: two page loads a moment apart must fold into
// one row, and they would both find "no row yet" if they looked at the same time.
const turns = new Map();
const inTurn = (key, fn) => {
    const next = (turns.get(key) || Promise.resolve()).then(fn);
    turns.set(key, next);
    next.finally(() => { if (turns.get(key) === next) turns.delete(key); });
    return next;
};

/** Record one action. Never throws. */
Activity.record = ({ influencer, req, action, details = {} }) => {
    const write = inTurn(`${influencer?._id}:${action}`, async () => {
        try {
            const spec = ACTIONS[action];
            if (!spec || !influencer?._id) return;
            const [kind, label, foldMinutes] = spec;
            const now = new Date();
            if (foldMinutes) {
                const folded = await Activity.findOneAndUpdate(
                    { scope: 'influencer', influencerId: influencer._id, action, lastAt: { $gte: new Date(now.getTime() - foldMinutes * MINUTE) } },
                    { $set: { lastAt: now }, $inc: { repeats: 1 } },
                    { sort: { at: -1 } }
                );
                if (folded) return;
            }
            await Activity.create({
                influencerId: influencer._id, name: influencer.name || '', email: influencer.email || '', channel: influencer.profile?.channelName || '',
                action, kind, label, method: req?.method || '', path: String(req?.originalUrl || '').split('?')[0].slice(0, 500),
                ip: clientIp(req), device: deviceOf(req?.headers?.['user-agent']), details, at: now, lastAt: now
            });
        } catch (error) {
            console.error('[influencer] activity write failed:', error.message);
        }
    });
    pending.add(write);
    write.finally(() => pending.delete(write));
    return write;
};

// ── What a signed-in request did ────────────────────────────────────────────
const text = (v, max = 80) => (typeof v === 'string' ? v.slice(0, max) : undefined);
const quote = (req, body) => ({ quote: text(body?.number, 30), product: text(body?.productName) });
/** [method, path under /api/influencer, action or (req, body) → action, (req, body) → details]. */
const RULES = [
    ['GET', /^\/me$/, 'visit'],
    ['GET', /^\/dashboard$/, 'dashboard'],
    ['GET', /^\/quotes$/, 'studio'],
    ['PUT', /^\/me\/profile$/, (req, body) => (req.body?.submit && body?.status === 'pending' ? 'application_sent' : ['incomplete', 'rejected'].includes(body?.status) ? 'application_draft' : 'profile_saved')],
    ['PUT', /^\/me\/payout$/, 'payout_saved', (req) => ({ method: req.body?.method === 'upi' ? 'UPI' : req.body?.method === 'bank' ? 'Bank account' : undefined })],
    ['POST', /^\/me\/socials\/check$/, 'channel_check', (req, body) => ({ platform: text(req.body?.platform, 20), result: text(body?.status, 20) })],
    ['POST', /^\/quotes$/, 'quote_sent', quote],
    ['PUT', /^\/quotes\/[^/]+$/, 'quote_revised', quote],
    ['POST', /^\/quotes\/[^/]+\/script$/, 'script_sent', quote],
    ['POST', /^\/quotes\/[^/]+\/video$/, 'video_sent', quote]
];

/**
 * After protectInfluencer: when a request that means something has been answered (and worked), it is recorded.
 * The answer is read as it goes out, for the quote number and product it was about.
 */
Activity.watch = (req, res, next) => {
    const rule = RULES.find(([method, rx]) => method === req.method && rx.test(req.path));
    // ?quiet=1: the portal checking for news by itself (an approval, a paid quote), not the creator doing something.
    if (!rule || req.query?.quiet) return next();
    let body = null;
    const send = res.json.bind(res);
    res.json = (b) => { body = b; return send(b); };
    res.on('finish', () => {
        // An administrator looking at the creator's dashboard is not the creator using it.
        if (res.statusCode >= 400 || !req.influencer || req.adminView) return;
        const [, , action, details] = rule;
        const clean = Object.fromEntries(Object.entries(details ? details(req, body) : {}).filter(([, v]) => v !== undefined && v !== ''));
        Activity.record({ influencer: req.influencer, req, action: typeof action === 'function' ? action(req, body) : action, details: clean });
    });
    return next();
};

Activity.ACTIONS = ACTIONS;
Activity.KINDS = KINDS;
Activity.deviceOf = deviceOf;
module.exports = Activity;
