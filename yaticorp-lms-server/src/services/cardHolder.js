/**
 * A card marked 'used' whose account is gone (2026-12-17). The app's own
 * deletes put the card back, but an account removed straight from the
 * database left it 'used' with no one on it: sign-up said "already has an
 * account" while sign-in said "no account". Such a card is freed again.
 */
const Card = require('../models/Card');
const { findUserByCardNumber } = require('../utils/cardNumber');

// A card is claimed a moment before its account is made; never free one that young.
const GRACE_MS = 2 * 60 * 1000;

/** Whether a student, teacher or parent account sits on this card. */
async function hasHolder(card) {
    if (card.parent?.password) return true;
    if (await findUserByCardNumber(card.CardNumber)) return true;
    if (await require('../teacher/accounts').findTeacherByCard(card.CardNumber)) return true;
    return false;
}

/** Frees a 'used' card that has no account; true when it was freed. */
async function freeOrphanCard(card, { graceMs = GRACE_MS } = {}) {
    if (!card || card.status !== 'used') return false;
    if (card.updatedAt && Date.now() - new Date(card.updatedAt).getTime() < graceMs) return false;
    if (await hasHolder(card)) return false;
    const r = await Card.updateOne({ _id: card._id, status: 'used' }, { $set: { status: 'unactivated' } });
    if (!r.modifiedCount) return false;
    card.status = 'unactivated';
    return true;
}

module.exports = { hasHolder, freeOrphanCard };
