/**
 * Admin → Influencers → Products, Quotes, Script approval, Video verify (2026-11-25), at /api/admin/influencer-campaigns.
 *
 *   Products   GET/POST /products, PUT/DELETE /products/:id, POST /products/:id/resources (a shared link, saved in the database),
 *              DELETE /products/:id/resources/:rid
 *   Quotes     GET /quotes?stage=&q=, GET /summary (badge counts),
 *              POST /quotes/:id/quote   { action: approve | changes | decline, note }
 *              POST /quotes/:id/script  { action: approve | changes, note }
 *              PUT  /quotes/:id/script  { title, hook, body, cta, notes, durationSec, approve? } → the admin's edit (and approval)
 *              POST /quotes/:id/retrieve           → the video's details from the platform
 *              POST /quotes/:id/verify  { stars, note, views } → payment pending, with the amount worked out
 *              POST /quotes/:id/video-changes { note }
 *              POST /quotes/:id/payment { action: paid | pending, reference, note } → mark paid, or undo it
 */
const express = require('express');
const mongoose = require('mongoose');
const { protectAdmin, superAdminOnly } = require('../middleware/authMiddleware');
const { InfluencerProduct, InfluencerQuote, STAGES, LIMITS, countFromOf } = require('./campaignModels');
const { retrieveVideo } = require('./videoCheck');

const router = express.Router();
router.use(protectAdmin);
router.use(express.json({ limit: '2mb' }));

const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const by = (req) => ({ by: req.admin._id, byName: req.admin.name || 'Admin', at: new Date() });

// ── Products and resources ──────────────────────────────────────────────────
// Resources are links the admins share (Drive folders, brand kits, reference videos…), kept in the database.
const KINDS = ['link', 'image', 'video', 'document', 'file'];
// The cover is a small JPEG the browser has already resized, kept on the product itself.
const COVER = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/;
const storeCover = (dataUrl) => {
    if (dataUrl.length > 1_500_000) { const e = new Error('The cover image is too large. Use a smaller one.'); e.status = 400; throw e; }
    return dataUrl;
};

const readProduct = async (b = {}, current = {}) => {
    const p = {
        name: str(b.name, 100), tagline: str(b.tagline, 160), description: str(b.description, 4000), category: str(b.category, 60),
        website: str(b.website, 300), hashtags: str(b.hashtags, 300), active: b.active !== false,
        keyPoints: (Array.isArray(b.keyPoints) ? b.keyPoints : String(b.keyPoints || '').split('\n')).map((x) => str(x, 200)).filter(Boolean).slice(0, 12)
    };
    if (p.website && !/^https?:\/\//i.test(p.website)) p.website = `https://${p.website}`;
    if (typeof b.cover === 'string' && b.cover.startsWith('data:')) {
        if (!COVER.test(b.cover)) { const e = new Error('Use a PNG, JPG or WebP cover.'); e.status = 400; throw e; }
        p.cover = storeCover(b.cover);
    } else if (b.cover === '') p.cover = '';
    else p.cover = current.cover || '';
    return p;
};

router.get('/products', async (req, res, next) => {
    try {
        const [products, counts] = await Promise.all([
            InfluencerProduct.find().sort({ active: -1, updatedAt: -1 }).lean(),
            InfluencerQuote.aggregate([{ $group: { _id: '$product', n: { $sum: 1 } } }])
        ]);
        const n = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
        res.json({ products: products.map((p) => ({ ...p, quotes: n[String(p._id)] || 0 })) });
    } catch (err) { next(err); }
});

router.post('/products', async (req, res, next) => {
    try {
        const p = await readProduct(req.body);
        if (p.name.length < 2) return res.status(400).json({ errors: { name: 'Enter the product name.' }, message: 'Enter the product name.' });
        const doc = await InfluencerProduct.create({ ...p, createdBy: req.admin._id });
        res.status(201).json(doc);
    } catch (err) { if (err.status) return res.status(err.status).json({ message: err.message }); next(err); }
});

const findProduct = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) { res.status(404).json({ message: 'Product not found' }); return null; }
    const p = await InfluencerProduct.findById(req.params.id);
    if (!p) res.status(404).json({ message: 'Product not found' });
    return p;
};

