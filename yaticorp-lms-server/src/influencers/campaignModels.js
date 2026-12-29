/**
 * Influencer campaigns (2026-11-25). After approval an influencer picks one of our products (Admin → Influencers →
 * Products, with the resources the admins upload), sends a signed quote, then a script, then the published video
 * link. Each step waits for an admin:
 *
 *   quote_review → (quote_changes ↺) → scripting → script_review → (script_changes ↺) → recording
 *   → video_review → (video_changes ↺) → payment_pending → paid (the payment step comes later)
 *   quote_review can also end in 'declined'.
 */
const mongoose = require('mongoose');

const { Schema } = mongoose;

const resourceSchema = new Schema({
    kind: { type: String, enum: ['image', 'video', 'document', 'link', 'file'], default: 'file' },
    title: { type: String, required: true, trim: true },
    url: { type: String, required: true },
    note: { type: String, default: '' },
    size: { type: Number, default: 0 },
    mime: { type: String, default: '' },
    addedAt: { type: Date, default: Date.now }
});

const productSchema = new Schema({
    name: { type: String, required: true, trim: true },
    tagline: { type: String, default: '' },
    description: { type: String, default: '' },
    category: { type: String, default: '' },
    website: { type: String, default: '' },
    cover: { type: String, default: '' },
    keyPoints: { type: [String], default: [] },   // what every video must mention
    hashtags: { type: String, default: '' },
    active: { type: Boolean, default: true, index: true },
    resources: { type: [resourceSchema], default: [] },
    createdBy: { type: Schema.Types.ObjectId, ref: 'Admin', default: null }
}, { timestamps: true });

const STAGES = ['quote_review', 'quote_changes', 'declined', 'scripting', 'script_review', 'script_changes', 'recording', 'video_review', 'video_changes', 'payment_pending', 'paid'];
const PRICING = ['fixed', 'base_plus_views', 'per_views'];
// Price limits (2026-11-27): a quote above these can't be sent, and a payout above MAX_PAYOUT needs a super admin's confirmation.
const LIMITS = { maxBase: 1000000, maxRatePer1000: 5000, perOptions: [100, 1000, 10000, 100000], maxPayout: 1000000 };
const PLATFORMS = ['instagram_reel', 'youtube_short', 'youtube_video', 'instagram_post', 'facebook', 'linkedin'];

const decisionSchema = new Schema({
    action: String,            // approved | changes | declined | verified
    note: { type: String, default: '' },
    by: { type: Schema.Types.ObjectId, ref: 'Admin' },
    byName: String,
    at: { type: Date, default: Date.now }
}, { _id: false });

const scriptSchema = new Schema({
    title: { type: String, default: '' },
    hook: { type: String, default: '' },
    body: { type: String, default: '' },
    cta: { type: String, default: '' },
    notes: { type: String, default: '' },
    durationSec: { type: Number, default: 0 },
    editedBy: { type: String, default: '' }, // set when an admin edited it before approving
    submittedAt: { type: Date, default: Date.now }
}, { _id: false });

const quoteSchema = new Schema({
    number: { type: String, unique: true },
    influencer: { type: Schema.Types.ObjectId, ref: 'Influencer', required: true, index: true },
    product: { type: Schema.Types.ObjectId, ref: 'InfluencerProduct', required: true },
    // The quote as sent: the letterhead keeps the influencer's details of that day.
    from: { name: String, channelName: String, logo: String, email: String, phone: String, city: String, state: String, country: String },
    productName: String,

    platform: { type: String, enum: PLATFORMS, required: true },   // the first of `platforms`, kept for older readers
    platforms: { type: [{ type: String, enum: PLATFORMS }], default: undefined }, // every platform the quote covers (2026-11-25)
    deliverables: { type: String, default: '' },
    timelineDays: { type: Number, default: 7 },
    pricing: {
        model: { type: String, enum: PRICING, required: true },
        baseAmount: { type: Number, default: 0 },
        rate: { type: Number, default: 0 },          // ₹ per `per` views
        per: { type: Number, default: 1000 },
        viewCap: { type: Number, default: 0 },       // 0 = no cap
        estimatedViews: { type: Number, default: 0 },
        countAfterDays: { type: Number, default: 7 },  // views are counted this many days after the links are sent (2026-11-26)
        currency: { type: String, default: 'INR' }
    },
    notes: { type: String, default: '' },
    signature: { image: String, name: String, signedAt: Date, ip: String },
    revision: { type: Number, default: 1 },

    stage: { type: String, enum: STAGES, default: 'quote_review', index: true },
    // "influencer:product" while the quote is open; a unique index makes a second open quote impossible (2026-11-27).
    openKey: { type: String, default: undefined },
    deliverBy: { type: Date, default: null },   // the date the influencer picked
    quoteDecision: { type: decisionSchema, default: null },

    script: { type: scriptSchema, default: null },
    scriptHistory: { type: [scriptSchema], default: [] },
    scriptDecision: { type: decisionSchema, default: null },

    video: { url: String, platform: String, caption: String, submittedAt: Date },   // the first link, kept for older readers
    // One published link per platform the quote covers (2026-11-25): key is the quote platform (instagram_reel…).
    videos: { type: [{ _id: false, key: String, url: String, platform: String, vid: { type: String, index: true }, submittedAt: Date }], default: undefined },  // vid = platform:postId, one paid use per post
    videoData: { type: Schema.Types.Mixed, default: null },   // what "Retrieve details" found (first link)
    videosData: { type: Schema.Types.Mixed, default: null },  // the same, one per entry in `videos`
    videoDecision: { type: decisionSchema, default: null },
    rating: { stars: Number, note: String, by: { type: Schema.Types.ObjectId, ref: 'Admin' }, byName: String, at: Date },
    verifiedViews: { type: Number, default: null },
    viewsCountedAt: { type: Date, default: null },
    // Payout (2026-11-27): `at` is when it became payable (verified); the transfer reaches the influencer
    // 15–30 days after that. An admin marks it paid with the bank reference.
    payout: {
        amount: { type: Number, default: null }, status: { type: String, default: '' }, at: Date,
        paidAt: Date, reference: String, note: String, byName: String,
        // Only when the creator deleted their account while this was still owed (deletion.js): where to pay,
        // copied from the account that is gone. Super admins see it in full, as they do an account's.
        to: { type: { _id: false, method: String, upi: String, accountName: String, accountNumber: String, ifsc: String }, default: undefined }
    },

    timeline: [{ _id: false, at: { type: Date, default: Date.now }, who: String, text: String }]
}, { timestamps: true });

