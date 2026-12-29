/**
 * The influencer API, at /api/influencer (2026-11-24). Sign-up is with Google or Apple (auth.js); after it the influencer
 * fills in their creator profile and sends it for approval. Admin → Influencers → Applications decides (admin.js).
 */
const express = require('express');
const auth = require('./auth');
const Influencer = require('./model');
const { authLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

router.get('/auth/config', auth.config);
router.post('/auth/google', authLimiter, auth.google);
// Sign in with Apple (apple.js): a nonce first (signed, nothing stored, so no limiter), then Apple's token.
router.post('/auth/apple/start', auth.appleStart);
router.post('/auth/apple', authLimiter, auth.appleSignIn);
router.post('/auth/register', authLimiter, auth.register);
router.post('/auth/login', authLimiter, auth.login);
// A super admin's "Open dashboard" (Admin → Influencers → Creators): their one-time code for a read-only session.
router.post('/auth/admin-access/exchange', authLimiter, auth.adminAccess);
// Google sign-in from the mobile app, finished in the phone's browser (handoff.js). The app's
// every-few-seconds check has no limiter: it reads memory only and needs the secret.
const handoff = require('./handoff');
router.post('/auth/handoff', authLimiter, handoff.start);
router.post('/auth/handoff/:id/complete', authLimiter, handoff.complete);
router.get('/auth/handoff/:id', handoff.poll);

router.use(auth.protectInfluencer);
// Each thing they use is kept for Admin → Influencers → Activity log (activity.js).
router.use(require('./activity').watch);

// ── The creator profile ─────────────────────────────────────────────────────
const CATEGORIES = ['Education', 'Technology', 'Career & jobs', 'Lifestyle', 'Entertainment', 'Finance', 'Health & fitness', 'Gaming', 'Travel', 'Food', 'Other'];
const AUDIENCE = ['Under 10K', '10K – 50K', '50K – 100K', '100K – 500K', '500K – 1M', '1M+'];
const GENDERS = ['Female', 'Male', 'Non-binary', 'Prefer not to say'];
const SOCIAL_HOSTS = {
    instagram: /(^|\.)instagram\.com$/i,
    youtube: /(^|\.)(youtube\.com|youtu\.be)$/i,
    linkedin: /(^|\.)linkedin\.com$/i,
    facebook: /(^|\.)(facebook\.com|fb\.com)$/i
};
const SOCIAL_LABEL = { instagram: 'Instagram', youtube: 'YouTube', linkedin: 'LinkedIn', facebook: 'Facebook' };
// Simple sign-up (2026-11-27, the user): creators pick the platforms they're on; at least one, any of them.
const REQUIRED_SOCIALS = [];

const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);

/** A link typed with or without https:// → the full URL, or '' when empty. */
const normaliseUrl = (raw) => {
    const s = str(raw, 300);
    if (!s) return '';
    return /^https?:\/\//i.test(s) ? s : `https://${s}`;
};
const socialProblem = (key, url) => {
    if (!url) return '';
    try {
        const host = new URL(url).hostname.replace(/^www\./i, '');
        return SOCIAL_HOSTS[key].test(host) ? '' : `This is not a valid ${SOCIAL_LABEL[key]} link.`;
    } catch { return 'Enter a valid link.'; }
};

/** Body → the profile fields we keep, cleaned. The logo is handled separately. */
const readProfile = (b = {}) => {
    const socials = {};
    for (const k of Influencer.SOCIALS) socials[k] = normaliseUrl(b.socials?.[k]);
    const dob = b.dob ? new Date(b.dob) : null;
    return {
        channelName: str(b.channelName, 80),
        category: CATEGORIES.includes(b.category) ? b.category : '',
        bio: str(b.bio, 600),
        audienceSize: AUDIENCE.includes(b.audienceSize) ? b.audienceSize : '',
        socials,
        otherLinks: (Array.isArray(b.otherLinks) ? b.otherLinks : []).slice(0, 8)
            .map((o) => ({ name: str(o?.name, 40), url: normaliseUrl(o?.url) }))
            .filter((o) => o.name || o.url),
        dob: dob && !Number.isNaN(dob.getTime()) ? dob : null,
        gender: GENDERS.includes(b.gender) ? b.gender : '',
        pincode: /^\d{6}$/.test(String(b.pincode ?? '').trim()) ? String(b.pincode).trim() : '',
        taluk: str(b.taluk, 80),
        district: str(b.district, 80),
        city: str(b.city, 80) || str(b.taluk, 80) || str(b.district, 80),
        state: str(b.state, 80),
        country: str(b.country, 80) || 'India',
        languages: str(b.languages, 120)
    };
};

