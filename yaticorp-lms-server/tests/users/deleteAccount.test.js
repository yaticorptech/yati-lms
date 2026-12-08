/**
 * Delete my account (DELETE /api/user/me, server.js mounts userRoutes at /api/user): the password confirms it, and then
 * the student and the records that belong to them are gone, while another
 * student's records are untouched.
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { connect, makeUser, startApp, cleanup } = require('../helpers');
const User = require('../../src/models/User');
const Progress = require('../../src/models/Progress');
const CommunityPost = require('../../src/models/CommunityPost');
const { ownerPaths } = require('../../src/services/accountDeletion');

let app, me, other;

before(async () => {
    await connect();
    app = startApp({ mount: '/api/user', router: require('../../src/routes/userRoutes') });
    me = await makeUser('Delete');
    other = await makeUser('Keep');
});

after(async () => { await cleanup([me.user, other.user], app.server); });

const progressFor = (userId) => Progress.collection.insertOne({ userId, courseId: 'c-test', lessonId: 'l-test', completed: true });
const postFor = (author) => CommunityPost.collection.insertOne({ author, title: 'delete-test', content: 'x' });

test('the sweep finds the per-student collections', () => {
    assert.deepEqual(ownerPaths(Progress), ['userId']);
    assert.deepEqual(ownerPaths(CommunityPost), ['author']);
});

test('no password or a wrong one is refused in words, and nothing is deleted', async () => {
    const call = app.call(me.token);
    let r = await call('DELETE', '/me', {});
    assert.equal(r.status, 400);
    r = await call('DELETE', '/me', { password: 'not-it' });
    assert.equal(r.status, 400);
    assert.equal(r.body.code, 'WRONG_PASSWORD');
    assert.ok(await User.exists({ _id: me.user._id }));
});

test('the right password deletes the student and their records, not anyone else\'s', async () => {
    await progressFor(me.user._id); await postFor(me.user._id);
    await progressFor(other.user._id); await postFor(other.user._id);

    const r = await app.call(me.token)('DELETE', '/me', { password: 'Passw0rd!x' });
    assert.equal(r.status, 200, JSON.stringify(r.body));

    assert.equal(await User.exists({ _id: me.user._id }), null);
    assert.equal(await Progress.countDocuments({ userId: me.user._id }), 0);
    assert.equal(await CommunityPost.countDocuments({ author: me.user._id }), 0);

    assert.ok(await User.exists({ _id: other.user._id }));
    assert.equal(await Progress.countDocuments({ userId: other.user._id }), 1);
    assert.equal(await CommunityPost.countDocuments({ author: other.user._id }), 1);
    await CommunityPost.deleteMany({ author: other.user._id });

    // The old sign-in no longer works.
    const again = await app.call(me.token)('GET', '/profile');
    assert.equal(again.status, 401);
});
