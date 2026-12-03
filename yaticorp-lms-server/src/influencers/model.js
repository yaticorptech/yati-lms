/**
 * Influencer accounts (2026-11-24). An influencer signs up with Google only, sets a name, mobile number and
 * password, then fills in their creator profile (channel logo, social links, personal details) and sends it
 * to the admin panel (Admin → Influencers → Applications). The dashboard opens once an admin approves.
 *
 * status: 'incomplete' (registered, profile not sent) → 'pending' (waiting for an admin)
 *         → 'approved' | 'rejected' (a rejected one can edit and send again).
 */
const mongoose = require('mongoose');

const SOCIALS = ['instagram', 'youtube', 'linkedin', 'facebook'];

const influencerSchema = new mongoose.Schema({
    googleId: { type: String, required: true, unique: true },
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

module.exports = mongoose.model('Influencer', influencerSchema);
