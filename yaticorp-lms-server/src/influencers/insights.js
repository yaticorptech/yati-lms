/**
 * Admin → Influencers → Dashboard, Creators and Activity log (2026-12-16), under /api/admin/influencers
 * (mounted by admin.js, after protectAdmin):
 *
 *   GET    /dashboard?days=1|7|30|90 the numbers, charts and reminders for the Influencers dashboard (1 = today, by the hour)
 *   GET    /activity?kind=&q=&creator=&days=&page=   what influencers did in their portal (activity.js)
 *   GET    /creators?status=&q=&sort=&page=          every influencer, with their work and earnings
 *   GET    /creators/:id             one creator as their own dashboard shows them, for an admin to read
 *   POST   /creators/:id/dashboard-access   a one-time code that opens the creator's own portal, read-only (super admins)
 *   PUT    /creators/:id             edit their details (super admins)
 *   DELETE /creators/:id?force=1     delete the account (super admins); finished quotes are kept as records
 */
const express = require('express');
const mongoose = require('mongoose');
const Influencer = require('./model');
const Activity = require('./activity');
const { InfluencerQuote, STAGES } = require('./campaignModels');
const { superAdminOnly } = require('../middleware/authMiddleware');

const router = express.Router();

const DAY = 864e5;
const TZ = process.env.REWARDS_TIMEZONE || 'Asia/Kolkata';
// A verified payout reaches the influencer 15–30 days later (the admin's QuoteBoard and the influencer's studio say the same).
const PAY_MIN_DAYS = 15, PAY_MAX_DAYS = 30;
const STATUSES = ['incomplete', 'pending', 'approved', 'rejected'];
// Stages in which the next move is the influencer's.
const WITH_CREATOR = ['scripting', 'script_changes', 'recording', 'video_changes'];
const OPEN = ['quote_review', 'quote_changes', 'scripting', 'script_review', 'script_changes', 'recording', 'video_review', 'video_changes'];
const DONE = ['payment_pending', 'paid'];

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const dayKey = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
/** The clock in the platform's timezone: { hour, start } — the hour it is, and when today began. */
const today = (now = Date.now()) => {
    const part = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(now)).map((p) => [p.type, Number(p.value)]));
    return { hour: part.hour, start: new Date(Math.floor(now / 1000) * 1000 - (part.hour * 3600 + part.minute * 60 + part.second) * 1000) };
};
const oid = (v) => (mongoose.isValidObjectId(v) ? new mongoose.Types.ObjectId(String(v)) : null);
// A logo kept inline (no Cloudinary) can be over a megabyte: lists leave those out.
const pic = (s) => (typeof s === 'string' && s.length < 200000 ? s : '');
const who = (from = {}) => ({ name: from.name || '', channel: from.channelName || '', logo: pic(from.logo) });

// ── Dashboard ───────────────────────────────────────────────────────────────
let cache = null;   // { at, key, data }: the page asks again every time it is opened

