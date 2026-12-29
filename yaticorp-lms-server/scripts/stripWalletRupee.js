/**
 * Takes the ₹ off wallet amounts already saved (2026-12-23): the wallet is points, not money, and new wallet texts
 * are written without the sign (notify.formatMoney, walletRuleService). Old ones still read "₹500 added to your
 * wallet". Changes only:
 *   - notifications whose title or message mentions the wallet,
 *   - reward celebrations of the wallet kind,
 *   - wallet ledger descriptions.
 * Real money (competition entry fees, college fees) never mentions the wallet and is left alone.
 * Since 2026-12-29 it also renames the admin top-ups, now "Add points": ledger rows and notifications that still say
 * "Wallet recharge" / "Wallet credited" read "Points added", and "500 added to your wallet" reads "500 points added…".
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
    // "Wallet recharge" → "Points added" (2026-12-29), and the old top-up texts say points.
    const renames = [
        ['recharge ledger rows', WalletTransaction, { source: 'wallet_recharge', description: 'Wallet recharge' }, (d) => ({ description: 'Points added' })],
        ['recharge notifications', Notification, { title: 'Wallet credited' }, (d) => ({ title: 'Points added', message: String(d.message || '').replace(/^(\d[\d,.]*)\s—/, '$1 points —').replace(/Wallet recharge/g, 'Points added') })],
        ['recharge celebrations', RewardEvent, { kind: 'wallet', title: /^\d[\d,.]* added to your wallet$/ }, (d) => ({ title: String(d.title).replace(/ added to your wallet$/, ' points added to your wallet'), ...(d.message === 'Wallet recharge' ? { message: 'Points added' } : {}) })]
    ];
    for (const [label, Model, filter, change] of renames) {
        const docs = await Model.find(filter).select('title message description').lean();
        if (apply && docs.length) await Model.bulkWrite(docs.map((d) => ({ updateOne: { filter: { _id: d._id }, update: { $set: change(d) } } })));
        console.log(`${label}: ${docs.length} ${apply ? 'fixed' : 'would change'}`);
    }
    await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