router.put('/products/:id', async (req, res, next) => {
    try {
        const doc = await findProduct(req, res);
        if (!doc) return;
        const p = await readProduct(req.body, doc);
        if (p.name.length < 2) return res.status(400).json({ errors: { name: 'Enter the product name.' }, message: 'Enter the product name.' });
        Object.assign(doc, p);
        await doc.save();
        res.json(doc);
    } catch (err) { if (err.status) return res.status(err.status).json({ message: err.message }); next(err); }
});

router.delete('/products/:id', async (req, res, next) => {
    try {
        const doc = await findProduct(req, res);
        if (!doc) return;
        // A product with quotes is hidden rather than deleted, so those quotes keep their product.
        if (await InfluencerQuote.exists({ product: doc._id })) {
            doc.active = false;
            await doc.save();
            return res.json({ hidden: true, product: doc });
        }
        await doc.deleteOne();
        res.json({ deleted: true });
    } catch (err) { next(err); }
});

/** POST /products/:id/resources { title, url, kind, note } — a shared link. */
router.post('/products/:id/resources', async (req, res, next) => {
    try {
        const doc = await findProduct(req, res);
        if (!doc) return;
        let url = str(req.body?.url, 1000);
        if (!url) return res.status(400).json({ field: 'url', message: 'Paste a link.' });
        if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
        try { new URL(url); } catch { return res.status(400).json({ field: 'url', message: 'Enter a valid link.' }); }
        doc.resources.push({
            kind: KINDS.includes(req.body?.kind) ? req.body.kind : 'link',
            title: str(req.body?.title, 140) || url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 80),
            url,
            note: str(req.body?.note, 400)
        });
        await doc.save();
        res.status(201).json(doc);
    } catch (err) { next(err); }
});

router.delete('/products/:id/resources/:rid', async (req, res, next) => {
    try {
        const doc = await findProduct(req, res);
        if (!doc) return;
        doc.resources = doc.resources.filter((r) => String(r._id) !== req.params.rid);
        await doc.save();
        res.json(doc);
    } catch (err) { next(err); }
});

// ── Quotes ──────────────────────────────────────────────────────────────────
const populateQuote = (q) => q.populate('influencer', 'name email phone profile.channelName profile.logo profile.socials profile.audienceSize verification.totalFollowers payoutDetails');
/** Bank details in full for super admins (they pay); the rest see only the last digits. */
const maskPayout = (admin, row) => {
    if (admin?.role === 'superadmin') return row;
    const tail = (x) => (x ? `••••${String(x).slice(-4)}` : '');
    const masked = (d) => ({ method: d.method, upi: d.upi ? `${d.upi[0]}•••@${d.upi.split('@')[1] || ''}` : '', accountName: d.accountName, accountNumber: tail(d.accountNumber), ifsc: d.ifsc });
    if (row?.influencer?.payoutDetails) row.influencer.payoutDetails = masked(row.influencer.payoutDetails);
    // The copy a quote keeps when its creator deleted their account while it was still owed (deletion.js).
    if (row?.payout?.to) row.payout.to = masked(row.payout.to);
    return row;
};

router.get('/summary', async (req, res, next) => {
    try {
        const grouped = await InfluencerQuote.aggregate([{ $group: { _id: '$stage', n: { $sum: 1 } } }]);
        const c = Object.fromEntries(STAGES.map((s) => [s, 0]));
        for (const g of grouped) c[g._id] = g.n;
        res.json({ quotes: c.quote_review, scripts: c.script_review, videos: c.video_review, payments: c.payment_pending, stages: c });
    } catch (err) { next(err); }
});

router.get('/quotes', async (req, res, next) => {
    try {
        const filter = {};
        const stages = String(req.query.stage || '').split(',').filter((s) => STAGES.includes(s));
        if (stages.length) filter.stage = { $in: stages };
        const q = str(req.query.q, 80);
        if (q) {
            const rx = new RegExp(escapeRegExp(q), 'i');
            filter.$or = [{ number: rx }, { productName: rx }, { 'from.name': rx }, { 'from.channelName': rx }, { 'from.email': rx }];
        }
        const PAGE = 100;
        const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
        const quotes = await populateQuote(InfluencerQuote.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * PAGE).limit(PAGE + 1)).lean();
        res.json({ quotes: quotes.slice(0, PAGE).map((x) => maskPayout(req.admin, x)), hasMore: quotes.length > PAGE, page });
    } catch (err) { next(err); }
});

