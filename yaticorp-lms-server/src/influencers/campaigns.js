/**
 * The approved influencer's campaign flow (2026-11-25), under /api/influencer (after protectInfluencer):
 *   GET  /products                 our products and their resources
 *   GET  /quotes                   their quotes + earnings summary
 *   POST /quotes                   a signed quote for a product
 *   PUT  /quotes/:id               a quote sent back for changes, revised and signed again
 *   POST /quotes/:id/script        the script, once the quote is approved (or sent back)
 *   POST /quotes/:id/video         the published video link, once the script is approved (or sent back)
 */
const express = require('express');
const mongoose = require('mongoose');
const { InfluencerProduct, InfluencerQuote, PRICING, PLATFORMS, LIMITS } = require('./campaignModels');
const { identify } = require('./videoCheck');

const router = express.Router();

router.use((req, res, next) => {
    if (req.influencer?.status !== 'approved') return res.status(403).json({ code: 'NOT_APPROVED', message: 'Campaigns open once your application is approved.' });
    next();
});

const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const money = (v) => { const n = Math.round(Number(v) * 100) / 100; return Number.isFinite(n) && n >= 0 ? n : NaN; };
const SIGNATURE = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;
const OPEN_FOR_QUOTE = ['quote_review', 'quote_changes', 'scripting', 'script_review', 'script_changes', 'recording', 'video_review', 'video_changes'];