/**
 * What must be filled before sending for approval: { field: message }. Kept to the minimum (2026-11-27, the user):
 * the YouTube channel (its name and logo come from YouTube) and the location from the pincode.
 */
const problems = (p) => {
    const e = {};
    for (const k of Influencer.SOCIALS) {
        const bad = socialProblem(k, p.socials[k]);
        if (bad) e[`socials.${k}`] = bad;
    }
    p.otherLinks.forEach((o, i) => {
        let host = '';
        try { host = new URL(o.url).hostname; } catch { /* bad link */ }
        if (!o.name) e[`otherLinks.${i}`] = 'Type the platform name for each other link.';
        else if (!/^https?:\/\//i.test(o.url) || !/\.[a-z]{2,}$/i.test(host)) e[`otherLinks.${i}`] = `Enter a valid link for ${o.name}.`;
    });
    if (!Influencer.SOCIALS.some((k) => p.socials[k]) && !p.otherLinks.length) e.socials = 'Add at least one social media account.';
    else { const first = Influencer.SOCIALS.find((k) => e[`socials.${k}`]); if (first) e.socials = e[`socials.${first}`]; }
    if (p.channelName.length < 2) e.channelName = 'Enter your channel or brand name.';
    if (p.pincode && !p.district) e.district = 'Enter your district.';
    if (!p.pincode && p.city.length < 2) e.pincode = 'Enter your 6-digit pincode.';
    if (p.state.length < 2) e.state = 'Enter your state.';
    if (p.dob) {
        const age = (Date.now() - p.dob.getTime()) / (365.25 * 24 * 3600 * 1000);
        if (age < 13 || age > 100) e.dob = 'Enter a valid date of birth.';
    }
    return e;
};

/** A logo sent as a data URL: uploaded to Cloudinary, or kept as it is when that is not available. */
const LOGO_PATTERN = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/;
const storeLogo = async (dataUrl, id) => {
    if (dataUrl.length > 1_500_000) { const e = new Error('The logo is too large. Use an image under 1 MB.'); e.status = 400; throw e; }
    try {
        const cloudinary = require('../config/cloudinary');
        if (!process.env.CLOUDINARY_CLOUD_NAME) return dataUrl;
        const up = await cloudinary.uploader.upload(dataUrl, { folder: 'influencers/logos', public_id: String(id), overwrite: true, transformation: [{ width: 400, height: 400, crop: 'fill' }] });
        return up.secure_url || dataUrl;
    } catch (err) {
        console.warn('[influencer] logo upload fell back to inline:', err.message);
        return dataUrl;
    }
};

/**
 * GET /me/pincode/:pin — an Indian pincode → { state, district, taluks } from India Post (2026-11-27).
 * Kept in memory for a day; pincodes don't move.
 */
const pinCache = new Map();
router.get('/me/pincode/:pin', async (req, res) => {
    const pin = String(req.params.pin || '');
    if (!/^[1-9]\d{5}$/.test(pin)) return res.status(400).json({ message: 'Enter a valid 6-digit pincode.' });
    const hit = pinCache.get(pin);
    if (hit && Date.now() - hit.at < 864e5) return res.json(hit.data);
    try {
        const r = await require('axios').get(`https://api.postalpincode.in/pincode/${pin}`, { timeout: 8000 });
        const offices = r.data?.[0]?.PostOffice || [];
        if (!offices.length) return res.status(404).json({ message: 'No place found for this pincode. Check it and try again.' });
        const clean = (v) => String(v || '').trim();
        const uniq = (a) => [...new Set(a.map(clean).filter((x) => x && x !== 'NA'))];
        const data = {
            pincode: pin,
            state: clean(offices[0].State),
            district: clean(offices[0].District),
            taluks: uniq(offices.map((o) => o.Block)),
            areas: uniq(offices.map((o) => o.Name)).slice(0, 30)
        };
        if (pinCache.size > 5000) pinCache.clear();
        pinCache.set(pin, { at: Date.now(), data });
        res.json(data);
    } catch {
        res.status(502).json({ message: 'Could not look up this pincode just now. Type your details instead.' });
    }
});

router.get('/me', (req, res) => res.json({ ...auth.view(req.influencer), options: { categories: CATEGORIES, audience: AUDIENCE, genders: GENDERS, requiredSocials: REQUIRED_SOCIALS } }));

/**
 * Delete my account (deletion.js; Apple guideline 5.1.1(v) and Google Play require it). GET says what would be
 * removed and kept; DELETE does it. The password confirms who is asking — or having signed in a moment ago,
 * since an influencer who forgot theirs can only continue with Google or Apple. A missing or wrong password
 * is a 400, not a 401, so the app shows the message instead of signing them out.
 */
router.get('/me/deletion', async (req, res, next) => {
    try {
        const deletion = require('./deletion');
        res.json({ ...(await deletion.summary(req.influencer)), needsPassword: !deletion.signedInRecently(req) });
    } catch (err) { next(err); }
});
router.delete('/me', authLimiter, async (req, res) => {
    try {
        const deletion = require('./deletion');
        if (!deletion.signedInRecently(req)) {
            const password = req.body?.password;
            if (typeof password !== 'string' || !password) return res.status(400).json({ code: 'PASSWORD_NEEDED', message: 'Enter your password to delete your account.' });
            if (!(await require('bcrypt').compare(password, req.influencer.password))) return res.status(400).json({ code: 'WRONG_PASSWORD', message: 'That password is not right.' });
        }
        const done = await deletion.deleteInfluencerAccount(req.influencer._id);
        res.json({ ...done, message: 'Your account and its data have been deleted.' });
    } catch (error) {
        console.error('[influencer] delete account failed:', error);
        res.status(500).json({ message: 'Could not delete your account. Try again, or write to support.' });
    }
});

/**
 * POST /me/socials/check { platform, url } — a channel's live followers while the creator types the link
 * (2026-11-26, the user: "show the followers live"). YouTube through its API, Instagram from the public profile;
 * LinkedIn and Facebook block automatic checks. Results are kept 10 minutes per link, and each creator gets
 * 30 checks a 10 minutes so the APIs aren't hammered.
 */
// Kept in Mongo (2026-11-26) so restarts and several servers share them; both expire on their own after 10 minutes.
const mongoose = require('mongoose');
const SocialCheck = mongoose.models.InfluencerSocialCheck || mongoose.model('InfluencerSocialCheck', new mongoose.Schema({
    _id: String, result: mongoose.Schema.Types.Mixed, at: { type: Date, default: Date.now, expires: 600 }
}, { versionKey: false }));
const SocialCheckHit = mongoose.models.InfluencerSocialCheckHit || mongoose.model('InfluencerSocialCheckHit', new mongoose.Schema({
    influencer: { type: mongoose.Schema.Types.ObjectId, index: true }, at: { type: Date, default: Date.now, expires: 600 }
}, { versionKey: false }));

router.post('/me/socials/check', async (req, res, next) => {
    try {
        const platform = String(req.body?.platform || '');
        const url = String(req.body?.url || '').trim().slice(0, 300);
        if (!SOCIAL_HOSTS[platform]) return res.status(400).json({ message: 'Unknown platform.' });
        let host = '';
        try { host = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./i, ''); } catch { /* bad link */ }
        if (!SOCIAL_HOSTS[platform].test(host)) return res.status(400).json({ message: `This is not a valid ${SOCIAL_LABEL[platform]} link.` });
        if (platform === 'linkedin' || platform === 'facebook') return res.json({ status: 'manual', message: `${SOCIAL_LABEL[platform]} doesn’t share follower counts. Our team checks it by hand.` });
        const key = `${platform}:${url.toLowerCase()}`;
        const hit = await SocialCheck.findById(key).lean();
        if (hit) return res.json(hit.result);
        if (await SocialCheckHit.countDocuments({ influencer: req.influencer._id }) >= 30) return res.status(429).json({ status: 'error', message: 'Too many checks. Try again in a few minutes.' });
        await SocialCheckHit.create({ influencer: req.influencer._id });
        const { checkInstagram, checkYouTube } = require('./verify');
        const result = platform === 'youtube' ? await checkYouTube(url) : await checkInstagram(url);
        if (['found', 'private', 'not_found'].includes(result.status)) {
            await SocialCheck.updateOne({ _id: key }, { $set: { result, at: new Date() } }, { upsert: true }).catch(() => { });
        }
        res.json(result);
    } catch (err) { next(err); }
});

