/**
 * Frees cards marked 'used' that no student, teacher or parent account holds
 * (2026-12-17), as when an account was deleted straight from the database.
 * Sign-up frees such a card by itself now; this clears the old ones at once.
 *
 *   node scripts/freeOrphanCards.js           list them only
 *   node scripts/freeOrphanCards.js --apply   free them
 */
const mongoose = require('mongoose');
require('dotenv').config({ quiet: true });
const Card = require('../src/models/Card');
const { hasHolder, freeOrphanCard } = require('../src/services/cardHolder');

const APPLY = process.argv.includes('--apply');

(async () => {
    await mongoose.connect(process.env.MONGO_URI || process.env.MONGODB_URI);
    console.log(`Database: ${mongoose.connection.name}${APPLY ? '' : ' (list only; add --apply to free them)'}`);
    let used = 0; let orphans = 0; let freed = 0;
    for await (const card of Card.find({ status: 'used' }).cursor()) {
        used += 1;
        if (await hasHolder(card)) continue;
        orphans += 1;
        console.log(`  ${card.CardNumber}  no account`);
        if (APPLY && await freeOrphanCard(card, { graceMs: 0 })) freed += 1;
    }
    console.log(`${used} used cards, ${orphans} with no account${APPLY ? `, ${freed} freed` : ''}.`);
    await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