/** What the influencer sees of a quote: no admin ids or names (2026-11-26) — the team speaks as "Yaticorp team". */
const TEAM = 'Yaticorp team';
const view = (q) => {
    const o = q.toObject ? q.toObject() : q;
    delete o.signature?.ip;
    for (const d of [o.quoteDecision, o.scriptDecision, o.videoDecision, o.rating]) if (d) { delete d.by; delete d.byName; }
    if (o.script?.editedBy) o.script.editedBy = TEAM;
    for (const h of o.scriptHistory || []) if (h.editedBy) h.editedBy = TEAM;
    for (const d of o.videosData || []) if (d) delete d.checkedBy;
    if (o.videoData) delete o.videoData.checkedBy;
    const mine = String(o.from?.name || '');
    o.timeline = (o.timeline || []).map((t) => ({ ...t, who: t.who === mine ? 'You' : TEAM, text: String(t.text || '').replace(/^Script edited by .+? \(/, 'Script edited by Yaticorp team (') }));
    return o;
};

const productView = (p) => ({
    _id: p._id, name: p.name, tagline: p.tagline, description: p.description, category: p.category, website: p.website,
    cover: p.cover, keyPoints: p.keyPoints, hashtags: p.hashtags, resources: p.resources, updatedAt: p.updatedAt
});

router.get('/products', async (req, res, next) => {
    try {
        const list = await InfluencerProduct.find({ active: true }).sort({ updatedAt: -1 }).lean();
        res.json({ products: list.map(productView), options: { pricing: PRICING, platforms: PLATFORMS } });
    } catch (err) { next(err); }
});

router.get('/quotes', async (req, res, next) => {
    try {
        const quotes = await InfluencerQuote.find({ influencer: req.influencer._id }).sort({ createdAt: -1 }).lean();
        const sum = (f) => quotes.filter(f).reduce((n, q) => n + (q.payout?.amount || 0), 0);
        const summary = {
            total: quotes.length,
            active: quotes.filter((q) => OPEN_FOR_QUOTE.includes(q.stage)).length,
            earned: sum((q) => ['payment_pending', 'paid'].includes(q.stage)),
            paid: sum((q) => q.stage === 'paid'),
            pending: sum((q) => q.stage === 'payment_pending'),
            // What the open quotes could pay at their estimated views.
            pipeline: quotes.filter((q) => OPEN_FOR_QUOTE.includes(q.stage) && !['quote_review', 'quote_changes'].includes(q.stage))
                .reduce((n, q) => n + InfluencerQuote.amountFor(q.pricing, q.pricing?.estimatedViews), 0),
            avgStars: (() => { const r = quotes.filter((q) => q.rating?.stars); return r.length ? Math.round((r.reduce((n, q) => n + q.rating.stars, 0) / r.length) * 10) / 10 : null; })()
        };
        res.json({ quotes: quotes.map(view), summary });
    } catch (err) { next(err); }
});

/** Body → the quote's fields, or { errors }. */
const readQuote = (b = {}) => {
    const e = {};
    const pricing = {
        model: PRICING.includes(b.pricing?.model) ? b.pricing.model : '',
        baseAmount: money(b.pricing?.baseAmount || 0),
        rate: money(b.pricing?.rate || 0),
        per: Math.max(1, Math.round(Number(b.pricing?.per) || 1000)),
        viewCap: Math.max(0, Math.round(Number(b.pricing?.viewCap) || 0)),
        estimatedViews: Math.max(0, Math.round(Number(b.pricing?.estimatedViews) || 0)),
        currency: 'INR'
    };
    if (!pricing.model) e.model = 'Choose how you want to be paid.';
    if (Number.isNaN(pricing.baseAmount)) e.baseAmount = 'Enter a valid amount.';
    if (Number.isNaN(pricing.rate)) e.rate = 'Enter a valid amount.';
    if (['fixed', 'base_plus_views'].includes(pricing.model) && !(pricing.baseAmount > 0)) e.baseAmount = 'Enter your base price.';
    if (['per_views', 'base_plus_views'].includes(pricing.model) && !(pricing.rate > 0)) e.rate = 'Enter the amount per views.';
    // Limits (2026-11-27): no runaway quotes.
    if (!LIMITS.perOptions.includes(pricing.per)) pricing.per = 1000;
    if (pricing.baseAmount > LIMITS.maxBase) e.baseAmount = `The most you can quote is ₹${LIMITS.maxBase.toLocaleString('en-IN')}.`;
    if (pricing.rate * (1000 / pricing.per) > LIMITS.maxRatePer1000) e.rate = `The most is ₹${LIMITS.maxRatePer1000.toLocaleString('en-IN')} per 1,000 views.`;
        if (pricing.model === 'fixed') { pricing.rate = 0; pricing.viewCap = 0; }
    if (pricing.model === 'per_views') pricing.baseAmount = 0;
    // One or more platforms, ticked as checkboxes; a lone `platform` still works.
    const asked = Array.isArray(b.platforms) ? b.platforms : b.platform ? [b.platform] : [];
    const platforms = PLATFORMS.filter((p) => asked.includes(p));
    const platform = platforms[0] || '';
    if (!platform) e.platform = 'Tick at least one platform you will publish on.';
    const deliverables = str(b.deliverables, 1000);
    if (deliverables.length < 10) e.deliverables = 'Describe what you will deliver.';
    const timelineDays = Math.round(Number(b.timelineDays) || 0);
    if (timelineDays < 1 || timelineDays > 120) e.timelineDays = 'Enter 1 to 120 days.';
    const sigName = str(b.signature?.name, 80);
    const sigImage = typeof b.signature?.image === 'string' ? b.signature.image : '';
    if (sigName.length < 2) e.signatureName = 'Type your full name to sign.';
    if (!SIGNATURE.test(sigImage) || sigImage.length > 400_000) e.signature = 'Sign the quote before sending it.';
    if (!b.agree) e.agree = 'Accept the terms to send the quote.';
    const deliverBy = new Date(Date.now() + timelineDays * 864e5);
    return { errors: e, data: { deliverBy, platform, platforms, deliverables, timelineDays, pricing, notes: str(b.notes, 1000), sigName, sigImage } };
};

const letterhead = (inf) => ({
    name: inf.name, channelName: inf.profile?.channelName || '', logo: inf.profile?.logo || '', email: inf.email, phone: inf.phone,
    city: inf.profile?.city || '', state: inf.profile?.state || '', country: inf.profile?.country || ''
});

router.post('/quotes', async (req, res, next) => {
    try {
        const pid = req.body?.product;
        const product = mongoose.isValidObjectId(pid) ? await InfluencerProduct.findOne({ _id: pid, active: true }) : null;
        const { errors, data } = readQuote(req.body);
        if (!product) errors.product = 'Choose a product.';
        if (Object.keys(errors).length) return res.status(400).json({ code: 'INVALID', errors, message: 'Some details are missing. Check the highlighted fields.' });
        // One open quote per product at a time; once it is verified, paid or declined a new one can be sent.
        const open = await InfluencerQuote.exists({ influencer: req.influencer._id, product: product._id, stage: { $in: OPEN_FOR_QUOTE } });
        if (open) return res.status(409).json({ code: 'OPEN_QUOTE', message: 'You have a quote in progress for this product. You can send a new one once it is finished.' });
        const q = await InfluencerQuote.create({
            influencer: req.influencer._id, product: product._id, productName: product.name, from: letterhead(req.influencer),
            platform: data.platform, platforms: data.platforms, deliverables: data.deliverables, timelineDays: data.timelineDays, deliverBy: data.deliverBy, pricing: data.pricing, notes: data.notes,
            signature: { image: data.sigImage, name: data.sigName, signedAt: new Date(), ip: req.ip },
            timeline: [{ who: req.influencer.name, text: 'Quote signed and sent' }]
        });
        res.status(201).json(view(q));
    } catch (err) {
        if (err?.code === 11000 && /openKey/.test(err.message)) return res.status(409).json({ code: 'OPEN_QUOTE', message: 'You have a quote in progress for this product. You can send a new one once it is finished.' });
        next(err);
    }
});

const mine = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) { res.status(404).json({ message: 'Quote not found' }); return null; }
    const q = await InfluencerQuote.findOne({ _id: req.params.id, influencer: req.influencer._id });
    if (!q) { res.status(404).json({ message: 'Quote not found' }); return null; }
    return q;
};