const findQuote = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) { res.status(404).json({ message: 'Quote not found' }); return null; }
    const q = await InfluencerQuote.findById(req.params.id);
    if (!q) res.status(404).json({ message: 'Quote not found' });
    return q;
};
const reply = async (res, q) => { await populateQuote(q); res.json(maskPayout(res.req.admin, q.toObject())); };

router.post('/quotes/:id/quote', superAdminOnly, async (req, res, next) => {
    try {
        const q = await findQuote(req, res);
        if (!q) return;
        if (q.stage !== 'quote_review') return res.status(409).json({ message: 'This quote is not waiting for a decision.' });
        const action = req.body?.action;
        const note = str(req.body?.note, 1000);
        if (!['approve', 'changes', 'decline'].includes(action)) return res.status(400).json({ message: 'Choose approve, ask for changes or decline.' });
        if (action !== 'approve' && note.length < 5) return res.status(400).json({ field: 'note', message: 'Tell the influencer why, in a few words.' });
        q.stage = action === 'approve' ? 'scripting' : action === 'changes' ? 'quote_changes' : 'declined';
        q.quoteDecision = { action: action === 'approve' ? 'approved' : action === 'changes' ? 'changes' : 'declined', note, ...by(req) };
        q.timeline.push({ who: req.admin.name, text: action === 'approve' ? 'Quote approved — script next' : action === 'changes' ? 'Quote sent back for changes' : 'Quote declined' });
        await q.save();
        await reply(res, q);
    } catch (err) { next(err); }
});

router.post('/quotes/:id/script', async (req, res, next) => {
    try {
        const q = await findQuote(req, res);
        if (!q) return;
        if (q.stage !== 'script_review') return res.status(409).json({ message: 'This script is not waiting for a decision.' });
        const action = req.body?.action;
        const note = str(req.body?.note, 1000);
        if (!['approve', 'changes'].includes(action)) return res.status(400).json({ message: 'Choose approve or ask for changes.' });
        if (action === 'changes' && note.length < 5) return res.status(400).json({ field: 'note', message: 'Tell the influencer what to change.' });
        q.stage = action === 'approve' ? 'recording' : 'script_changes';
        q.scriptDecision = { action: action === 'approve' ? 'approved' : 'changes', note, ...by(req) };
        q.timeline.push({ who: req.admin.name, text: action === 'approve' ? 'Script approved — recording can start' : 'Script sent back for changes' });
        await q.save();
        await reply(res, q);
    } catch (err) { next(err); }
});

// An admin fixes the script themselves rather than sending it back; the influencer's version stays in the history.
router.put('/quotes/:id/script', async (req, res, next) => {
    try {
        const q = await findQuote(req, res);
        if (!q) return;
        if (q.stage !== 'script_review') return res.status(409).json({ message: 'This script is not waiting for a decision.' });
        const b = req.body || {};
        const s = { title: str(b.title, 140), hook: str(b.hook, 600), body: str(b.body, 8000), cta: str(b.cta, 400), notes: str(b.notes, 1000), durationSec: Math.max(0, Math.min(3600, Math.round(Number(b.durationSec) || 0))), editedBy: req.admin.name || 'Admin', submittedAt: new Date() };
        const e = {};
        if (s.title.length < 3) e.title = 'Give the script a title.';
        if (s.hook.length < 5) e.hook = 'Write the opening hook.';
        if (s.body.length < 30) e.body = 'Write the script, at least 30 characters.';
        if (s.cta.length < 3) e.cta = 'Add the call to action.';
        if (Object.keys(e).length) return res.status(400).json({ code: 'INVALID', errors: e, message: 'Some parts of the script are missing.' });
        if (q.script) q.scriptHistory.push(q.script);
        q.script = s;
        q.timeline.push({ who: req.admin.name, text: `Script edited by ${s.editedBy} (v${q.scriptHistory.length + 1})` });
        if (b.approve === true) {
            q.stage = 'recording';
            q.scriptDecision = { action: 'approved', note: str(b.note, 1000) || 'Approved with our edits.', ...by(req) };
            q.timeline.push({ who: req.admin.name, text: 'Script approved — recording can start' });
        }
        await q.save();
        await reply(res, q);
    } catch (err) { next(err); }
});

