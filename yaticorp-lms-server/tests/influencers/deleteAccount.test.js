/**
 * An influencer deleting their own account (DELETE /api/influencer/me, src/influencers/deletion.js): the
 * password — or a sign-in a moment ago — confirms it; the account, its activity and the quotes that never
 * came to a payment go; the quotes that did stay as payment records, the one still owed with a copy of the
 * payout details; another influencer's records are untouched; and Apple's tokens are revoked when the server
 * has Apple's key. A real database (the testing one); Apple is stubbed. Everything made here is removed.
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const axios = require('axios');
const { connect, startApp, cleanup } = require('../helpers');
// No file is in Cloudinary for these accounts, and tests call nobody.
delete process.env.CLOUDINARY_CLOUD_NAME;
for (const k of ['APPLE_TEAM_ID', 'APPLE_KEY_ID', 'APPLE_PRIVATE_KEY']) delete process.env[k];

const Influencer = require('../../src/influencers/model');
const Activity = require('../../src/influencers/activity');
const apple = require('../../src/influencers/apple');
const { InfluencerProduct, InfluencerQuote } = require('../../src/influencers/campaignModels');
const { seal } = require('../../src/jobboard/utils/secretBox');

const PASSWORD = 'Passw0rd!x';
const stamp = `${Date.now()}${Math.floor(Math.random() * 1e4)}`;
let app, me, other, fresh, viaApple, products;

// A session from an hour ago (the password is asked for) or from just now (it is not).
const session = (inf, { ago = 3600, extra = {} } = {}) => jwt.sign({ id: String(inf._id), role: 'influencer', iat: Math.floor(Date.now() / 1000) - ago, ...extra }, process.env.JWT_SECRET, { expiresIn: '2h' });
const person = (n, extra = {}) => Influencer.create({
    googleId: `g-del-${stamp}-${n}`, email: `creator-del-${stamp}-${n}@example.com`, name: `Delete Creator ${n}`, phone: '9876543210',
    password: bcrypt.hashSync(PASSWORD, 4), status: 'approved', profile: { channelName: `Delete channel ${stamp} ${n}`, city: 'Mysuru', state: 'Karnataka' }, ...extra
});
const quote = (who, product, stage, extra = {}) => InfluencerQuote.create({
    influencer: who._id, product: product._id, productName: product.name, from: { name: who.name, channelName: who.profile.channelName, email: who.email },
    platform: 'youtube_short', platforms: ['youtube_short'], deliverables: 'One short video', pricing: { model: 'fixed', baseAmount: 5000 }, stage,
    signature: { name: who.name, image: 'data:image/png;base64,AAAA', signedAt: new Date() }, timeline: [{ who: who.name, text: 'Quote signed and sent' }], ...extra
});
const activityFor = (who) => Activity.create({ influencerId: who._id, name: who.name, email: who.email, action: 'signin', kind: 'signin', label: 'Signed in', ip: '10.0.0.1' });

before(async () => {
    await connect();
    app = startApp({ mount: '/api/influencer', router: require('../../src/influencers') });
    me = await person(1, { payoutDetails: { method: 'bank', accountName: 'Delete Creator 1', accountNumber: '123456789012', ifsc: 'SBIN0001234' } });
    other = await person(2);
    fresh = await person(3);
    viaApple = await person(4, { googleId: undefined, appleId: `a-del-${stamp}`, appleGrant: seal(JSON.stringify({ t: 'refresh-token-1', c: 'com.yaticorp.x3' })) });
    products = await Promise.all(['A', 'B', 'C', 'D'].map((x) => InfluencerProduct.create({ name: `Delete test product ${stamp} ${x}` })));
    await quote(me, products[0], 'quote_review');
    await quote(me, products[1], 'recording', { script: { title: 'A script', body: 'Words' } });
    await quote(me, products[2], 'payment_pending', { payout: { amount: 5000, status: 'pending', at: new Date() } });
    await quote(me, products[3], 'paid', { payout: { amount: 3000, status: 'paid', at: new Date(), paidAt: new Date(), reference: 'UTR1' } });
    await quote(other, products[0], 'recording');
    await Promise.all([me, other, fresh, viaApple].map(activityFor));
});

after(async () => {
    const ids = [me, other, fresh, viaApple].map((x) => x._id);
    await Activity.settle();
    await Activity.deleteMany({ scope: 'influencer', influencerId: { $in: ids } });
    await InfluencerQuote.deleteMany({ influencer: { $in: ids } });
    await InfluencerProduct.deleteMany({ _id: { $in: products.map((p) => p._id) } });
    await Influencer.deleteMany({ _id: { $in: ids } });
    await cleanup([], app.server);
});

test('the page is told what deleting removes and keeps, and whether the password is needed', async () => {
    const r = await app.call(session(me))('GET', '/me/deletion');
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { quotes: { removed: 2, inProgress: 1, kept: 2 }, owed: { count: 1, amount: 5000, payoutAdded: true }, apple: false, needsPassword: true });
    const now = await app.call(session(fresh, { ago: 30 }))('GET', '/me/deletion');
    assert.equal(now.body.needsPassword, false);
    assert.deepEqual(now.body.quotes, { removed: 0, inProgress: 0, kept: 0 });
});

test('no password or a wrong one is refused in words, and nothing is deleted', async () => {
    const call = app.call(session(me));
    let r = await call('DELETE', '/me', {});
    assert.equal(r.status, 400);
    assert.equal(r.body.code, 'PASSWORD_NEEDED');
    r = await call('DELETE', '/me', { password: 'not-it' });
    assert.equal(r.status, 400);
    assert.equal(r.body.code, 'WRONG_PASSWORD');
    assert.ok(await Influencer.exists({ _id: me._id }));
    assert.equal(await InfluencerQuote.countDocuments({ influencer: me._id }), 4);
});

test('an administrator looking at the creator’s dashboard cannot delete it, even with a new session', async () => {
    const r = await app.call(session(me, { ago: 5, extra: { impersonatedBy: String(new (require('mongoose').Types.ObjectId)()) } }))('DELETE', '/me', { password: PASSWORD });
    assert.equal(r.status, 403);
    assert.equal(r.body.code, 'ADMIN_VIEW');
    assert.ok(await Influencer.exists({ _id: me._id }));
});

test('the right password deletes the account and its data; payment records stay; no one else is touched', async () => {
    const r = await app.call(session(me))('DELETE', '/me', { password: PASSWORD });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.deleted, true);
    assert.deepEqual(r.body.quotes, { removed: 2, inProgress: 1, kept: 2 });
    assert.equal(r.body.appleRevoke, 'not_apple');

    assert.equal(await Influencer.exists({ _id: me._id }), null);
    assert.equal(await Activity.countDocuments({ scope: 'influencer', influencerId: me._id }), 0);

    // Only the quotes that came to a payment are left, as signed.
    const left = await InfluencerQuote.find({ influencer: me._id }).sort({ stage: 1 }).lean();
    assert.deepEqual(left.map((q) => q.stage), ['paid', 'payment_pending']);
    const [paid, owed] = left;
    assert.equal(paid.payout.reference, 'UTR1');
    assert.equal(paid.payout.to, undefined);
    assert.equal(paid.from.name, me.name);
    assert.equal(paid.signature.name, me.name);
    // The one still owed carries where to pay, since the account that held it is gone.
    assert.deepEqual(owed.payout.to, { method: 'bank', upi: '', accountName: 'Delete Creator 1', accountNumber: '123456789012', ifsc: 'SBIN0001234' });
    assert.match(owed.timeline.at(-1).text, /Deleted their creator account/);

    assert.ok(await Influencer.exists({ _id: other._id }));
    assert.equal(await InfluencerQuote.countDocuments({ influencer: other._id }), 1);
    assert.equal(await Activity.countDocuments({ scope: 'influencer', influencerId: other._id }), 1);

    // The old sign-in no longer works.
    assert.equal((await app.call(session(me))('GET', '/me')).status, 401);
});

test('signed in a moment ago: no password is asked for (there is no "forgot password" for influencers)', async () => {
    const r = await app.call(session(fresh, { ago: 30 }))('DELETE', '/me', {});
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(await Influencer.exists({ _id: fresh._id }), null);
});

test('an account that signed in with Apple: its tokens are revoked once the server has Apple’s key', async () => {
    const real = axios.post;
    const calls = [];
    axios.post = async (url, body) => { calls.push({ url, fields: Object.fromEntries(new URLSearchParams(body)) }); return { data: { refresh_token: 'refresh-token-2' } }; };
    try {
        // Without the key: nothing is asked of Apple, at sign-in or at deletion.
        assert.equal(await apple.grantFor('c'.repeat(40), jwt.sign({ aud: 'com.yaticorp.x3' }, 'x')), '');
        assert.equal(await apple.revokeGrant(seal(JSON.stringify({ t: 'x', c: 'com.yaticorp.x3' }))), 'not_configured');
        assert.equal(calls.length, 0);

        const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
        process.env.APPLE_TEAM_ID = 'TEAM123456';
        process.env.APPLE_KEY_ID = 'KEY1234567';
        process.env.APPLE_PRIVATE_KEY = privateKey.export({ type: 'pkcs8', format: 'pem' }).replace(/\n/g, '\\n');
        const signedByUs = (secret, clientId) => jwt.verify(secret, publicKey, { algorithms: ['ES256'], issuer: 'TEAM123456', audience: 'https://appleid.apple.com', subject: clientId });

        // At sign-in: Apple's one-time code becomes a refresh token, kept sealed with its client id.
        const grant = await apple.grantFor('c'.repeat(40), jwt.sign({ aud: 'com.yaticorp.x3' }, 'x'));
        assert.ok(grant && !grant.includes('refresh-token-2'));
        assert.equal(calls[0].url, 'https://appleid.apple.com/auth/token');
        assert.equal(calls[0].fields.grant_type, 'authorization_code');
        assert.equal(signedByUs(calls[0].fields.client_secret, 'com.yaticorp.x3').sub, 'com.yaticorp.x3');
        // A token issued for some other app is not exchanged.
        assert.equal(await apple.grantFor('c'.repeat(40), jwt.sign({ aud: 'com.someone.else' }, 'x')), '');
        assert.equal(calls.length, 1);

        // At deletion: the token kept on the account is revoked, and the account goes.
        const r = await app.call(session(viaApple))('DELETE', '/me', { password: PASSWORD });
        assert.equal(r.status, 200, JSON.stringify(r.body));
        assert.equal(r.body.appleRevoke, 'revoked');
        assert.equal(r.body.apple, true);
        const revoke = calls.at(-1);
        assert.equal(revoke.url, 'https://appleid.apple.com/auth/revoke');
        assert.equal(revoke.fields.token, 'refresh-token-1');
        assert.equal(revoke.fields.token_type_hint, 'refresh_token');
        assert.equal(revoke.fields.client_id, 'com.yaticorp.x3');
        assert.ok(signedByUs(revoke.fields.client_secret, 'com.yaticorp.x3'));
        assert.equal(await Influencer.exists({ _id: viaApple._id }), null);
    } finally {
        axios.post = real;
        for (const k of ['APPLE_TEAM_ID', 'APPLE_KEY_ID', 'APPLE_PRIVATE_KEY']) delete process.env[k];
    }
});
