/**
 * Favourite players in Games (2026-11-21): the win screen's "Add favourites — never miss when your favourites play".
 * Only people from the student's own institution can be added, the list and the notify switch are saved, and a
 * favourite clearing a level sends one bell notification per game per day (none when notify is off).
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { connect, makeUser, startApp, cleanup } = require('../helpers');

let app, users = [];
before(async () => {
    await connect();
    app = startApp({ mount: '/api/career', router: require('../../src/career') });
});
after(async () => {
    const ids = users.map((u) => u._id);
    await require('../../src/career/models/GameFavorite').deleteMany({ userId: { $in: ids } });
    await require('../../src/career/models/Notification').deleteMany({ userId: { $in: ids } });
    await cleanup(users, app.server);
});

const User = () => require('../../src/models/User');
const Notification = () => require('../../src/career/models/Notification');

const student = async (label, institution) => {
    const s = await makeUser(label);
    await User().updateOne({ _id: s.user._id }, { $set: { institution, status: 'active' } });
    users.push(s.user);
    return { ...s, id: String(s.user._id), api: app.call(s.token) };
};

test('favourites: peers only, saved, and a favourite clearing a level notifies once a day', async () => {
    const school = `Fav School ${Date.now()}`;
    const me = await student('FavMe', school);
    const friend = await student('FavFriend', school);
    const stranger = await student('FavStranger', `Other ${Date.now()}`);

    const peers = await me.api('GET', '/games/favorites/peers');
    assert.equal(peers.status, 200);
    assert.ok(peers.body.peers.some((p) => p.id === friend.id));
    assert.ok(!peers.body.peers.some((p) => p.id === stranger.id), 'another institution is not listed');

    assert.equal((await me.api('PUT', `/games/favorites/${stranger.id}`, { favorite: true })).status, 404);
    assert.equal((await me.api('PUT', `/games/favorites/${me.id}`, { favorite: true })).status, 400);

    const added = await me.api('PUT', `/games/favorites/${friend.id}`, { favorite: true });
    assert.equal(added.status, 200);
    assert.deepEqual(added.body.favorites.map((f) => f.id), [friend.id]);
    assert.equal(added.body.notify, true);

    const { notifyFavoriters } = require('../../src/career/services/gameFavorites');
    assert.equal(await notifyFavoriters(friend.user._id, 'mini-sudoku', 2), 1);
    assert.equal(await notifyFavoriters(friend.user._id, 'mini-sudoku', 3), 0, 'once per game per day');
    const bell = await Notification().find({ userId: me.user._id }).lean();
    assert.equal(bell.length, 1);
    assert.match(bell[0].title, /is playing/);

    assert.equal((await me.api('PUT', '/games/favorites-settings', { notify: false })).body.notify, false);
    assert.equal(await notifyFavoriters(friend.user._id, 'memory-match', 1), 0, 'notify off: nothing sent');

    const removed = await me.api('PUT', `/games/favorites/${friend.id}`, { favorite: false });
    assert.deepEqual(removed.body.favorites, []);
});