router.put('/quotes/:id', async (req, res, next) => {
    try {
        const q = await mine(req, res);
        if (!q) return;
        if (q.stage !== 'quote_changes') return res.status(409).json({ message: 'This quote cannot be changed now.' });
        const { errors, data } = readQuote(req.body);
        if (Object.keys(errors).length) return res.status(400).json({ code: 'INVALID', errors, message: 'Some details are missing. Check the highlighted fields.' });
        Object.assign(q, { deliverBy: data.deliverBy, platform: data.platform, platforms: data.platforms, deliverables: data.deliverables, timelineDays: data.timelineDays, pricing: data.pricing, notes: data.notes });
        q.signature = { image: data.sigImage, name: data.sigName, signedAt: new Date(), ip: req.ip };
        q.from = letterhead(req.influencer);
        q.revision += 1;
        q.stage = 'quote_review';
        q.timeline.push({ who: req.influencer.name, text: `Revised quote (v${q.revision}) signed and sent` });
        await q.save();
        res.json(view(q));
    } catch (err) { next(err); }
});

router.post('/quotes/:id/script', async (req, res, next) => {
    try {
        const q = await mine(req, res);
        if (!q) return;
        if (!['scripting', 'script_changes'].includes(q.stage)) return res.status(409).json({ message: 'A script can be sent once the quote is approved.' });
        const b = req.body || {};
        const s = { title: str(b.title, 140), hook: str(b.hook, 600), body: str(b.body, 8000), cta: str(b.cta, 400), notes: str(b.notes, 1000), durationSec: Math.max(0, Math.min(3600, Math.round(Number(b.durationSec) || 0))), submittedAt: new Date() };
        const e = {};
        if (s.title.length < 3) e.title = 'Give the script a title.';
        if (s.hook.length < 5) e.hook = 'Write the opening hook.';
        if (s.body.length < 30) e.body = 'Write the script, at least 30 characters.';
        if (s.cta.length < 3) e.cta = 'Add the call to action.';
        if (Object.keys(e).length) return res.status(400).json({ code: 'INVALID', errors: e, message: 'Some parts of the script are missing.' });
        if (q.script) q.scriptHistory.push(q.script);
        q.script = s;
        q.stage = 'script_review';
        q.timeline.push({ who: req.influencer.name, text: q.scriptHistory.length ? `Revised script sent (v${q.scriptHistory.length + 1})` : 'Script sent for approval' });
        await q.save();
        res.json(view(q));
    } catch (err) { next(err); }
});

router.post('/quotes/:id/video', async (req, res, next) => {
    try {
        const q = await mine(req, res);
        if (!q) return;
        if (!['recording', 'video_changes'].includes(q.stage)) return res.status(409).json({ message: 'The video link can be sent once the script is approved.' });
        // One link per platform on the quote: { links: { instagram_reel: url, youtube_short: url } }, or a lone `url`.
        const keys = q.platforms?.length ? q.platforms : [q.platform];
        const given = req.body?.links && typeof req.body.links === 'object' ? req.body.links : { [keys[0]]: req.body?.url };
        const errors = {};
        const videos = [];
        for (const key of keys) {
            const family = key.split('_')[0];   // instagram | youtube | facebook | linkedin
            const raw = str(given[key], 500);
            const url = raw && !/^https?:\/\//i.test(raw) ? `https://${raw}` : raw;
            const t = url ? identify(url) : null;
            if (!url) errors[key] = 'Paste the published link.';
            else if (!t || t.platform !== family) errors[key] = `This is not a ${family[0].toUpperCase()}${family.slice(1)} link.`;
            else if (['youtube', 'instagram'].includes(t.platform) && !t.id) errors[key] = 'This link points to a channel, not a post. Paste the post’s own link.';
            else videos.push({ key, url, platform: t.platform, submittedAt: new Date() });
        }
        if (Object.keys(errors).length) return res.status(400).json({ errors, message: 'Check the video links.' });
        // One post, one payment (2026-11-27): a post already sent for another quote (anyone's) is refused.
        for (const v of videos) { const t = identify(v.url); v.vid = t?.id ? `${t.platform}:${t.id}` : v.url.toLowerCase().replace(/[?#].*$/, '').replace(/\/$/, ''); }
        const vids = videos.map((v) => v.vid);
        const urls = videos.map((v) => v.url);
        if (new Set(vids).size !== vids.length) return res.status(400).json({ message: 'Each platform needs its own post. The same link is used twice.' });
        const clash = await InfluencerQuote.findOne({ _id: { $ne: q._id }, $or: [{ 'videos.vid': { $in: vids } }, { 'videos.url': { $in: urls } }, { 'video.url': { $in: urls } }] }).select('number').lean();
        if (clash) return res.status(409).json({ code: 'VIDEO_USED', message: 'This post is already used for another quote. Send the post you made for this one.' });
        q.videos = videos;
        q.video = { url: videos[0].url, platform: videos[0].platform, caption: str(req.body?.caption, 2000), submittedAt: new Date() };
        q.videoData = null;
        q.videosData = null;
        q.stage = 'video_review';
        q.timeline.push({ who: req.influencer.name, text: 'Published video sent for verification' });
        await q.save();
        res.json(view(q));
    } catch (err) { next(err); }
});

module.exports = router;
