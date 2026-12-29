/**
 * Influencer accounts (2026-11-24). An influencer signs up with Google (or with Apple, 2026-12-29), sets a name, mobile number and
 * password, then fills in their creator profile (channel logo, social links, personal details) and sends it
 * to the admin panel (Admin → Influencers → Applications). The dashboard opens once an admin approves.
 *
 * status: 'incomplete' (registered, profile not sent) → 'pending' (waiting for an admin)
 *         → 'approved' | 'rejected' (a rejected one can edit and send again).
 */
const mongoose = require('mongoose');

const SOCIALS = ['instagram', 'youtube', 'linkedin', 'facebook'];

const influencerSchema = new mongoose.Schema({
    // Signed up with Google, with Apple (2026-12-29), or both: one of the two is always there (checked below).
    googleId: { type: String },
    appleId: { type: String },
    // Apple's refresh token, sealed (apple.js `grantFor`), so deleting the account can revoke it. Never read out by default.
    appleGrant: { type: String, select: false },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    password: { type: String, required: true },
    googlePicture: { type: String, default: '' },

    status: { type: String, enum: ['incomplete', 'pending', 'approved', 'rejected'], default: 'incomplete', index: true },
    profile: {
        channelName: { type: String, default: '' },
        logo: { type: String, default: '' },
        category: { type: String, default: '' },
        bio: { type: String, default: '' },
        audienceSize: { type: String, default: '' },
        socials: {
            instagram: { type: String, default: '' },
            youtube: { type: String, default: '' },
            linkedin: { type: String, default: '' },
            facebook: { type: String, default: '' }
        },
        // Any other platform, by name and link (2026-11-27).
        otherLinks: { type: [{ _id: false, name: { type: String, trim: true }, url: { type: String, trim: true } }], default: [] },
        dob: { type: Date, default: null },
        gender: { type: String, default: '' },
        pincode: { type: String, default: '' },
        taluk: { type: String, default: '' },
        district: { type: String, default: '' },
        city: { type: String, default: '' },
        state: { type: String, default: '' },
        country: { type: String, default: 'India' },
        languages: { type: String, default: '' }
    },

    // Where we pay them (2026-11-27): UPI or a bank account. Set from the Profile page; only super admins see it in full.
    payoutDetails: {
        method: { type: String, enum: ['', 'upi', 'bank'], default: '' },
        upi: { type: String, default: '' },
        accountName: { type: String, default: '' },
        accountNumber: { type: String, default: '' },
        ifsc: { type: String, default: '' },
        updatedAt: { type: Date, default: null }
    },

    // Channels changed after approval (2026-11-27): shown to admins until a super admin marks them reviewed.
    changedAfterApproval: { fields: { type: [String], default: undefined }, at: Date },
    // Wrong-password lockout: 5 misses → 15 minutes.
    failedLogins: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },

    submittedAt: { type: Date, default: null },
    decidedAt: { type: Date, default: null },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null },
    rejectionReason: { type: String, default: '' },
    // The channels as last checked (verify.js): exists, followers, posts… per platform.
    verification: { type: mongoose.Schema.Types.Mixed, default: null },

    active: { type: Boolean, default: true },
    lastLoginAt: { type: Date, default: null },
    passwordChangedAt: { type: Date, default: null }
}, { timestamps: true });

influencerSchema.statics.SOCIALS = SOCIALS;

// One account per Google login and per Apple login, among the accounts that have one.
influencerSchema.index({ googleId: 1 }, { name: 'google_unique', unique: true, partialFilterExpression: { googleId: { $type: 'string' } } });
influencerSchema.index({ appleId: 1 }, { name: 'apple_unique', unique: true, partialFilterExpression: { appleId: { $type: 'string' } } });
influencerSchema.pre('validate', function needsALogin() {
    if (!this.googleId && !this.appleId) this.invalidate('googleId', 'An influencer account needs a Google or an Apple login.');
});

const Influencer = mongoose.model('Influencer', influencerSchema);
// googleId_1 was unique over every influencer, so only one could ever be without a Google login. Replaced by
// google_unique (unique where there is one). No account is touched; only the old index goes, then the new
// ones are built (as teacher/models.js does for cardNumber_1).
Influencer.init().catch(() => {})
    .then(() => Influencer.collection.dropIndex('googleId_1'))
    .then(() => Influencer.createIndexes())
    .catch(() => {});

module.exports = Influencer;
