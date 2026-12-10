/**
 * Gamification, rewards and wallet — mounted under /api/rewards.
 *
 * Every model registers as Reward* over a rewards_* collection, following the
 * Career* / career_* and JobBoard* / jobboard_* discipline, so generic names like
 * Badge and Wallet cannot collide with anything YATICORPX3 adds later.
 *
 * The admin half is mounted first, ahead of the feature gate, so an
 * administrator who locks the section can still see and pay out what is in
 * it. Everything after the gate requires a student token.
 */
const express = require('express');
const router = express.Router();
const { protectUser } = require('../middleware/authMiddleware');
const { requireRewardsEnabled } = require('./middleware/featureGate');

router.use('/admin', require('./routes/adminRoutes'));
// An admin path this server does not have ends here as 404, not in the students' sign-in (a 401 there signs the admin out).
router.use('/admin', (_req, res) => res.status(404).json({ message: 'Not found' }));

router.use(protectUser);
router.use(requireRewardsEnabled);
router.use('/', require('./routes/studentRoutes'));

router.use((req, res) => {
  res.status(404).json({ message: `No such endpoint: ${req.method} ${req.originalUrl}` });
});

// Fix the starting-credit cut-off as the server comes up, so a student who
// registers before anyone opens a wallet is still on the right side of it.
// Mongoose queues the query until the database is connected.
require('./services/walletService').startingCreditFrom().catch((e) => console.error('[rewards] starting-credit cut-off:', e.message));
require('./services/walletService').passportCreditFrom().catch((e) => console.error('[rewards] passport-credit cut-off:', e.message));

module.exports = router;
