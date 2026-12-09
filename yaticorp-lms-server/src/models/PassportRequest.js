/**
 * A student who has a card but no AI Passport book asks an admin for the
 * welcome bonus instead of scanning one. A super admin approves it (the
 * starting credit is paid once, under the same 'starting-credit' key as the
 * passport reward, so it can never be paid twice) or declines it.
 * Admin → AI Passports → Requests; student side in the claim popup.
 */
const mongoose = require('mongoose');

const passportRequestSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    cardNumber: { type: String, default: null },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
    note: { type: String, default: '' },
    amount: { type: Number, default: 0 },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null },
    decidedAt: { type: Date, default: null }
}, { timestamps: true });

// One open request per student at a time.
passportRequestSchema.index({ userId: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } });

module.exports = mongoose.model('PassportRequest', passportRequestSchema);
