/**
 * The app's Google sign-in hand-off for influencers (src/influencers/handoff.js): the app starts one, the
 * website delivers Google's answer, the app reads it once with its secret. auth.google is stubbed, so no
 * Google or database is needed.
 */
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

const authPath = path.join(__dirname, '../../src/influencers/auth.js');
let googleAnswer = { status: 200, body: { token: 'T', name: 'Asha' } };
require.cache[authPath] = { id: authPath, filename: authPath, loaded: true, exports: {
    google: async (_req, res) => res.status(googleAnswer.status).json(googleAnswer.body)
} };
const handoff = require('../../src/influencers/handoff');

const call = async (fn, req = {}) => {
    const out = { status: 200, body: null };
    const res = { status(c) { out.status = c; return res; }, json(b) { out.body = b; return res; } };
    await fn({ params: {}, query: {}, body: {}, ...req }, res);
    return out;
};

test('start → pending → complete → result once', async () => {
    const s = await call(handoff.start);
    assert.strictEqual(s.status, 201);
    const { id, secret } = s.body;
    assert.ok(id && secret && id !== secret);

    assert.deepStrictEqual((await call(handoff.poll, { params: { id }, query: { secret } })).body, { pending: true });
    const c = await call(handoff.complete, { params: { id }, body: { accessToken: 'g' } });
    assert.deepStrictEqual(c.body, { ok: true, needsRegistration: false });

    const r = await call(handoff.poll, { params: { id }, query: { secret } });
    assert.deepStrictEqual(r.body, { result: { token: 'T', name: 'Asha' } });
    assert.strictEqual((await call(handoff.poll, { params: { id }, query: { secret } })).status, 410, 'read only once');
});

test('the wrong secret reads nothing', async () => {
    const { id } = (await call(handoff.start)).body;
    await call(handoff.complete, { params: { id }, body: { accessToken: 'g' } });
    assert.strictEqual((await call(handoff.poll, { params: { id }, query: { secret: 'nope' } })).status, 410);
    assert.strictEqual((await call(handoff.poll, { params: { id } })).status, 410);
});

test('an unknown hand-off is expired', async () => {
    assert.strictEqual((await call(handoff.complete, { params: { id: 'missing' } })).status, 410);
});

test('a Google failure is passed on and the hand-off stays open', async () => {
    const { id, secret } = (await call(handoff.start)).body;
    googleAnswer = { status: 400, body: { code: 'GOOGLE_FAILED', message: 'bad token' } };
    const c = await call(handoff.complete, { params: { id }, body: { accessToken: 'x' } });
    assert.strictEqual(c.status, 400);
    assert.deepStrictEqual((await call(handoff.poll, { params: { id }, query: { secret } })).body, { pending: true });
    googleAnswer = { status: 200, body: { needsRegistration: true, ticket: 'K' } };
    assert.deepStrictEqual((await call(handoff.complete, { params: { id }, body: { accessToken: 'g' } })).body, { ok: true, needsRegistration: true });
});