router.post('/quotes/:id/retrieve', async (req, res, next) => {
    try {
        const q = await findQuote(req, res);
        if (!q) return;
        const links = q.videos?.length ? q.videos : q.video?.url ? [{ key: q.platform, url: q.video.url }] : [];
        if (!links.length) return res.status(409).json({ message: 'No video link has been sent for this quote yet.' });
        const found = await Promise.all(links.map((l) => retrieveVideo(l.url).catch(() => ({ status: 'error', url: l.url, message: 'Could not be checked just now.' }))));
        // Is each post on the influencer's own channel, and made after the quote? (2026-11-27)
        const inf = await require('./model').findById(q.influencer).select('profile.socials').lean();
        const socials = inf?.profile?.socials || {};
        let ytChannel = null;
        if (found.some((d) => d.platform === 'youtube' && d.channelId) && socials.youtube) {
            const ch = await require('./verify').checkYouTube(socials.youtube).catch(() => null);
            ytChannel = ch?.status === 'found' ? String(ch.url).split('/channel/')[1] : null;
        }
        const igHandle = (() => { try { return new URL(socials.instagram).pathname.split('/').filter(Boolean)[0]?.toLowerCase() || ''; } catch { return ''; } })();
        for (const d of found) {
            if (d.status !== 'found') { d.owner = 'unknown'; continue; }
            if (d.platform === 'youtube') d.owner = !ytChannel || !d.channelId ? 'unknown' : d.channelId === ytChannel ? 'match' : 'mismatch';
            else if (d.platform === 'instagram') d.owner = !igHandle || !d.channel ? 'unknown' : d.channel.toLowerCase().replace(/^@/, '') === igHandle ? 'match' : 'mismatch';
            else d.owner = 'unknown';
            d.beforeQuote = !!(d.publishedAt && new Date(d.publishedAt) < new Date(q.createdAt));
        }
        q.videosData = found.map((d, i) => ({ ...d, key: links[i].key, checkedBy: req.admin.name }));
        q.videoData = q.videosData[0];
        q.markModified('videosData');
        q.markModified('videoData');
        await q.save();
        await reply(res, q);
    } catch (err) { next(err); }
});

router.post('/quotes/:id/verify', superAdminOnly, async (req, res, next) => {
    try {
        const q = await findQuote(req, res);
        if (!q) return;
        if (q.stage !== 'video_review') return res.status(409).json({ message: 'This video is not waiting for verification.' });
        const stars = Math.round(Number(req.body?.stars));
        if (!(stars >= 1 && stars <= 5)) return res.status(400).json({ field: 'stars', message: 'Give the video 1 to 5 stars.' });
        const typed = req.body?.views;
        // Views across every platform's post, unless the admin typed the count.
        const found = (q.videosData || (q.videoData ? [q.videoData] : [])).filter((d) => typeof d?.views === 'number');
        const retrieved = found.length ? found.reduce((n, d) => n + d.views, 0) : undefined;
        const views = typed !== undefined && typed !== '' && typed !== null ? Math.round(Number(typed)) : retrieved;
        const needsViews = q.pricing.model !== 'fixed';
        if (needsViews && !(Number.isFinite(views) && views >= 0)) return res.status(400).json({ field: 'views', message: 'Retrieve the details or type the view count.' });
        // Per-view quotes: views are counted on the agreed day, not whenever someone clicks (2026-11-26).
        const countFrom = countFromOf(q);
        if (needsViews && countFrom && Date.now() < countFrom.getTime() && !req.body?.early) {
            return res.status(409).json({ code: 'TOO_EARLY', countFrom, message: `Views on this quote are counted from ${countFrom.toDateString()}. Verify early only if you have agreed it with the influencer.` });
        }
        const notMine = (q.videosData || []).filter((d) => d?.owner === 'mismatch' || d?.beforeQuote);
        if (notMine.length && !req.body?.notOwnOk) {
            return res.status(409).json({ code: 'NOT_OWN_POST', message: `${notMine.length > 1 ? 'Some posts are' : 'A post is'} not on the influencer’s own channel, or was published before this quote. Verify only if you have checked it.` });
        }
        const amount = InfluencerQuote.amountFor(q.pricing, Number.isFinite(views) ? views : 0);
        if (amount > LIMITS.maxPayout && !req.body?.largeOk) {
            return res.status(409).json({ code: 'LARGE_PAYOUT', amount, message: `This works out to ₹${amount.toLocaleString('en-IN')}, above the ₹${LIMITS.maxPayout.toLocaleString('en-IN')} limit. Confirm only if it is agreed.` });
        }
        q.verifiedViews = Number.isFinite(views) ? views : null;
        q.viewsCountedAt = new Date();
        q.rating = { stars, note: str(req.body?.note, 1000), ...by(req) };
        q.videoDecision = { action: 'verified', note: str(req.body?.note, 1000), ...by(req) };
        q.payout = { amount: InfluencerQuote.amountFor(q.pricing, q.verifiedViews || 0), status: 'pending', at: new Date() };
        q.stage = 'payment_pending';
        q.timeline.push({ who: req.admin.name, text: `Video verified · ${stars}★ · payment pending` });
        await q.save();
        await reply(res, q);
    } catch (err) { next(err); }
});