/** What the quote pays for a view count. */
quoteSchema.statics.amountFor = (pricing = {}, views = 0) => {
    const v = Math.max(0, Number(views) || 0);
    const counted = pricing.viewCap > 0 ? Math.min(v, pricing.viewCap) : v;
    const byViews = pricing.per > 0 ? Math.floor(counted / pricing.per) * (pricing.rate || 0) : 0;
    if (pricing.model === 'fixed') return Math.round(pricing.baseAmount || 0);
    if (pricing.model === 'per_views') return Math.round(byViews);
    return Math.round((pricing.baseAmount || 0) + byViews);
};

/**
 * QT-<year>-<n> from an atomic counter (2026-11-26): counting the quotes gave two quotes sent at the same moment
 * the same number, and the second one failed on the unique index. The first use each year starts the counter
 * after the quotes already numbered that year.
 */
const counterSchema = new Schema({ _id: String, seq: { type: Number, default: 0 } }, { versionKey: false });
const Counter = mongoose.models.InfluencerCounter || mongoose.model('InfluencerCounter', counterSchema);

quoteSchema.index({ openKey: 1 }, { unique: true, sparse: true });
const OPEN_STAGES = ['quote_review', 'quote_changes', 'scripting', 'script_review', 'script_changes', 'recording', 'video_review', 'video_changes'];
quoteSchema.pre('save', function open() {
    this.openKey = OPEN_STAGES.includes(this.stage) ? `${this.influencer}:${this.product}` : undefined;
});

quoteSchema.pre('save', async function number() {
    if (this.number) return;
    const year = new Date().getFullYear();
    const id = `quote-${year}`;
    if (!(await Counter.exists({ _id: id }))) {
        const last = await this.constructor.findOne({ number: new RegExp(`^QT-${year}-`) }).sort({ number: -1 }).select('number').lean();
        const start = last ? Number(last.number.split('-').pop()) || 0 : 0;
        await Counter.updateOne({ _id: id }, { $setOnInsert: { seq: start } }, { upsert: true }).catch((e) => { if (e.code !== 11000) throw e; });
    }
    const c = await Counter.findOneAndUpdate({ _id: id }, { $inc: { seq: 1 } }, { new: true });
    this.number = `QT-${year}-${String(c.seq).padStart(4, '0')}`;
});

const InfluencerProduct = mongoose.models.InfluencerProduct || mongoose.model('InfluencerProduct', productSchema);
const InfluencerQuote = mongoose.models.InfluencerQuote || mongoose.model('InfluencerQuote', quoteSchema);

/** When a quote's views may be counted: the day its last link was sent plus countAfterDays. */
const countFromOf = (q) => {
    const sent = (q.videos?.length ? q.videos.map((v) => v.submittedAt) : [q.video?.submittedAt]).filter(Boolean).map((d) => new Date(d).getTime());
    if (!sent.length) return null;
    return new Date(Math.max(...sent) + (q.pricing?.countAfterDays ?? 7) * 864e5);
};

module.exports = { InfluencerProduct, InfluencerQuote, STAGES, PRICING, PLATFORMS, LIMITS, countFromOf };