router.get('/dashboard', async (req, res, next) => {
    try {
        const days = [1, 7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
        if (cache && cache.key === days && !req.query.fresh && Date.now() - cache.at < 20000) return res.json(cache.data);
        const now = Date.now();
        // "Today" (days=1) runs from midnight, an hour at a time, against yesterday; the rest go a day at a time.
        const hourly = days === 1;
        const clock = today(now);
        const since = hourly ? clock.start : new Date(now - days * DAY);
        const prev = new Date(since.getTime() - days * DAY);
        const keys = hourly
            ? Array.from({ length: clock.hour + 1 }, (_, h) => `${dayKey(new Date(now))}T${String(h).padStart(2, '0')}`)
            : Array.from({ length: days }, (_, i) => dayKey(new Date(now - (days - 1 - i) * DAY)));
        const dayOf = (field) => ({ $dateToString: { format: hourly ? '%Y-%m-%dT%H' : '%Y-%m-%d', date: field, timezone: TZ } });
        const sum = (field) => ({ $sum: { $ifNull: [field, 0] } });
        const flag = (cond) => ({ $sum: { $cond: [cond, 1, 0] } });

        const [inf, stageRows, events, platformRows, top, unpaid, reviewing, late, applications, monthRows, actRows, active7, activeRange, recent, withQuotes, paidRange] = await Promise.all([
            Influencer.aggregate([{
                $facet: {
                    status: [{ $group: { _id: '$status', n: { $sum: 1 } } }],
                    flags: [{
                        $group: {
                            _id: null,
                            suspended: flag({ $eq: ['$active', false] }),
                            fresh: flag({ $gte: ['$createdAt', since] }),
                            before: flag({ $and: [{ $gte: ['$createdAt', prev] }, { $lt: ['$createdAt', since] }] }),
                            noPayout: flag({ $and: [{ $eq: ['$status', 'approved'] }, { $eq: [{ $ifNull: ['$payoutDetails.method', ''] }, ''] }] }),
                            changed: flag({ $gt: [{ $size: { $ifNull: ['$changedAfterApproval.fields', []] } }, 0] })
                        }
                    }],
                    daily: [{ $match: { createdAt: { $gte: since } } }, { $group: { _id: dayOf('$createdAt'), n: { $sum: 1 } } }]
                }
            }]),
            InfluencerQuote.aggregate([{ $group: { _id: '$stage', n: { $sum: 1 }, amount: sum('$payout.amount') } }]),
            // What came in and what we verified, a day at a time, read from each quote's timeline (the only place
            // that keeps every send, not just the latest). The words are the ones campaigns.js and adminCampaigns.js write.
            InfluencerQuote.aggregate([
                { $match: { 'timeline.at': { $gte: since } } },
                { $unwind: '$timeline' },
                { $match: { 'timeline.at': { $gte: since } } },
                {
                    $project: {
                        day: dayOf('$timeline.at'),
                        kind: {
                            $switch: {
                                branches: [
                                    { case: { $regexMatch: { input: '$timeline.text', regex: /^(Quote signed|Revised quote)/ } }, then: 'quotes' },
                                    { case: { $regexMatch: { input: '$timeline.text', regex: /^(Script sent|Revised script sent)/ } }, then: 'scripts' },
                                    { case: { $regexMatch: { input: '$timeline.text', regex: /^Published video sent/ } }, then: 'videos' },
                                    { case: { $regexMatch: { input: '$timeline.text', regex: /^Video verified/ } }, then: 'verified' }
                                ],
                                default: ''
                            }
                        }
                    }
                },
                { $match: { kind: { $ne: '' } } },
                { $group: { _id: { day: '$day', kind: '$kind' }, n: { $sum: 1 } } }
            ]),
            InfluencerQuote.aggregate([
                { $match: { stage: { $ne: 'declined' } } },
                { $project: { p: { $cond: [{ $gt: [{ $size: { $ifNull: ['$platforms', []] } }, 0] }, '$platforms', ['$platform']] } } },
                { $unwind: '$p' },
                { $group: { _id: '$p', n: { $sum: 1 } } },
                { $sort: { n: -1 } }
            ]),
            InfluencerQuote.aggregate([
                { $match: { stage: { $in: DONE } } },
                { $sort: { updatedAt: 1 } },
                { $group: { _id: '$influencer', videos: { $sum: 1 }, earned: sum('$payout.amount'), views: sum('$verifiedViews'), stars: { $avg: '$rating.stars' }, name: { $last: '$from.name' }, channel: { $last: '$from.channelName' }, logo: { $last: '$from.logo' } } },
                { $sort: { earned: -1, videos: -1 } },
                { $limit: 5 }
            ]),
            InfluencerQuote.find({ stage: 'payment_pending' }).select('number productName from.name from.channelName from.logo influencer payout.amount payout.at payout.to.method')
                .sort({ 'payout.at': 1 }).limit(200).populate('influencer', 'payoutDetails.method').lean(),
            InfluencerQuote.find({ stage: { $in: ['quote_review', 'script_review', 'video_review'] } })
                .select('number productName stage from.name from.channelName from.logo signature.signedAt script.submittedAt video.submittedAt updatedAt').sort({ updatedAt: 1 }).limit(300).lean(),
            InfluencerQuote.find({ stage: { $in: WITH_CREATOR }, deliverBy: { $lt: new Date(now) } })
                .select('number productName stage deliverBy from.name from.channelName from.logo').sort({ deliverBy: 1 }).limit(100).lean(),
            Influencer.find({ status: 'pending' }).select('name googlePicture profile.channelName profile.logo submittedAt').sort({ submittedAt: 1 }).limit(100).lean(),
            // Six months of money: what became payable (verified) and what was paid.
            InfluencerQuote.aggregate([
                { $match: { stage: { $in: DONE }, 'payout.at': { $gte: new Date(now - 190 * DAY) } } },
                {
                    $facet: {
                        owed: [{ $group: { _id: { $dateToString: { format: '%Y-%m', date: '$payout.at', timezone: TZ } }, amount: sum('$payout.amount') } }],
                        paid: [{ $match: { stage: 'paid', 'payout.paidAt': { $ne: null } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$payout.paidAt', timezone: TZ } }, amount: sum('$payout.amount') } }]
                    }
                }
            ]),
            Activity.aggregate([
                { $match: { scope: 'influencer', at: { $gte: since } } },
                { $group: { _id: dayOf('$at'), signins: flag({ $eq: ['$action', 'signin'] }), people: { $addToSet: '$influencerId' } } },
                { $project: { signins: 1, active: { $size: '$people' } } }
            ]),
            Activity.distinct('influencerId', { scope: 'influencer', lastAt: { $gte: new Date(now - 7 * DAY) } }),
            Activity.distinct('influencerId', { scope: 'influencer', lastAt: { $gte: since } }),
            Activity.find({ scope: 'influencer' }).sort({ at: -1 }).limit(7).select('-ip -path -method').lean(),
            InfluencerQuote.distinct('influencer'),
            InfluencerQuote.aggregate([{ $match: { stage: 'paid', 'payout.paidAt': { $gte: since } } }, { $group: { _id: null, amount: sum('$payout.amount'), n: { $sum: 1 } } }])
        ]);

        const status = Object.fromEntries(STATUSES.map((s) => [s, 0]));
        for (const g of inf[0].status) if (g._id in status) status[g._id] = g.n;
        const flags = inf[0].flags[0] || {};
        const total = STATUSES.reduce((n, s) => n + status[s], 0);
        const dormant = await Influencer.countDocuments({ status: 'approved', active: { $ne: false }, _id: { $nin: withQuotes } });

        const stages = Object.fromEntries(STAGES.map((s) => [s, 0]));
        const amounts = Object.fromEntries(STAGES.map((s) => [s, 0]));
        for (const g of stageRows) if (g._id in stages) { stages[g._id] = g.n; amounts[g._id] = g.amount; }

        // One row a day: sign-ups, the running count of creators, what came in, and who was active.
        const signups = Object.fromEntries(inf[0].daily.map((d) => [d._id, d.n]));
        const act = Object.fromEntries(actRows.map((d) => [d._id, d]));
        const ev = {};
        for (const e of events) (ev[e._id.day] ||= {})[e._id.kind] = e.n;
        let running = total - keys.reduce((n, k) => n + (signups[k] || 0), 0);
        const daily = keys.map((day) => {
            running += signups[day] || 0;
            return {
                day, signups: signups[day] || 0, creators: running,
                quotes: ev[day]?.quotes || 0, scripts: ev[day]?.scripts || 0, videos: ev[day]?.videos || 0, verified: ev[day]?.verified || 0,
                signins: act[day]?.signins || 0, active: act[day]?.active || 0
            };
        });

        const sinceOf = (q) => (q.stage === 'quote_review' ? q.signature?.signedAt : q.stage === 'script_review' ? q.script?.submittedAt : q.video?.submittedAt) || q.updatedAt;
        const queue = (stage) => {
            const list = reviewing.filter((q) => q.stage === stage).map((q) => ({ _id: q._id, number: q.number, product: q.productName, ...who(q.from), since: sinceOf(q) }))
                .sort((a, b) => new Date(a.since) - new Date(b.since));
            return { count: stages[stage], oldest: list[0]?.since || null, items: list.slice(0, 4) };
        };

        const unpaidRows = unpaid.map((q) => {
            const at = q.payout?.at ? new Date(q.payout.at).getTime() : null;
            return {
                _id: q._id, number: q.number, product: q.productName, ...who(q.from), creatorId: q.influencer?._id || null,
                amount: q.payout?.amount || 0, verifiedAt: q.payout?.at || null,
                dueFrom: at ? new Date(at + PAY_MIN_DAYS * DAY) : null, dueBy: at ? new Date(at + PAY_MAX_DAYS * DAY) : null,
                overdue: !!at && now > at + PAY_MAX_DAYS * DAY,
                due: !!at && now > at + PAY_MIN_DAYS * DAY,
                // A creator who deleted their account left the details on the quote itself (deletion.js).
                noDetails: !(q.influencer?.payoutDetails?.method || q.payout?.to?.method)
            };
        });
        const amountOf = (rows) => rows.reduce((n, r) => n + r.amount, 0);
        const overdue = unpaidRows.filter((r) => r.overdue);
        const blocked = unpaidRows.filter((r) => r.noDetails);

        // The last six calendar months, oldest first.
        const monthKeys = Array.from({ length: 6 }, (_, i) => { const d = new Date(now); d.setDate(1); d.setMonth(d.getMonth() - (5 - i)); return dayKey(d).slice(0, 7); });
        const owedBy = Object.fromEntries((monthRows[0]?.owed || []).map((m) => [m._id, m.amount]));
        const paidBy = Object.fromEntries((monthRows[0]?.paid || []).map((m) => [m._id, m.amount]));

        const firstRow = await Activity.findOne({ scope: 'influencer' }).sort({ at: 1 }).select('at').lean();
        const data = {
            days, unit: hourly ? 'hour' : 'day', generatedAt: new Date(now),
            creators: {
                total, ...status, suspended: flags.suspended || 0, fresh: flags.fresh || 0, before: flags.before || 0,
                noPayout: flags.noPayout || 0, changed: flags.changed || 0, dormant, active7: active7.length, activeRange: activeRange.length
            },
            stages,
            videos: {
                pending: stages.recording + stages.video_changes,   // being made, or sent back to the influencer
                toReview: stages.video_review,
                completed: stages.payment_pending + stages.paid
            },
            queues: {
                applications: {
                    count: status.pending, oldest: applications[0]?.submittedAt || null,
                    items: applications.slice(0, 4).map((a) => ({ _id: a._id, name: a.name, channel: a.profile?.channelName || '', logo: pic(a.profile?.logo) || a.googlePicture || '', since: a.submittedAt }))
                },
                quotes: queue('quote_review'), scripts: queue('script_review'), videos: queue('video_review')
            },
            money: {
                unpaid: { count: stages.payment_pending, amount: amounts.payment_pending },
                overdue: { count: overdue.length, amount: amountOf(overdue) },
                blocked: { count: blocked.length, amount: amountOf(blocked) },
                paid: { count: stages.paid, amount: amounts.paid },
                paidRange: { count: paidRange[0]?.n || 0, amount: paidRange[0]?.amount || 0 },
                months: monthKeys.map((m) => ({ month: m, owed: owedBy[m] || 0, paid: paidBy[m] || 0 }))
            },
            unpaid: unpaidRows.slice(0, 8),
            late: { count: late.length, items: late.slice(0, 5).map((q) => ({ _id: q._id, number: q.number, product: q.productName, stage: q.stage, deliverBy: q.deliverBy, ...who(q.from) })) },
            daily,
            platforms: platformRows.map((p) => ({ key: p._id, n: p.n })),
            top: top.map((t) => ({ _id: t._id, name: t.name || '', channel: t.channel || '', logo: pic(t.logo), videos: t.videos, earned: t.earned, views: t.views, stars: t.stars ? Math.round(t.stars * 10) / 10 : null })),
            recent: recent.map(activityRow),
            trackingSince: firstRow?.at || null
        };
        cache = { at: now, key: days, data };
        res.json(data);
    } catch (err) { next(err); }
});

// ── Activity log ────────────────────────────────────────────────────────────
function activityRow(r, withIp = false) {
    return {
        _id: r._id, at: r.at, lastAt: r.lastAt || r.at, repeats: r.repeats || 0, creatorId: r.influencerId, name: r.name, channel: r.channel, email: r.email,
        action: r.action, kind: r.kind, label: r.label || Activity.ACTIONS[r.action]?.[1] || r.action, device: r.device || '', details: r.details || {},
        ...(withIp ? { ip: r.ip || '' } : {})
    };
}

/**
 * Who is in the portal now (2026-12-16, the user: "admins can view what they are doing, live"): each creator whose
 * last request came inside LIVE_MINUTES, with the latest thing they did. The admin page asks again every few seconds.
 * "Now" is the last request, not an open tab: a creator reading one screen without touching it drops off the list.
 * Only rows begun in the last day are read, so the index on `at` bounds the work however large the log grows.
 */
const LIVE_MINUTES = 5;
const liveNow = async () => {
    const now = Date.now();
    const rows = await Activity.aggregate([
        { $match: { scope: 'influencer', at: { $gte: new Date(now - DAY) }, lastAt: { $gte: new Date(now - LIVE_MINUTES * 60e3) }, influencerId: { $ne: null }, action: { $ne: 'locked' } } },
        { $sort: { lastAt: -1 } },
        { $group: { _id: '$influencerId', lastAt: { $first: '$lastAt' }, action: { $first: '$action' }, kind: { $first: '$kind' }, label: { $first: '$label' }, name: { $first: '$name' }, channel: { $first: '$channel' }, device: { $first: '$device' } } },
        { $sort: { lastAt: -1 } },
        { $limit: 24 }
    ]);
    return {
        at: new Date(now), minutes: LIVE_MINUTES,
        creators: rows.map((r) => ({ creatorId: r._id, name: r.name, channel: r.channel, action: r.action, kind: r.kind, label: r.label || Activity.ACTIONS[r.action]?.[1] || r.action, device: r.device || '', lastAt: r.lastAt }))
    };
};

router.get('/activity', async (req, res, next) => {
    try {
        const PAGE = 50;
        const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
        const filter = { scope: 'influencer' };
        if (Activity.KINDS.includes(req.query.kind)) filter.kind = req.query.kind;
        const creator = oid(req.query.creator);
        if (creator) filter.influencerId = creator;
        const days = Number(req.query.days);
        if (days > 0 && days <= 366) filter.at = { $gte: new Date(Date.now() - days * DAY) };
        const q = String(req.query.q || '').trim().slice(0, 80);
        if (q) {
            const rx = new RegExp(escapeRegExp(q), 'i');
            filter.$or = [{ name: rx }, { channel: rx }, { email: rx }, { label: rx }, { 'details.quote': rx }, { 'details.product': rx }];
        }
        const superAdmin = req.admin?.role === 'superadmin';
        const startOfToday = today().start;
        const [rows, stats, person, live] = await Promise.all([
            Activity.find(filter).sort({ at: -1, _id: -1 }).skip((page - 1) * PAGE).limit(PAGE + 1).lean(),
            page > 1 ? null : Promise.all([
                Activity.countDocuments({ scope: 'influencer', action: 'signin', at: { $gte: startOfToday } }),
                Activity.distinct('influencerId', { scope: 'influencer', lastAt: { $gte: startOfToday } }),
                Activity.distinct('influencerId', { scope: 'influencer', lastAt: { $gte: new Date(Date.now() - 7 * DAY) } }),
                Activity.countDocuments(filter)
            ]),
            creator && page === 1 ? Influencer.findById(creator).select('name email status active lastLoginAt googlePicture profile.channelName profile.logo').lean() : null,
            page > 1 ? null : liveNow()
        ]);
        res.json({
            rows: rows.slice(0, PAGE).map((r) => activityRow(r, superAdmin)), hasMore: rows.length > PAGE, page,
            ...(stats ? { stats: { signinsToday: stats[0], activeToday: stats[1].length, active7: stats[2].length, matching: stats[3] } } : {}),
            ...(live ? { live } : {}),
            ...(creator && page === 1 ? { creator: person ? { _id: person._id, name: person.name, email: person.email, status: person.status, active: person.active !== false, lastLoginAt: person.lastLoginAt, channel: person.profile?.channelName || '', logo: pic(person.profile?.logo) || person.googlePicture || '' } : { _id: creator, deleted: true } } : {})
        });
    } catch (err) { next(err); }
});

// ── Creators ────────────────────────────────────────────────────────────────
/** Bank details in full for super admins (they pay); the rest see only the last digits. */
const payoutFor = (admin, d) => {
    if (!d?.method) return null;
    if (admin?.role === 'superadmin') return { method: d.method, upi: d.upi, accountName: d.accountName, accountNumber: d.accountNumber, ifsc: d.ifsc, updatedAt: d.updatedAt };
    return { method: d.method, upi: d.upi ? `${d.upi[0]}•••@${d.upi.split('@')[1] || ''}` : '', accountName: d.accountName, accountNumber: d.accountNumber ? `••••${String(d.accountNumber).slice(-4)}` : '', ifsc: d.ifsc, updatedAt: d.updatedAt };
};

/** Work and money per influencer, for a list of ids. */
const workOf = async (ids) => {
    const [quotes, seen] = await Promise.all([
        InfluencerQuote.aggregate([
            { $match: { influencer: { $in: ids } } },
            {
                $group: {
                    _id: '$influencer', quotes: { $sum: 1 },
                    open: { $sum: { $cond: [{ $in: ['$stage', OPEN] }, 1, 0] } },
                    videos: { $sum: { $cond: [{ $in: ['$stage', DONE] }, 1, 0] } },
                    earned: { $sum: { $cond: [{ $in: ['$stage', DONE] }, { $ifNull: ['$payout.amount', 0] }, 0] } },
                    unpaid: { $sum: { $cond: [{ $eq: ['$stage', 'payment_pending'] }, { $ifNull: ['$payout.amount', 0] }, 0] } },
                    stars: { $avg: '$rating.stars' }
                }
            }
        ]),
        Activity.aggregate([{ $match: { scope: 'influencer', influencerId: { $in: ids } } }, { $group: { _id: '$influencerId', at: { $max: '$lastAt' } } }])
    ]);
    return { quotes: Object.fromEntries(quotes.map((x) => [String(x._id), x])), seen: Object.fromEntries(seen.map((x) => [String(x._id), x.at])) };
};

router.get('/creators', async (req, res, next) => {
    try {
        const PAGE = 50;
        const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
        const filter = {};
        if (STATUSES.includes(req.query.status)) filter.status = req.query.status;
        if (req.query.status === 'suspended') filter.active = false;
        // The dashboard's reminders: approved creators we can't pay yet, and approved creators who never sent a quote.
        if (req.query.only === 'no-payout') Object.assign(filter, { status: 'approved', 'payoutDetails.method': { $in: ['', null] } });
        if (req.query.only === 'no-quotes') Object.assign(filter, { status: 'approved', active: { $ne: false }, _id: { $nin: await InfluencerQuote.distinct('influencer') } });
        const q = String(req.query.q || '').trim().slice(0, 80);
        if (q) {
            const rx = new RegExp(escapeRegExp(q), 'i');
            filter.$or = [{ name: rx }, { email: rx }, { phone: rx }, { 'profile.channelName': rx }, { 'profile.city': rx }, { 'profile.state': rx }];
        }
        const sort = { seen: { lastLoginAt: -1, createdAt: -1 }, name: { name: 1 }, new: { createdAt: -1 } }[req.query.sort] || { createdAt: -1 };
        const [list, grouped, suspended] = await Promise.all([
            Influencer.find(filter).select('name email phone googlePicture status active lastLoginAt createdAt payoutDetails.method profile.channelName profile.logo profile.category profile.audienceSize profile.city profile.state profile.socials verification.totalFollowers')
                .collation({ locale: 'en', strength: 2 }).sort(sort).skip((page - 1) * PAGE).limit(PAGE + 1).lean(),
            Influencer.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
            Influencer.countDocuments({ active: false })
        ]);
        const rows = list.slice(0, PAGE);
        const work = await workOf(rows.map((r) => r._id));
        const counts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
        for (const g of grouped) if (g._id in counts) counts[g._id] = g.n;
        counts.all = STATUSES.reduce((n, s) => n + counts[s], 0);
        counts.suspended = suspended;
        res.json({
            creators: rows.map((i) => {
                const w = work.quotes[String(i._id)] || {};
                const seen = [i.lastLoginAt, work.seen[String(i._id)]].filter(Boolean).map((d) => new Date(d).getTime());
                return {
                    _id: i._id, name: i.name, email: i.email, phone: i.phone, status: i.status, active: i.active !== false, createdAt: i.createdAt,
                    channel: i.profile?.channelName || '', logo: pic(i.profile?.logo) || i.googlePicture || '', category: i.profile?.category || '',
                    audience: i.profile?.audienceSize || '', place: [i.profile?.city, i.profile?.state].filter(Boolean).join(', '),
                    socials: Object.fromEntries(Influencer.SOCIALS.map((k) => [k, !!i.profile?.socials?.[k]])),
                    followers: typeof i.verification?.totalFollowers === 'number' ? i.verification.totalFollowers : null,
                    payoutAdded: !!i.payoutDetails?.method, lastSeenAt: seen.length ? new Date(Math.max(...seen)) : null,
                    quotes: w.quotes || 0, open: w.open || 0, videos: w.videos || 0, earned: w.earned || 0, unpaid: w.unpaid || 0, stars: w.stars ? Math.round(w.stars * 10) / 10 : null
                };
            }),
            counts, hasMore: list.length > PAGE, page
        });
    } catch (err) { next(err); }
});

const findCreator = async (req, res) => {
    const inf = mongoose.isValidObjectId(req.params.id) ? await Influencer.findById(req.params.id) : null;
    if (!inf) res.status(404).json({ message: 'Influencer not found' });
    return inf;
};

/** One creator, whole: the account, their profile, and what their own dashboard would show them. */
const creatorView = async (admin, inf) => {
    const [quotes, activity, signins] = await Promise.all([
        InfluencerQuote.find({ influencer: inf._id }).select('number productName platform platforms pricing stage revision deliverBy timelineDays createdAt updatedAt payout rating verifiedViews video.submittedAt script.submittedAt script.title').sort({ createdAt: -1 }).limit(200).lean(),
        Activity.find({ scope: 'influencer', influencerId: inf._id }).sort({ at: -1 }).limit(12).lean(),
        Activity.countDocuments({ scope: 'influencer', influencerId: inf._id, action: 'signin', at: { $gte: new Date(Date.now() - 30 * DAY) } })
    ]);
    const amount = (f) => quotes.filter(f).reduce((n, q) => n + (q.payout?.amount || 0), 0);
    const rated = quotes.filter((q) => q.rating?.stars);
    const seen = [inf.lastLoginAt, activity[0]?.lastAt].filter(Boolean).map((d) => new Date(d).getTime());
    return {
        creator: {
            _id: inf._id, name: inf.name, email: inf.email, phone: inf.phone, googlePicture: inf.googlePicture, status: inf.status, active: inf.active !== false,
            profile: inf.profile, payout: payoutFor(admin, inf.payoutDetails), verification: inf.verification || null,
            changedAfterApproval: inf.changedAfterApproval?.fields?.length ? inf.changedAfterApproval : null, rejectionReason: inf.rejectionReason,
            createdAt: inf.createdAt, submittedAt: inf.submittedAt, decidedAt: inf.decidedAt, lastLoginAt: inf.lastLoginAt,
            lastSeenAt: seen.length ? new Date(Math.max(...seen)) : null
        },
        // The same sums the influencer's studio shows them (campaigns.js GET /quotes).
        summary: {
            total: quotes.length,
            active: quotes.filter((q) => OPEN.includes(q.stage)).length,
            videos: quotes.filter((q) => DONE.includes(q.stage)).length,
            earned: amount((q) => DONE.includes(q.stage)),
            paid: amount((q) => q.stage === 'paid'),
            pending: amount((q) => q.stage === 'payment_pending'),
            pipeline: quotes.filter((q) => OPEN.includes(q.stage) && !['quote_review', 'quote_changes'].includes(q.stage)).reduce((n, q) => n + InfluencerQuote.amountFor(q.pricing, q.pricing?.estimatedViews), 0),
            views: quotes.reduce((n, q) => n + (q.verifiedViews || 0), 0),
            avgStars: rated.length ? Math.round((rated.reduce((n, q) => n + q.rating.stars, 0) / rated.length) * 10) / 10 : null,
            signins30: signins
        },
        quotes,
        activity: activity.map((r) => activityRow(r, admin?.role === 'superadmin')),
        // What the edit form offers: the same lists the creator picks from.
        options: require('./index').OPTIONS
    };
};

router.get('/creators/:id', async (req, res, next) => {
    try {
        const inf = await findCreator(req, res);
        if (!inf) return;
        res.json(await creatorView(req.admin, inf));
    } catch (err) { next(err); }
});

/**
 * POST /creators/:id/dashboard-access — "Open dashboard": the creator's own portal for a super admin, as a student's
 * or teacher's opens. Answers with a one-time code (two minutes, used once), never a session; the student app's
 * /admin-access/influencer trades it at POST /api/influencer/auth/admin-access/exchange for a two-hour session
 * that can read and not change (auth.js).
 */
router.post('/creators/:id/dashboard-access', superAdminOnly, async (req, res, next) => {
    try {
        const inf = await findCreator(req, res);
        if (!inf) return;
        if (inf.active === false) return res.status(400).json({ message: 'This account is suspended. Reactivate it to open the dashboard.' });
        const { hashAccessCode, ACCESS_CODE_TTL_MS } = require('../controllers/adminUserController');
        const code = require('crypto').randomBytes(24).toString('base64url');
        await require('../models/AdminAccessCode').create({
            codeHash: hashAccessCode(code), userId: inf._id, kind: 'influencer',
            adminId: req.admin._id, adminName: req.admin.name || 'Super Admin', expiresAt: new Date(Date.now() + ACCESS_CODE_TTL_MS)
        });
        res.json({ code, expiresInSeconds: ACCESS_CODE_TTL_MS / 1000, name: inf.name });
    } catch (err) { next(err); }
});

/**
 * PUT /creators/:id { name, phone, ...profile } — an admin corrects a creator's details. The email is their Google
 * sign-in and the logo is theirs to upload, so neither changes here. Only what is typed wrongly is refused: an
 * account that never finished its profile can still have its name or phone fixed.
 */
router.put('/creators/:id', superAdminOnly, async (req, res, next) => {
    try {
        const inf = await findCreator(req, res);
        if (!inf) return;
        const portal = require('./index');
        const b = req.body || {};
        const errors = {};
        const name = String(b.name ?? '').trim();
        const phone = String(b.phone ?? '').trim();
        const digits = phone.replace(/\D/g, '');
        if (name.length < 2 || name.length > 80) errors.name = 'Enter their full name.';
        if (!/^\+?[\d\s().-]+$/.test(phone) || digits.length < 10 || digits.length > 15) errors.phone = 'Enter a valid mobile number.';
        const p = portal.readProfile(b);
        for (const [k, v] of Object.entries(portal.problems(p))) if (/^(socials\.|otherLinks\.|dob$)/.test(k)) errors[k] = v;
        if (b.category && !p.category) errors.category = 'Choose a category from the list.';
        if (b.pincode && !p.pincode) errors.pincode = 'Enter a 6-digit pincode.';
        if (Object.keys(errors).length) return res.status(400).json({ code: 'INVALID', errors, message: 'Check the highlighted fields.' });
        const before = inf.profile?.socials || {};
        const linksChanged = Influencer.SOCIALS.some((k) => (before[k] || '') !== (p.socials[k] || ''));
        p.logo = inf.profile?.logo || '';
        inf.name = name;
        inf.phone = phone;
        inf.profile = p;
        await inf.save();
        cache = null;
        res.json(await creatorView(req.admin, inf));
        // New links: the channels are checked again, as they are when the creator changes them.
        if (linksChanged) {
            require('./verify').verifyInfluencer(inf)
                .then((v) => Influencer.updateOne({ _id: inf._id }, { $set: { verification: { ...v, checkedBy: { _id: req.admin._id, name: req.admin.name } } } }))
                .catch((err) => console.warn('[influencer] re-verify after admin edit failed:', err.message));
        }
    } catch (err) { next(err); }
});

/**
 * DELETE /creators/:id — the account is removed and they can no longer sign in. Money comes first: while a
 * verified payout is unpaid the account stays (their bank details live on it). Quotes still in progress need
 * ?force=1 and are closed as declined; finished quotes stay as records, with the creator's details as signed.
 */
router.delete('/creators/:id', superAdminOnly, async (req, res, next) => {
    try {
        const inf = await findCreator(req, res);
        if (!inf) return;
        const [unpaid, open] = await Promise.all([
            InfluencerQuote.find({ influencer: inf._id, stage: 'payment_pending' }).select('payout.amount').lean(),
            InfluencerQuote.find({ influencer: inf._id, stage: { $in: OPEN } })
        ]);
        if (unpaid.length) {
            const amount = unpaid.reduce((n, q) => n + (q.payout?.amount || 0), 0);
            return res.status(409).json({ code: 'UNPAID', count: unpaid.length, amount, message: `₹${amount.toLocaleString('en-IN')} is still owed to this creator on ${unpaid.length} verified video${unpaid.length > 1 ? 's' : ''}. Mark ${unpaid.length > 1 ? 'them' : 'it'} paid first, or suspend the account instead.` });
        }
        if (open.length && String(req.query.force) !== '1') {
            return res.status(409).json({ code: 'OPEN_QUOTES', count: open.length, message: `This creator has ${open.length} quote${open.length > 1 ? 's' : ''} in progress. Deleting the account closes ${open.length > 1 ? 'them' : 'it'}.` });
        }
        for (const q of open) {
            q.stage = 'declined';
            q.timeline.push({ who: req.admin.name, text: 'Closed — the creator’s account was deleted' });
            await q.save();
        }
        await inf.deleteOne();
        cache = null;
        if (process.env.CLOUDINARY_CLOUD_NAME) {
            try { require('../config/cloudinary').uploader.destroy(`influencers/logos/${inf._id}`).catch(() => { }); } catch { /* the logo stays */ }
        }
        res.json({ deleted: true, name: inf.name, closedQuotes: open.length });
    } catch (err) { next(err); }
});

module.exports = router;
