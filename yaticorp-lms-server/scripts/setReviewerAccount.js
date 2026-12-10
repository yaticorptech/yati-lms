/**
 * The sign-in Google Play's (and Apple's) app reviewers use (2026-12-10).
 *
 * Gives a built-in demo card (services/fullAccess.js) a known password, so a reviewer can sign in
 * with card number + password. A demo card is the right kind of account for this: it has no
 * device limit (reviewers sign in from many devices — services/deviceGuard.js), and every section
 * is open to it. The card's account is created when it has none (services/demoCards.js).
 *
 *   node scripts/setReviewerAccount.js                       Demo10, a new strong password
 *   node scripts/setReviewerAccount.js <card> [password]     that demo card, that password
 *
 * Uses the database in MONGO_URI — run it against the LIVE database, the one the app talks to.
 * Prints the card number and password to paste into Play Console → App content → App access.
 * Running it again sets a new password (the old one stops working).
 */
require('dotenv').config({ quiet: true });
const crypto = require('crypto');
const mongoose = require('mongoose');
const { connectDB } = require('../src/config/db');
const Card = require('../src/models/Card');
const { DEMO_CARDS } = require('../src/services/fullAccess');
const { ensureAccount } = require('../src/services/demoCards');
const { normaliseCardNumber } = require('../src/utils/cardNumber');
const { validatePasswordStrength } = require('../src/middleware/validatePassword');

const DEFAULT_CARD = '240100024637'; // Demo10

const newPassword = () => `Review@${crypto.randomInt(1000, 9999)}${crypto.randomBytes(3).toString('hex').toUpperCase()}x`;

(async () => {
    const cardNumber = normaliseCardNumber(process.argv[2] || DEFAULT_CARD);
    const password = process.argv[3] || newPassword();
    if (!DEMO_CARDS.has(cardNumber)) throw new Error(`${cardNumber} is not a built-in demo card (services/fullAccess.js).`);
    const weak = validatePasswordStrength(password);
    if (weak) throw new Error(weak);

    await connectDB();
    console.log(`Database: ${mongoose.connection.name}`);

    const card = await Card.findOne({ CardNumber: { $in: [cardNumber, Number(cardNumber)] } });
    if (!card) throw new Error(`Card ${cardNumber} is not in this database.`);

    const user = await ensureAccount(card);
    user.name = 'App Reviewer';
    user.status = 'active';
    user.password = password;
    await user.save();

    console.log('\nReviewer sign-in ready:');
    console.log(`  Card number: ${cardNumber}`);
    console.log(`  Password:    ${password}`);
    console.log(`  Account:     ${user.name} (${user._id})\n`);
})()
    .catch((e) => { console.error('Failed:', e.message); process.exitCode = 1; })
    .finally(() => mongoose.disconnect());
