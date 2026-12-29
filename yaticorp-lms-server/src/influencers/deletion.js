/**
 * An influencer deleting their own account (2026-12-29). Apple guideline 5.1.1(v) and Google Play require it
 * of every kind of account that can be created in the app; students have theirs in services/accountDeletion.js.
 *
 *   GET    /api/influencer/me/deletion   what deleting would remove and keep, for the page that asks
 *   DELETE /api/influencer/me            { password } — or no password, straight after signing in
 *
 * Removed: the account (name, email, phone, password, Google and Apple logins, profile, payout details), the
 * channel logo, the activity log's rows about them, and every quote that never came to a payment: waiting
 * for our reply, sent back, declined, or in progress (script and video steps), with its script and signature.
 *
 * Kept: quotes that came to a payment — `paid`, and `payment_pending` (a verified video we still owe for).
 * They are the records of money paid or owed, which accounting and tax rules require, and they stay as signed:
 * the letterhead, the signature and the payment reference. A quote still owed also takes a copy of the payout
 * details (`payout.to`), because the account they lived on is gone and the payment could not be made without
 * them. Nothing else points at the person afterwards.
 *
 * An account that signed in with Apple has Apple's tokens revoked (apple.js), when that is set up.
 */
const mongoose = require('mongoose');
const Influencer = require('./model');
const Activity = require('./activity');
const apple = require('./apple');
const { InfluencerQuote } = require('./campaignModels');

const KEPT = ['payment_pending', 'paid'];
const IN_PROGRESS = ['scripting', 'script_review', 'script_changes', 'recording', 'video_review', 'video_changes'];
// A sign-in this recent confirms who is asking, as the password does. Influencers have no "forgot password":
// the sign-in page tells them to continue with Google or Apple, and this is the same answer here.
const RECENT_SIGN_IN = 10 * 60 * 1000;

const signedInRecently = (req) => !!req.signedInAt && Date.now() - req.signedInAt < RECENT_SIGN_IN;

/** What deleting this account removes and keeps. */
const summary = async (inf) => {
    const quotes = await InfluencerQuote.find({ influencer: inf._id }).select('stage payout.amount').lean();
    const owed = quotes.filter((q) => q.stage === 'payment_pending');
    return {
        quotes: {
            removed: quotes.filter((q) => !KEPT.includes(q.stage)).length,
            inProgress: quotes.filter((q) => IN_PROGRESS.includes(q.stage)).length,
            kept: quotes.filter((q) => KEPT.includes(q.stage)).length
        },
        owed: { count: owed.length, amount: owed.reduce((n, q) => n + (q.payout?.amount || 0), 0), payoutAdded: !!inf.payoutDetails?.method },
        apple: !!inf.appleId
    };
};

/** Deletes the account and what belongs to it. → { deleted, ...summary, appleRevoke } */
const deleteInfluencerAccount = async (influencerId) => {
    const inf = await Influencer.findById(influencerId).select('+appleGrant');
    if (!inf) return { deleted: false };
    const what = await summary(inf);
    const now = new Date();

    // The money records stay; the one still owed takes the payout details with it.
    const pd = inf.payoutDetails;
    if (pd?.method) {
        await InfluencerQuote.updateMany({ influencer: inf._id, stage: 'payment_pending' }, {
            $set: { 'payout.to': { method: pd.method, upi: pd.upi || '', accountName: pd.accountName || '', accountNumber: pd.accountNumber || '', ifsc: pd.ifsc || '' } }
        });
    }
    await InfluencerQuote.updateMany({ influencer: inf._id, stage: { $in: KEPT } }, {
        $push: { timeline: { at: now, who: inf.name, text: 'Deleted their creator account · this quote is kept as the payment record' } }
    });
    await InfluencerQuote.deleteMany({ influencer: inf._id, stage: { $nin: KEPT } });

    // Rows being written for the request before this one land first, then all of them go.
    await Activity.settle();
    await Activity.deleteMany({ scope: 'influencer', influencerId: inf._id });
    await mongoose.models.InfluencerSocialCheckHit?.deleteMany({ influencer: inf._id });
    await require('../models/AdminAccessCode').deleteMany({ kind: 'influencer', userId: inf._id });

    if (process.env.CLOUDINARY_CLOUD_NAME) {
        try { await require('../config/cloudinary').uploader.destroy(`influencers/logos/${inf._id}`); } catch (e) { console.warn('[influencer] logo not removed on deletion:', e.message); }
    }

    // Apple's tokens go before the account does: the token to revoke lives on it.
    const appleRevoke = inf.appleId ? await apple.revokeGrant(inf.appleGrant) : 'not_apple';

    await Influencer.deleteOne({ _id: inf._id });
    console.log(`[influencer] ${inf._id} deleted their account (quotes removed ${what.quotes.removed}, kept ${what.quotes.kept}; apple: ${appleRevoke})`);
    return { deleted: true, ...what, appleRevoke };
};

module.exports = { deleteInfluencerAccount, summary, signedInRecently, KEPT, RECENT_SIGN_IN };