router.post('/quotes/:id/video-changes', async (req, res, next) => {
    try {
        const q = await findQuote(req, res);
        if (!q) return;
        if (q.stage !== 'video_review') return res.status(409).json({ message: 'This video is not waiting for verification.' });
        const note = str(req.body?.note, 1000);
        if (note.length < 5) return res.status(400).json({ field: 'note', message: 'Tell the influencer what is wrong.' });
        q.stage = 'video_changes';
        q.videoDecision = { action: 'changes', note, ...by(req) };
        q.timeline.push({ who: req.admin.name, text: 'Video link sent back' });
        await q.save();
        await reply(res, q);
    } catch (err) { next(err); }
});

// Payment status (2026-11-27): payment pending ⇄ paid. The influencer sees the 15–30 day payment window.
router.post('/quotes/:id/payment', superAdminOnly, async (req, res, next) => {
    try {
        const q = await findQuote(req, res);
        if (!q) return;
        const action = req.body?.action;
        if (action === 'paid') {
            if (q.stage !== 'payment_pending') return res.status(409).json({ message: 'This quote is not waiting for payment.' });
            // A creator who deleted their account left the details on the quote (payout.to, deletion.js).
            const owner = await require('./model').findById(q.influencer).select('payoutDetails').lean();
            const pd = owner ? owner.payoutDetails : q.payout?.to;
            if (!pd?.method) return res.status(409).json({ code: 'NO_PAYOUT_DETAILS', message: owner ? 'The influencer has not added their UPI or bank details yet.' : 'This creator deleted their account without adding UPI or bank details, so there is nowhere to send this payment.' });
            q.set({ 'payout.status': 'paid', 'payout.paidAt': new Date(), 'payout.reference': str(req.body?.reference, 120), 'payout.note': str(req.body?.note, 500), 'payout.byName': req.admin.name || 'Admin' });
            q.stage = 'paid';
            q.timeline.push({ who: req.admin.name, text: `Marked paid${q.payout.reference ? ` · ref ${q.payout.reference}` : ''}` });
        } else if (action === 'pending') {
            if (q.stage !== 'paid') return res.status(409).json({ message: 'This quote is not marked paid.' });
            q.set({ 'payout.status': 'pending', 'payout.paidAt': null, 'payout.reference': '', 'payout.note': '', 'payout.byName': '' });
            q.stage = 'payment_pending';
            q.timeline.push({ who: req.admin.name, text: 'Payment moved back to pending' });
        } else return res.status(400).json({ message: 'Choose paid or pending.' });
        await q.save();
        await reply(res, q);
    } catch (err) { next(err); }
});

module.exports = router;