/**
 * PUT /me/profile { ...profile, logo?, submit? } — saves the profile; with submit: true it is checked and sent
 * for approval. Locked while an admin is looking at it; once approved it saves straight to the live profile.
 */
router.put('/me/profile', async (req, res, next) => {
    try {
        const inf = req.influencer;
        if (inf.status === 'pending') return res.status(409).json({ code: 'UNDER_REVIEW', message: 'Your application is with our team. You can edit it after they reply.' });
        const p = readProfile(req.body);
        let logo = req.body?.logo;
        // "Use name & logo" from their YouTube channel (2026-11-26): only YouTube's image hosts, fetched here.
        if (typeof logo === 'string' && /^https:\/\/((yt3\.ggpht\.com|yt3\.googleusercontent\.com|i\.ytimg\.com)|([a-z0-9-]+\.)*(cdninstagram\.com|fbcdn\.net))\//i.test(logo)) {
            try {
                const r = await require('axios').get(logo, { responseType: 'arraybuffer', timeout: 10000, maxContentLength: 5 * 1024 * 1024, maxRedirects: 2 });
                const type = String(r.headers['content-type'] || '').split(';')[0];
                if (!/^image\/(png|jpe?g|webp)$/.test(type)) throw new Error('type');
                logo = `data:${type};base64,${Buffer.from(r.data).toString('base64')}`;
            } catch { return res.status(400).json({ field: 'logo', message: 'The channel logo could not be fetched. Upload an image instead.' }); }
        }
        if (typeof logo === 'string' && logo.startsWith('data:')) {
            if (!LOGO_PATTERN.test(logo)) return res.status(400).json({ field: 'logo', message: 'Upload a PNG, JPG or WebP image.' });
            p.logo = await storeLogo(logo, inf._id);
        } else {
            p.logo = inf.profile?.logo || '';
        }
        // Approved creators edit their live profile: every rule applies, and they stay approved.
        if (inf.status === 'approved') {
            const errors = problems(p);
            if (Object.keys(errors).length) return res.status(400).json({ code: 'INCOMPLETE', errors, message: 'Some details are missing. Check the highlighted fields.' });
            // Linked channels are locked once approved (2026-11-27, the user): a new platform can be added, but a
            // linked one can't be changed or removed — that would let a creator swap in someone else's channel.
            const before = inf.profile || {};
            const locked = Influencer.SOCIALS.filter((k) => before.socials?.[k] && before.socials[k] !== p.socials[k]);
            if (locked.length) return res.status(409).json({ code: 'CHANNEL_LOCKED', errors: Object.fromEntries(locked.map((k) => [`socials.${k}`, 'Linked channels can’t be changed. Contact support.'])), message: 'Linked channels can’t be changed after approval. Contact support if you need to.' });
            const changed = [...Influencer.SOCIALS.filter((k) => (before.socials?.[k] || '') !== (p.socials[k] || '')),
                ...(JSON.stringify((before.otherLinks || []).map((o) => o.url)) !== JSON.stringify(p.otherLinks.map((o) => o.url)) ? ['other links'] : [])];
            if (changed.length) {
                const prev = inf.changedAfterApproval?.fields || [];
                inf.changedAfterApproval = { fields: [...new Set([...prev, ...changed])], at: new Date() };
            }
            inf.profile = p;
            await inf.save();
            res.json(auth.view(inf));
            require('./verify').verifyInfluencer(inf)
                .then((v) => Influencer.updateOne({ _id: inf._id }, { $set: { verification: { ...v, checkedBy: null } } }))
                .catch((err) => console.warn('[influencer] re-verify failed:', err.message));
            return;
        }
        inf.profile = p;
        if (req.body?.submit) {
            const errors = problems(p);
            if (Object.keys(errors).length) {
                await inf.save();
                return res.status(400).json({ code: 'INCOMPLETE', errors, message: 'Some details are missing. Check the highlighted fields.' });
            }
            inf.status = 'pending';
            inf.submittedAt = new Date();
            inf.rejectionReason = '';
        }
        await inf.save();
        res.json(auth.view(inf));
        // Sent: its channels are checked straight away, so the admin sees the numbers when they open it.
        if (req.body?.submit) {
            require('./verify').verifyInfluencer(inf)
                .then((v) => Influencer.updateOne({ _id: inf._id }, { $set: { verification: { ...v, checkedBy: null } } }))
                .catch((err) => console.warn('[influencer] auto-verify failed:', err.message));
        }
    } catch (err) {
        if (err.status) return res.status(err.status).json({ field: 'logo', message: err.message });
        next(err);
    }
});

