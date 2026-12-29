/**
 * Admin → Influencers → Dashboard, Creators and Activity log (src/influencers/insights.js), and the activity
 * rows the influencer's own requests leave behind (src/influencers/activity.js). A real database (the testing
 * one); everything made here is removed at the end.
 */
const test = require('node:test');
const assert = require('node:assert');
const { connect, makeAdmin, cleanup } = require('../helpers');
const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

let server, base, admin, boss, inf, other, product;
const made = { quotes: [] };
const call = (token) => (method, path, body) => fetch(`${base}${path}`, { method, headers: { 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined })
    .then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));

test.before(async () => {
    await connect();
    const Influencer = require('../../src/influencers/model');
    const { InfluencerProduct, InfluencerQuote } = require('../../src/influencers/campaignModels');
    const Admin = require('../../src/models/Admin');
    const stamp = `${Date.now()}${Math.floor(Math.random() * 1e4)}`;
    admin = await makeAdmin('Insights');
    const superAdmin = await Admin.create({ name: 'Insights Boss', email: `boss-test-${stamp}@example.com`, password: 'Passw0rd!x', role: 'superadmin' });
    boss = { admin: superAdmin, token: jwt.sign({ id: String(superAdmin._id) }, process.env.JWT_SECRET, { expiresIn: '10m' }) };
    const person = (n, extra = {}) => Influencer.create({
        googleId: `g-${stamp}-${n}`, email: `creator-${stamp}-${n}@example.com`, name: `Test Creator ${n}`, phone: '9876543210', password: 'x', status: 'approved',
        profile: { channelName: `Channel ${stamp} ${n}`, socials: { youtube: 'https://youtube.com/@test' }, city: 'Mysuru', state: 'Karnataka' }, ...extra
    });
    inf = await person(1, { payoutDetails: { method: 'upi', upi: 'test@okaxis' } });
    other = await person(2);
    product = await InfluencerProduct.create({ name: `Test product ${stamp}` });
    const quote = (who, stage, extra = {}) => InfluencerQuote.create({
        influencer: who._id, product: product._id, productName: product.name, from: { name: who.name, channelName: who.profile.channelName },
        platform: 'youtube_short', platforms: ['youtube_short'], deliverables: 'One short video', pricing: { model: 'fixed', baseAmount: 5000 }, stage,
        timeline: [{ who: who.name, text: 'Quote signed and sent' }], ...extra
    }).then((q) => { made.quotes.push(q._id); return q; });
    await quote(inf, 'video_review', { video: { url: 'https://youtu.be/x', submittedAt: new Date() } });
    // Verified 40 days ago and never paid: overdue.
    await quote(inf, 'payment_pending', { product: (await InfluencerProduct.create({ name: `Test product B ${stamp}` }))._id, payout: { amount: 5000, status: 'pending', at: new Date(Date.now() - 40 * 864e5) } });
    await quote(other, 'recording', { deliverBy: new Date(Date.now() - 3 * 864e5) });

    const app = express();
    app.set('trust proxy', 1);
    app.use(express.json());
    app.use('/api/admin/influencers', require('../../src/influencers/admin'));
    app.use('/api/influencer', require('../../src/influencers'));
    // eslint-disable-next-line no-unused-vars
    app.use((err, _req, res, _next) => res.status(err.status || 500).json({ message: err.message }));
    server = app.listen(0);
    base = `http://127.0.0.1:${server.address().port}/api`;
});

test.after(async () => {
    const Activity = require('../../src/influencers/activity');
    const { InfluencerProduct, InfluencerQuote } = require('../../src/influencers/campaignModels');
    await Activity.settle();
    await Activity.deleteMany({ scope: 'influencer', influencerId: { $in: [inf._id, other._id] } });
    await InfluencerQuote.deleteMany({ _id: { $in: made.quotes } });
    await InfluencerProduct.deleteMany({ name: /^Test product / });
    await require('../../src/influencers/model').deleteMany({ _id: { $in: [inf._id, other._id] } });
    await cleanup([], server, [admin.admin, boss.admin]);
});

test('what an influencer uses is recorded, and repeats fold into one row', async () => {
    const Activity = require('../../src/influencers/activity');
    const me = call(require('../../src/utils/generateToken')(inf._id, 'influencer'));
    assert.strictEqual((await me('GET', '/influencer/me')).status, 200);
    assert.strictEqual((await me('GET', '/influencer/me')).status, 200);
    assert.strictEqual((await me('GET', '/influencer/quotes')).status, 200);
    assert.strictEqual((await me('PUT', '/influencer/me/payout', { method: 'upi', upi: 'new@okaxis' })).status, 200);
    await Activity.settle();
    const rows = await Activity.find({ scope: 'influencer', influencerId: inf._id }).lean();
    const by = Object.fromEntries(rows.map((r) => [r.action, r]));
    assert.deepStrictEqual(Object.keys(by).sort(), ['payout_saved', 'studio', 'visit']);
    assert.strictEqual(by.visit.repeats, 1);
    assert.strictEqual(by.visit.device, 'Chrome · Windows');
    assert.deepStrictEqual(by.payout_saved.details, { method: 'UPI' });   // never the UPI ID itself
    assert.strictEqual(by.visit.role, 'influencer');
    assert.strictEqual(by.visit.adminId, undefined);
});

