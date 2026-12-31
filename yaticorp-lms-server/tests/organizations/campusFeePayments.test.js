/**
 * A student pays an institution's fee online (2026-12-31, src/campus/feePayments.js): the Pay button on the
 * Institution's Fees tab. The order is for the balance the server works out; only a payment Razorpay signed is
 * recorded, once, with a receipt from the institution's series; without Razorpay's keys there is no online payment.
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const mongoose = require('mongoose');
const { connect, makeUser, startApp, cleanup } = require('../helpers');

const STAMP = `${Date.now()}${Math.floor(Math.random() * 1e4)}`;
const Organization = require('../../src/organizations/models/Organization');
const User = require('../../src/models/User');
const rzp = require('../../src/competitions/services/entryFee');
const { CampusFeePayment } = require('../../src/campus/feePayments');

const oid = () => new mongoose.Types.ObjectId();
const keep = { id: process.env.RAZORPAY_KEY_ID, secret: process.env.RAZORPAY_KEY_SECRET };
const sign = (orderId, paymentId) => crypto.createHmac('sha256', 'test_secret').update(`${orderId}|${paymentId}`).digest('hex');
let app, org, student, other, call, callOther, paidOrders, made;
const dept = oid(); const tuition = oid(); const exam = oid();

before(async () => {
    await connect();
    app = startApp({ mount: '/api/organizations', router: require('../../src/organizations') });
    org = await Organization.create({
        orgCode: `fee_${STAMP}`, name: `Fee College ${STAMP}`, organizationType: 'college', email: `fee-${STAMP}@example.com`, status: 'active', approvedAt: new Date(), campusAllowed: true,
        campus: {
            departments: [{ _id: dept, name: 'Commerce', code: 'BCOM', semesters: 6, sections: ['A'] }],
            fees: [{ _id: tuition, departmentId: dept, semester: 1, kind: 'tuition', title: 'Tuition fee', amount: 1250, dueDate: '2027-01-09' }],
            exams: [{ _id: exam, departmentId: dept, semester: 1, name: 'Semester 1 Examination', kind: 'semester', maxMarks: 100, passMarks: 35, fee: 400, applicationsOpen: true }]
        }
    });
    const admit = async (label) => {
        const m = await makeUser(label);
        await User.updateOne({ _id: m.user._id }, { $set: { organizationId: org._id, campus: { departmentId: dept, status: 'studying', semester: 1, section: 'A', payments: [], applications: [] } } });
        return m;
    };
    student = await admit('Fee Payer'); other = await admit('Fee Other');
    call = app.call(student.token); callOther = app.call(other.token);

    process.env.RAZORPAY_KEY_ID = 'rzp_test_key'; process.env.RAZORPAY_KEY_SECRET = 'test_secret';
    paidOrders = new Set(); made = [];
    let n = 0;
    // A stand-in Razorpay: makes orders (remembering what was asked for), and says which are paid.
    rzp.setFetch(async (url, opts = {}) => {
        const ok = (body) => ({ ok: true, json: async () => body });
        if (url.endsWith('/orders') && opts.method === 'POST') { made.push(JSON.parse(opts.body)); return ok({ id: `order_fee_${STAMP}_${n += 1}` }); }
        const m = url.match(/\/orders\/([^/]+)\/payments$/);
        if (m) return ok({ items: paidOrders.has(m[1]) ? [{ id: `pay_${m[1]}`, status: 'captured' }] : [] });
        return { ok: false, json: async () => ({ error: { description: 'unknown' } }) };
    });
});

after(async () => {
    rzp.setFetch(null);
    for (const [k, v] of [['RAZORPAY_KEY_ID', keep.id], ['RAZORPAY_KEY_SECRET', keep.secret]]) { if (v) process.env[k] = v; else delete process.env[k]; }
    await CampusFeePayment.deleteMany({ organizationId: org._id });
    await Organization.deleteOne({ _id: org._id });
    await cleanup([student.user, other.user], app.server);
});

const fees = async (c = call) => (await c('GET', '/student/campus/dashboard')).body.fees;
const pay = (body, c = call) => c('POST', '/student/campus/fees/pay', body);
const verify = (body, c = call) => c('POST', '/student/campus/fees/pay/verify', body);

test('the dashboard says a fee can be paid online', async () => {
    const f = await fees();
    assert.equal(f.online, true);
    assert.equal(f.balance, 1250);
    assert.equal(f.items[0].status, 'due');
});

test('the order is for the balance the server worked out; a forged signature records nothing', async () => {
    const r = await pay({ feeId: String(tuition), amount: 1 });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.paid, false);
    assert.equal(r.body.amount, 125000, 'the whole balance, in paise — not the ₹1 the browser sent');
    assert.equal(r.body.keyId, 'rzp_test_key');
    assert.equal(r.body.name, org.name);
    assert.equal(made.at(-1).amount, 125000);
    assert.ok(made.at(-1).receipt.length <= 40, 'Razorpay allows a receipt of 40 characters');

    // Pressing Pay again before paying: the same order, not a second one.
    assert.equal((await pay({ feeId: String(tuition) })).body.orderId, r.body.orderId);

    const forged = await verify({ razorpay_order_id: r.body.orderId, razorpay_payment_id: 'pay_x', razorpay_signature: 'forged' });
    assert.equal(forged.status, 400);
    assert.equal((await fees()).paid, 0, 'nothing recorded');
    // Another student cannot confirm this one's order.
    assert.equal((await verify({ razorpay_order_id: r.body.orderId, razorpay_payment_id: 'pay_1', razorpay_signature: sign(r.body.orderId, 'pay_1') }, callOther)).status, 404);
});

test('a signed payment is recorded once, as an online receipt from the institution’s series', async () => {
    const order = (await pay({ feeId: String(tuition) })).body;
    const body = { razorpay_order_id: order.orderId, razorpay_payment_id: 'pay_1', razorpay_signature: sign(order.orderId, 'pay_1') };
    const v = await verify(body);
    assert.equal(v.status, 200, JSON.stringify(v.body));
    assert.equal(v.body.paid, true);
    assert.match(v.body.message, /₹1,250 paid for Tuition fee\. Receipt FEE\d*-R00001\./);
    // Told twice (a retry, a double click): still one receipt.
    assert.equal((await verify(body)).status, 200);

    const f = await fees();
    assert.equal(f.paid, 1250); assert.equal(f.balance, 0);
    assert.equal(f.items[0].status, 'paid');
    assert.equal(f.payments.length, 1);
    const p = f.payments[0];
    assert.equal(p.mode, 'online'); assert.equal(p.ref, 'pay_1'); assert.equal(p.amount, 1250);
    assert.equal(p.by, 'Online (Razorpay)');
    assert.equal(String(p.fee), String(tuition));
    assert.match(p.receipt, /-R00001$/);
    assert.equal((await pay({ feeId: String(tuition) })).status, 409, 'already paid: no new order');
});

test('an exam’s fee is owed only once applied for; the window closing before the check is found on the next Pay', async () => {
    assert.equal((await pay({ examId: String(exam) })).status, 404, 'not applied: not among the student’s fees');
    assert.equal((await call('POST', `/student/campus/exams/${exam}/apply`)).status, 201);
    const order = (await pay({ examId: String(exam) })).body;
    assert.equal(order.amount, 40000);
    // Paid in Razorpay's window, which closed before the browser told us.
    paidOrders.add(order.orderId);
    const again = await pay({ examId: String(exam) });
    assert.equal(again.body.paid, true, JSON.stringify(again.body));
    assert.match(again.body.message, /Receipt .*-R00002\./);
    const f = await fees();
    assert.equal(f.balance, 0);
    const p = f.payments.find((x) => String(x.exam) === String(exam));
    assert.equal(p.amount, 400); assert.equal(p.ref, `pay_${order.orderId}`);
    assert.equal(f.payments.length, 2, 'not recorded twice');
});

test('part paid at the office: the order is for what is left; another student’s fee is their own', async () => {
    await User.updateOne({ _id: other.user._id }, { $push: { 'campus.payments': { _id: oid(), fee: tuition, title: 'Tuition fee', amount: 1000, mode: 'cash', receipt: 'X-1', at: new Date(), by: 'Office' } } });
    const r = await pay({ feeId: String(tuition) }, callOther);
    assert.equal(r.body.amount, 25000, '₹250 left');
    assert.equal((await pay({ feeId: String(oid()) }, callOther)).status, 404);
    assert.equal((await pay({}, callOther)).status, 404);
});

test('without Razorpay’s keys there is no online payment: nothing is marked paid without money', async () => {
    delete process.env.RAZORPAY_KEY_ID; delete process.env.RAZORPAY_KEY_SECRET;
    try {
        assert.equal((await fees(callOther)).online, false);
        const r = await pay({ feeId: String(tuition) }, callOther);
        assert.equal(r.status, 503);
        assert.match(r.body.message, /not set up/);
        assert.equal((await fees(callOther)).paid, 1000, 'only what the office received');
    } finally { process.env.RAZORPAY_KEY_ID = 'rzp_test_key'; process.env.RAZORPAY_KEY_SECRET = 'test_secret'; }
});
