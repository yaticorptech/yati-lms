/**
 * A student deleting their own account (Google Play and the App Store both
 * require it of any app that lets people sign up).
 *
 * Every collection whose documents belong to one student points at them
 * through a top-level ObjectId field that refs 'User' (userId, author,
 * soloUserId). Rather than keep a hand-written list of ~60 models that would
 * fall behind as features are added, the sweep reads the loaded models'
 * schemas and removes the student's documents from each. ObjectIds are unique
 * across collections, so a match is always this student's own record.
 *
 * Money records stay (accounting and tax rules require them); once the
 * account is gone they point at no one. The Privacy page says so.
 */
const mongoose = require('mongoose');
const User = require('../models/User');
const Card = require('../models/Card');

const OWNER_FIELDS = ['userId', 'author', 'soloUserId', 'user', 'studentId'];
const KEEP = new Set([
    'User', // removed last, below
    'RewardWallet',
    'RewardWalletTransaction',
    'RewardTransaction',
    'RewardWithdrawalRequest',
    'EntryPayment',
]);

const ownerPaths = (model) => OWNER_FIELDS.filter((f) => {
    const p = model.schema.path(f);
    return p && p.instance === 'ObjectId' && p.options && p.options.ref === 'User';
});

async function deleteStudentAccount(userId) {
    const user = await User.findById(userId);
    if (!user) return { deleted: false };

    const removed = {};
    for (const name of mongoose.modelNames()) {
        if (KEEP.has(name)) continue;
        const model = mongoose.model(name);
        const paths = ownerPaths(model);
        if (!paths.length) continue;
        const { deletedCount } = await model.deleteMany({ $or: paths.map((f) => ({ [f]: user._id })) });
        if (deletedCount) removed[name] = deletedCount;
    }

    // The activation card goes back to unused, as when an admin deletes a student.
    if (user.cardNumber) {
        await Card.updateOne({ CardNumber: user.cardNumber }, { $set: { status: 'unactivated' } });
    }

    await User.deleteOne({ _id: user._id });
    return { deleted: true, removed };
}

module.exports = { deleteStudentAccount, ownerPaths };