test('the dashboard counts creators, videos, money and what is waiting', async () => {
    const r = await call(admin.token)('GET', '/admin/influencers/dashboard?days=30&fresh=1');
    assert.strictEqual(r.status, 200);
    const d = r.body;
    assert.ok(d.creators.total >= 2 && d.creators.approved >= 2);
    assert.ok(d.creators.noPayout >= 1);
    assert.ok(d.videos.toReview >= 1 && d.videos.pending >= 1 && d.videos.completed >= 1);
    assert.ok(d.queues.videos.count >= 1 && d.queues.videos.items.length >= 1);
    assert.ok(d.money.unpaid.amount >= 5000 && d.money.overdue.amount >= 5000);
    assert.ok(d.unpaid.some((u) => u.overdue && u.amount === 5000));
    assert.ok(d.late.items.some((l) => l.stage === 'recording'));
    assert.strictEqual(d.daily.length, 30);
    assert.ok(d.daily[29].creators >= 2 && d.daily[29].quotes >= 3);
    assert.strictEqual(d.money.months.length, 6);
    assert.ok(d.creators.active7 >= 1 && d.recent.length >= 1);
    assert.strictEqual(d.recent[0].ip, undefined);

    // Today: from midnight, an hour at a time.
    const t = (await call(admin.token)('GET', '/admin/influencers/dashboard?days=1&fresh=1')).body;
    assert.strictEqual(t.unit, 'hour');
    assert.ok(t.daily.length >= 1 && t.daily.length <= 24);
    assert.match(t.daily[0].day, /^\d{4}-\d{2}-\d{2}T00$/);
    assert.ok(t.daily.reduce((n, x) => n + x.quotes, 0) >= 3 && t.creators.fresh >= 2);
});

test('the activity log filters by creator and kind; only a super admin sees the IP', async () => {
    const r = await call(admin.token)('GET', `/admin/influencers/activity?creator=${inf._id}&kind=profile`);
    assert.strictEqual(r.status, 200);
    // Live: the creator who just used the portal is in it now, with the last thing they did, whatever the filters.
    const now = r.body.live.creators.find((x) => String(x.creatorId) === String(inf._id));
    assert.ok(now && now.label && r.body.live.minutes === 5, 'the creator shows as in the portal now');

    assert.deepStrictEqual(r.body.rows.map((x) => x.action), ['payout_saved']);
    assert.strictEqual(r.body.rows[0].ip, undefined);
    assert.strictEqual(r.body.creator.email, inf.email);
    assert.ok(r.body.stats.activeToday >= 1);
    const s = await call(boss.token)('GET', `/admin/influencers/activity?creator=${inf._id}`);
    assert.strictEqual(typeof s.body.rows[0].ip, 'string');
    assert.strictEqual(s.body.rows.length, 3);
});

test('the creators list carries each creator’s work; one creator opens as their dashboard', async () => {
    const list = await call(admin.token)('GET', `/admin/influencers/creators?q=${encodeURIComponent(inf.email)}`);
    assert.strictEqual(list.status, 200);
    assert.strictEqual(list.body.creators.length, 1);
    const row = list.body.creators[0];
    assert.strictEqual(row.quotes, 2);
    assert.strictEqual(row.videos, 1);
    assert.strictEqual(row.unpaid, 5000);
    assert.ok(row.lastSeenAt);
    const noPayout = await call(admin.token)('GET', `/admin/influencers/creators?only=no-payout&q=${encodeURIComponent(other.email)}`);
    assert.strictEqual(noPayout.body.creators.length, 1);

    const one = await call(admin.token)('GET', `/admin/influencers/creators/${inf._id}`);
    assert.strictEqual(one.status, 200);
    assert.strictEqual(one.body.summary.earned, 5000);
    assert.strictEqual(one.body.summary.pending, 5000);
    assert.strictEqual(one.body.quotes.length, 2);
    assert.strictEqual(one.body.creator.password, undefined);
    assert.ok(!one.body.creator.payout.upi.includes('new@'), 'an ordinary admin sees the UPI ID masked');
    assert.strictEqual((await call(boss.token)('GET', `/admin/influencers/creators/${inf._id}`)).body.creator.payout.upi, 'new@okaxis');
});