/**
 * PUT /me/payout { method: 'upi'|'bank', upi | accountName, accountNumber, ifsc } — where payments go (2026-11-27).
 * Kept apart from the profile so saving the profile never wipes it.
 */
router.put('/me/payout', async (req, res, next) => {
    try {
        const b = req.body || {};
        const method = ['upi', 'bank'].includes(b.method) ? b.method : '';
        const d = { method, upi: '', accountName: '', accountNumber: '', ifsc: '', updatedAt: new Date() };
        const e = {};
        if (!method) e.method = 'Choose UPI or bank account.';
        if (method === 'upi') {
            d.upi = str(b.upi, 80).toLowerCase();
            if (!/^[a-z0-9._-]{2,}@[a-z][a-z0-9.-]{1,}$/.test(d.upi)) e.upi = 'Enter a valid UPI ID, e.g. name@okaxis.';
        }
        if (method === 'bank') {
            d.accountName = str(b.accountName, 100);
            d.accountNumber = String(b.accountNumber ?? '').replace(/\s/g, '');
            d.ifsc = str(b.ifsc, 11).toUpperCase();
            if (d.accountName.length < 2) e.accountName = 'Enter the account holder’s name.';
            if (!/^\d{9,18}$/.test(d.accountNumber)) e.accountNumber = 'Enter a valid account number (9–18 digits).';
            if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(d.ifsc)) e.ifsc = 'Enter a valid IFSC, e.g. SBIN0001234.';
        }
        if (Object.keys(e).length) return res.status(400).json({ errors: e, message: 'Check your payout details.' });
        req.influencer.payoutDetails = d;
        await req.influencer.save();
        res.json(auth.view(req.influencer));
    } catch (err) { next(err); }
});

/** The dashboard's data: approved influencers only. The rest of the flow comes later. */
router.get('/dashboard', (req, res) => {
    if (req.influencer.status !== 'approved') return res.status(403).json({ code: 'NOT_APPROVED', message: 'Your dashboard opens once your application is approved.' });
    res.json({ influencer: auth.view(req.influencer) });
});

// Products, quotes, scripts and videos (campaigns.js): approved influencers only.
router.use(require('./campaigns'));

module.exports = router;
module.exports.problems = problems;
// Admin → Influencers → Creators edits the same fields with the same cleaning (insights.js).
module.exports.readProfile = readProfile;
module.exports.OPTIONS = { categories: CATEGORIES, audience: AUDIENCE, genders: GENDERS };
