/**
 * Fees paid online by the student (2026-12-31): the Pay button on the Institution's Fees tab (student.js
 * POST /fees/pay and /fees/pay/verify). The same Razorpay flow as a competition's entry fee
 * (competitions/services/entryFee.js), whose keys and Razorpay calls are used here:
 *
 *   1. the student presses Pay on a fee still owed: a Razorpay order is made for that fee's balance, as the
 *      server works it out (core.js feesOf) — never an amount the browser sent — and kept here ('created');
 *   2. Razorpay Checkout takes the payment in the student's browser;
 *   3. the browser sends back the order id, payment id and signature; the signature is checked with the secret
 *      key, and only then is the payment written to the student's record (User.campus.payments) with a receipt
 *      number from the institution's own series — mode 'online', the Razorpay payment id as its reference — so
 *      the office sees it among its receipts like any other.
 *
 * The window closed before step 3: pressing Pay again first asks Razorpay whether that order was paid, and
 * records it, so nobody pays twice.
 *
 * Without RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET there is no online payment at all: a fee is never marked paid
 * without money (unlike an entry fee's test mode). The one exception is the demo cards' institution
 * (services/demoInstitution.js), where it is always a pretend payment, keys or not: no money moves there.
 */
const crypto = require('crypto');
const mongoose = require('mongoose');
const User = require('../models/User');
const C = require('./core');
const rzp = require('../competitions/services/entryFee');
const { isDemoOrg } = require('../services/demoInstitution');

const { same, ObjectId } = C;

const CampusFeePayment = mongoose.models.CampusFeePayment || mongoose.model('CampusFeePayment', new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    organizationId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    // What it pays: one of the department's fees, or the fee of an exam applied to.
    fee: { type: mongoose.Schema.Types.ObjectId, default: null },
    exam: { type: mongoose.Schema.Types.ObjectId, default: null },
    title: { type: String, default: '' },
    amount: { type: Number, required: true },                 // ₹
    orderId: { type: String, required: true, unique: true },
    paymentId: { type: String, default: null },
    status: { type: String, enum: ['created', 'paid'], default: 'created', index: true },
    // 'demo': the demo institution's pretend payment (no money moves).
    mode: { type: String, enum: ['razorpay', 'demo'], default: 'razorpay' },
    paidAt: { type: Date, default: null },
    // The receipt written to the student's record: empty until that is done.
    receipt: { type: String, default: '' }
}, { timestamps: true }), 'campus_fee_payments');

const fail = (status, message) => Object.assign(new Error(message), { status });
const NOT_SET_UP = 'Online payment is not set up yet. Pay at your institution’s office.';

/** How this institution's students pay online: 'razorpay', 'demo' (the demo institution), or null (they cannot). */
const modeFor = (org) => {
    if (!org?._id) return null;
    if (isDemoOrg(org._id)) return 'demo';
    const k = rzp.keys();
    return k.id && k.secret ? 'razorpay' : null;
};

/** The fee asked for, among those this student owes (core.js feesOf): { feeId } or { examId }. */
const itemOf = (campus, user, body) => {
    const { items } = C.feesOf(campus, user);
    if (C.idOk(body?.feeId)) return items.find((i) => i._id && same(i._id, body.feeId)) || null;
    if (C.idOk(body?.examId)) return items.find((i) => i.examId && same(i.examId, body.examId)) || null;
    return null;
};

/**
 * Write a paid order to the student's record, once: the Razorpay payment id is the receipt's reference, and a
 * record that already has it is left alone.
 */
const settle = async (order, org) => {
    if (order.receipt) return order.receipt;
    const seq = await C.nextSeq(org._id, 'receiptSeq');
    let receipt = `${String(org.orgCode || 'RCPT').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)}-R${String(seq).padStart(5, '0')}`;
    const payment = {
        _id: new ObjectId(), fee: order.fee, exam: order.exam, title: order.title, amount: order.amount, mode: 'online',
        ref: order.paymentId, receipt, at: order.paidAt || new Date(), by: order.mode === 'demo' ? 'Online (demo payment)' : 'Online (Razorpay)'
    };
    const r = await User.updateOne({ _id: order.userId, 'campus.payments.ref': { $ne: order.paymentId } }, { $push: { 'campus.payments': payment } });
    if (!r.modifiedCount) {
        const u = await User.findById(order.userId, { 'campus.payments': 1 }).lean();
        receipt = (u?.campus?.payments || []).find((p) => p.ref === order.paymentId)?.receipt || '';
        // No such line and nothing written: the student has no campus record any more. Left unsettled.
        if (!receipt) throw fail(409, 'Your payment was received, but your fee record could not be found. Show the payment to your institution’s office.');
    }
    await CampusFeePayment.updateOne({ _id: order._id }, { $set: { receipt } });
    order.receipt = receipt;
    return receipt;
};