test('open dashboard: a one-time code, a read-only session, and nothing added to the creator’s log', async () => {
    const Activity = require('../../src/influencers/activity');
    assert.strictEqual((await call(admin.token)('POST', `/admin/influencers/creators/${inf._id}/dashboard-access`)).status, 403);
    const grant = await call(boss.token)('POST', `/admin/influencers/creators/${inf._id}/dashboard-access`);
    assert.strictEqual(grant.status, 200);
    assert.ok(grant.body.code && !grant.body.token);
    const session = await call()('POST', '/influencer/auth/admin-access/exchange', { code: grant.body.code });
    assert.strictEqual(session.status, 200);
    assert.strictEqual(session.body.email, inf.email);
    assert.strictEqual(session.body.viewedBy, 'Insights Boss');
    assert.strictEqual((await call()('POST', '/influencer/auth/admin-access/exchange', { code: grant.body.code })).status, 410, 'a code works once');

    await Activity.settle();
    const before = await Activity.find({ scope: 'influencer', influencerId: inf._id }).lean();
    const view = call(session.body.token);
    assert.strictEqual((await view('GET', '/influencer/me')).status, 200);
    assert.strictEqual((await view('GET', '/influencer/quotes')).body.quotes.length, 2);
    const write = await view('PUT', '/influencer/me/payout', { method: 'upi', upi: 'admin@okaxis' });
    assert.strictEqual(write.status, 403);
    assert.strictEqual(write.body.code, 'ADMIN_VIEW');
    await Activity.settle();
    const after = await Activity.find({ scope: 'influencer', influencerId: inf._id }).lean();
    assert.deepStrictEqual(after.map((r) => [r.action, r.repeats]).sort(), before.map((r) => [r.action, r.repeats]).sort());
    assert.strictEqual((await require('../../src/influencers/model').findById(inf._id).lean()).payoutDetails.upi, 'new@okaxis');
    // The students' exchange never takes an influencer's code.
    const second = await call(boss.token)('POST', `/admin/influencers/creators/${inf._id}/dashboard-access`);
    const AdminAccessCode = require('../../src/models/AdminAccessCode');
    const { hashAccessCode } = require('../../src/controllers/adminUserController');
    assert.strictEqual((await AdminAccessCode.findOne({ codeHash: hashAccessCode(second.body.code) }).lean()).kind, 'influencer');
    await AdminAccessCode.deleteMany({ userId: inf._id });
});

test('editing is a super admin’s; what the form does not send is kept', async () => {
    const body = { name: 'Renamed Creator', phone: '9123456780', channelName: 'Renamed Channel', socials: { youtube: 'https://youtube.com/@test' }, city: 'Mysuru', state: 'Karnataka' };
    assert.strictEqual((await call(admin.token)('PUT', `/admin/influencers/creators/${inf._id}`, body)).status, 403);
    const bad = await call(boss.token)('PUT', `/admin/influencers/creators/${inf._id}`, { ...body, phone: '12', socials: { youtube: 'https://example.com/x' } });
    assert.strictEqual(bad.status, 400);
    assert.ok(bad.body.errors.phone && bad.body.errors['socials.youtube']);
    const ok = await call(boss.token)('PUT', `/admin/influencers/creators/${inf._id}`, body);
    assert.strictEqual(ok.status, 200);
    assert.strictEqual(ok.body.creator.name, 'Renamed Creator');
    assert.strictEqual(ok.body.creator.profile.channelName, 'Renamed Channel');
    const saved = await require('../../src/influencers/model').findById(inf._id).lean();
    assert.strictEqual(saved.payoutDetails.upi, 'new@okaxis');
    assert.strictEqual(saved.status, 'approved');
});

test('delete: refused while money is owed, asks before closing open quotes, then removes the account', async () => {
    const { InfluencerQuote } = require('../../src/influencers/campaignModels');
    const Influencer = require('../../src/influencers/model');
    assert.strictEqual((await call(admin.token)('DELETE', `/admin/influencers/creators/${other._id}`)).status, 403);
    const owed = await call(boss.token)('DELETE', `/admin/influencers/creators/${inf._id}?force=1`);
    assert.strictEqual(owed.status, 409);
    assert.strictEqual(owed.body.code, 'UNPAID');
    assert.ok(await Influencer.exists({ _id: inf._id }));

    const ask = await call(boss.token)('DELETE', `/admin/influencers/creators/${other._id}`);
    assert.strictEqual(ask.status, 409);
    assert.strictEqual(ask.body.code, 'OPEN_QUOTES');
    const gone = await call(boss.token)('DELETE', `/admin/influencers/creators/${other._id}?force=1`);
    assert.strictEqual(gone.status, 200);
    assert.strictEqual(gone.body.closedQuotes, 1);
    assert.strictEqual(await Influencer.exists({ _id: other._id }), null);
    const kept = await InfluencerQuote.findOne({ influencer: other._id }).lean();
    assert.strictEqual(kept.stage, 'declined');
    assert.strictEqual(kept.openKey, undefined);
    assert.strictEqual((await call(boss.token)('GET', `/admin/influencers/creators/${other._id}`)).status, 404);
    assert.ok(mongoose.connection.readyState === 1);
});
