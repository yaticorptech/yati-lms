/**
 * Admin → Influencers → Applications (2026-11-24), at /api/admin/influencers. Platform admins see every
 * influencer who signed up, read a sent application and approve it (the dashboard opens) or reject it with
 * a reason the influencer is shown (they can edit and send it again).
 */
const express = require('express');
const mongoose = require('mongoose');
const Influencer = require('./model');
const { protectAdmin, superAdminOnly } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(protectAdmin);
// Dashboard, Creators and Activity log (2026-12-16).
router.use(require('./insights'));

const STATUSES = ['incomplete', 'pending', 'approved', 'rejected'];
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const row = (i) => ({
    _id: i._id,
    name: i.name,
    email: i.email,
    phone: i.phone,
    googlePicture: i.googlePicture,
    status: i.status,
    profile: i.profile,
    submittedAt: i.submittedAt,
    decidedAt: i.decidedAt,
    decidedBy: i.decidedBy ? { _id: i.decidedBy._id, name: i.decidedBy.name } : null,
    rejectionReason: i.rejectionReason,
    verification: i.verification || null,
    active: i.active,
    changedAfterApproval: i.changedAfterApproval?.fields?.length ? i.changedAfterApproval : null,
    payoutAdded: !!i.payoutDetails?.method,
    lastLoginAt: i.lastLoginAt,
    createdAt: i.createdAt
});

/** GET / ?status=&q= → { influencers, counts }. */
router.get('/', async (req, res, next) => {
    try {
        const filter = {};
        const PAGE = 100;
        const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
        const skip = (page - 1) * PAGE;
        if (req.query.changed === '1') filter['changedAfterApproval.fields.0'] = { $exists: true };
        if (STATUSES.includes(req.query.status)) filter.status = req.query.status;
        const q = String(req.query.q || '').trim();
        if (q) {
            const rx = new RegExp(escapeRegExp(q), 'i');
            filter.$or = [{ name: rx }, { email: rx }, { phone: rx }, { 'profile.channelName': rx }];
        }
        const [list, grouped] = await Promise.all([
            Influencer.find(filter).select('-password -googleId -appleId -payoutDetails.accountNumber -payoutDetails.upi').populate('decidedBy', 'name').sort({ submittedAt: -1, createdAt: -1 }).skip(skip).limit(PAGE + 1).lean(),
            Influencer.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }])
        ]);
        const counts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
        for (const g of grouped) counts[g._id] = g.n;
        counts.all = STATUSES.reduce((n, s) => n + counts[s], 0);
        res.json({ influencers: list.slice(0, PAGE).map(row), counts, hasMore: list.length > PAGE, page });
    } catch (err) { next(err); }
});

const find = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) { res.status(404).json({ message: 'Influencer not found' }); return null; }
    const inf = await Influencer.findById(req.params.id);
    if (!inf) { res.status(404).json({ message: 'Influencer not found' }); return null; }
    return inf;
};

/** POST /:id/verify — checks the channels now (verify.js) and keeps the result. Super admins only. */
router.post('/:id/verify', superAdminOnly, async (req, res, next) => {
    try {
        const inf = await find(req, res);
        if (!inf) return;
        const v = await require('./verify').verifyInfluencer(inf);
        inf.verification = { ...v, checkedBy: { _id: req.admin._id, name: req.admin.name } };
        inf.markModified('verification');
        await inf.save();
        await inf.populate('decidedBy', 'name');
        res.json(row(inf));
    } catch (err) { next(err); }
});

// Deciding is a super admin's alone (2026-11-24); other admins can only look.
router.post('/:id/approve', superAdminOnly, async (req, res, next) => {
    try {
        const inf = await find(req, res);
        if (!inf) return;
        if (inf.status === 'incomplete') return res.status(409).json({ message: 'This influencer has not sent their application yet.' });
        inf.status = 'approved';
        inf.decidedAt = new Date();
        inf.decidedBy = req.admin._id;
        inf.rejectionReason = '';
        inf.changedAfterApproval = undefined;
        await inf.save();
        await inf.populate('decidedBy', 'name');
        res.json(row(inf));
    } catch (err) { next(err); }
});

router.post('/:id/reject', superAdminOnly, async (req, res, next) => {
    try {
        const reason = String(req.body?.reason || '').trim().slice(0, 500);
        if (reason.length < 5) return res.status(400).json({ field: 'reason', message: 'Tell the influencer why, in a few words.' });
        const inf = await find(req, res);
        if (!inf) return;
        if (inf.status === 'incomplete') return res.status(409).json({ message: 'This influencer has not sent their application yet.' });
        inf.status = 'rejected';
        inf.decidedAt = new Date();
        inf.decidedBy = req.admin._id;
        inf.rejectionReason = reason;
        await inf.save();
        await inf.populate('decidedBy', 'name');
        res.json(row(inf));
    } catch (err) { next(err); }
});

/** POST /:id/active { active } — suspend (can't sign in) or reactivate an account (2026-11-27). Super admins only. */
router.post('/:id/active', superAdminOnly, async (req, res, next) => {
    try {
        const inf = await find(req, res);
        if (!inf) return;
        inf.active = req.body?.active !== false;
        await inf.save();
        await inf.populate('decidedBy', 'name');
        res.json(row(inf));
    } catch (err) { next(err); }
});

module.exports = router;
