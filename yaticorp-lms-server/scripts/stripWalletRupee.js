/**
 * Takes the ₹ off wallet amounts already saved (2026-12-23): the wallet is points, not money, and new wallet texts
 * are written without the sign (notify.formatMoney, walletRuleService). Old ones still read "₹500 added to your
 * wallet". Changes only:
 *   - notifications whose title or message mentions the wallet,
 *   - reward celebrations of the wallet kind,
 *   - wallet ledger descriptions.
 * Real money (competition entry fees, college fees) never mentions the wallet and is left alone.
 *
 *   node scripts/stripWalletRupee.js            # counts what would change, nothing written
 *   node scripts/stripWalletRupee.js --apply    # writes
 *
 * Uses MONGO_URI from .env (the test database); the production run is the user's. Safe to run again.
 */
require('dotenv').config();
const mongoose = require('mongoose');

const RUPEE = /(?:₹|\bINR)\s?(?=\d)/g;
const strip = (s) => (typeof s === 'string' ? s.replace(RUPEE, '') : s);

(async () => {
    const apply = process.argv.includes('--apply');
    await mongoose.connect(process.env.MONGO_URI || process.env.MONGODB_URI);
    const Notification = require('../src/career/models/Notification');
    const { RewardEvent } = require('../src/rewards/models');
    const WalletTransaction = require('../src/rewards/models/WalletTransaction');

    const has = { $regex: '(₹|INR)\\s?\\d' };
    const jobs = [
        ['notifications', Notification, { $and: [{ $or: [{ title: has }, { message: has }] }, { $or: [{ title: /wallet/i }, { message: /wallet/i }] }] }, ['title', 'message']],
        ['wallet celebrations', RewardEvent, { kind: 'wallet', $or: [{ title: has }, { message: has }] }, ['title', 'message']],
        ['wallet ledger rows', WalletTransaction, { description: has }, ['description']]
    ];

    for (const [label, Model, filter, fields] of jobs) {
        const docs = await Model.find(filter).select(fields.join(' ')).lean();
        if (apply && docs.length) {
            await Model.bulkWrite(docs.map((d) => ({
                updateOne: { filter: { _id: d._id }, update: { $set: Object.fromEntries(fields.map((f) => [f, strip(d[f])])) } }
            })));
        }
        console.log(`${label}: ${docs.length} ${apply ? 'fixed' : 'would change'}${docs[0] ? ` — e.g. "${strip(docs[0][fields[1] || fields[0]] || docs[0][fields[0]])}"` : ''}`);
    }
    await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