/** Mark an order paid — whoever gets there first — and write its receipt. */
const markPaid = async (order, paymentId, org) => {
    const mine = await CampusFeePayment.findOneAndUpdate({ _id: order._id, status: 'created' }, { $set: { status: 'paid', paymentId, paidAt: new Date() } }, { returnDocument: 'after' });
    if (mine) return settle(mine, org);
    // Marked by another request just now (or earlier, and its receipt never got written): finish that one.
    const done = await CampusFeePayment.findById(order._id);
    return done?.status === 'paid' ? settle(done, org) : '';
};

const paidMessage = (order, receipt) => `₹${order.amount.toLocaleString('en-IN')} paid for ${order.title}.${receipt ? ` Receipt ${receipt}.` : ''}`;

/**
 * Start paying a fee: what Razorpay Checkout needs for an order of its balance — or { paid: true } when an
 * earlier order for it turns out to be paid already (it is recorded now).
 */
const start = async ({ user, org, campus, body }) => {
    const mode = modeFor(org);
    if (!mode) throw fail(503, NOT_SET_UP);
    let item = itemOf(campus, user, body);
    if (!item) throw fail(404, 'That fee was not found among yours.');
    const what = item.examId ? { exam: item.examId } : { fee: item._id };
    const own = { userId: user._id, organizationId: org._id, ...what, status: 'created', mode };

    // Paid in Razorpay's window, which then closed before telling us: found here, and recorded.
    const open = mode === 'razorpay' ? await CampusFeePayment.find(own).sort({ createdAt: -1 }).limit(5) : [];
    for (const o of open) {
        const paymentId = await rzp.paidOnRazorpay(o.orderId);
        if (paymentId) return { paid: true, message: paidMessage(o, await markPaid(o, paymentId, org)) };
    }
    if (item.balance <= 0) throw fail(409, 'This fee is already paid.');
    // Razorpay takes ₹1 or more.
    if (item.balance < 1) throw fail(400, 'This balance is too small to pay online. Pay it at your institution’s office.');
    const amount = Math.round(item.balance * 100) / 100;
    const paise = Math.round(amount * 100);
    const description = String(item.title || 'Fee').slice(0, 250);

    if (mode === 'demo') {
        const order = await CampusFeePayment.create({ userId: user._id, organizationId: org._id, ...what, title: item.title, amount, mode, orderId: `demo_order_${crypto.randomBytes(8).toString('hex')}` });
        return { paid: false, test: true, orderId: order.orderId, amount: paise, currency: 'INR', description, note: 'This is the demo institution, so this is a pretend payment: no money is taken. It is recorded as paid, with a receipt, as a real payment would be.' };
    }
    // The same order again while the amount owed is the same; a new one once it has changed.
    const order = open.find((o) => o.amount === amount) || await CampusFeePayment.create({
        userId: user._id, organizationId: org._id, ...what, title: item.title, amount, mode,
        orderId: (await rzp.razorpay('/orders', {
            method: 'POST',
            body: {
                amount: paise, currency: 'INR', receipt: `fee-${String(item.examId || item._id).slice(-8)}-${String(user._id).slice(-8)}-${Date.now() % 1e8}`,
                notes: { kind: 'campus-fee', organizationId: String(org._id), userId: String(user._id), fee: String(item.examId || item._id), title: description.slice(0, 200) }
            }
        })).id
    });
    return {
        paid: false, keyId: rzp.keys().id, orderId: order.orderId, amount: paise, currency: 'INR',
        name: String(org.name || 'Fees').slice(0, 120), description,
        prefill: { name: user.name || '', email: user.email || '', contact: user.phone || '' }
    };
};

/** The browser's word that it paid: checked against Razorpay's signature before anything is recorded. */
const confirm = async ({ user, org, body }) => {
    const orderId = String(body?.razorpay_order_id || '');
    const paymentId = String(body?.razorpay_payment_id || '');
    const signature = String(body?.razorpay_signature || '');
    const order = orderId ? await CampusFeePayment.findOne({ orderId, userId: user._id, organizationId: org._id }) : null;
    if (!order) throw fail(404, 'That payment is not known here.');
    if (order.status === 'paid') return { paid: true, message: paidMessage(order, await settle(order, org)) };
    if (order.mode === 'demo') {
        // Only ever in the demo institution; its payment id is made here, not taken from the browser.
        if (!isDemoOrg(org._id)) throw fail(409, NOT_SET_UP);
        return { paid: true, test: true, message: paidMessage(order, await markPaid(order, `demo_pay_${crypto.randomBytes(8).toString('hex')}`, org)) };
    }
    const { secret } = rzp.keys();
    if (!secret) throw fail(503, NOT_SET_UP);
    const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
    const ok = signature.length === expected.length && crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
    if (!ok) throw fail(400, 'The payment could not be verified. If money was taken, press Pay again: it will be found and recorded.');
    return { paid: true, message: paidMessage(order, await markPaid(order, paymentId, org)) };
};

module.exports = { modeFor, start, confirm, CampusFeePayment };
