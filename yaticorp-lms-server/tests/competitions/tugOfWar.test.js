/**
 * Tug of War through the API (2026-12-01): a room with a named team, joining a chosen team, changing team in the
 * lobby, a test player's answer, the start, a sum answered wrong (the other side sees only that it was
 * tried) then right (the rope moves, once), and the result when a team leaves.
 */
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { connect, makeUser, unlockGroupGames, startApp, cleanup } = require('../helpers');
const PlayGame = require('../../src/competitions/models/PlayGame');

let app, p;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

before(async () => {
    await connect();
    app = startApp({ mount: '/api/competitions', router: require('../../src/competitions') });
    p = [];
    for (const name of ['Tug Hana', 'Tug Pia', 'Tug Raj', 'Tug Sam']) {
        const u = await makeUser(name);
        await unlockGroupGames(u.user._id);
        u.call = app.call(u.token);
        p.push(u);
    }
});
after(async () => {
    await PlayGame.deleteMany({ 'seats.userId': { $in: p.map((x) => x.user._id) } });
    await PlayGame.deleteMany({ kind: 'room', hostId: { $in: p.map((x) => x.user._id) } });
    await cleanup(p.map((x) => x.user), app.server);
});

describe('Tug of War', () => {
    let room;
    test('create a 2-a-side room on Team Blue with a team name', async () => {
        const r = await p[0].call('POST', '/rooms', { game: 'tugofwar', options: { players: 4, team: 1, teamNames: ['', 'Blue Eagles'], zone: 'smart' } });
        assert.equal(r.status, 201, JSON.stringify(r.body));
        room = r.body.game;
        assert.deepEqual(room.teams, [1]);
        assert.deepEqual(room.teamNames, ['Team Red', 'Blue Eagles']);
        assert.equal((await p[0].call('POST', '/rooms', { game: 'tugofwar', options: { players: 5, zone: 'smart' } })).status, 400, 'an odd room is refused');
    });

    test('join a chosen team; a full team sends you to the other; change team in the lobby', async () => {
        const a = await p[1].call('POST', '/rooms/join', { code: room.code, team: 1 });
        assert.equal(a.status, 200, JSON.stringify(a.body));
        assert.deepEqual(a.body.game.teams, [1, 1]);
        const b = await p[2].call('POST', '/rooms/join', { code: room.code, team: 1 });      // Blue is full
        assert.deepEqual(b.body.game.teams, [1, 1, 0]);
        assert.equal((await p[2].call('POST', `/play/${room.id}/team`, { team: 1 })).status, 409, 'Blue is full');
        const c = await p[1].call('POST', `/play/${room.id}/team`, { team: 0 });
        assert.deepEqual(c.body.game.teams, [1, 0, 0]);
    });

    test('the fourth player joins with the code, on the team with room', async () => {
        const r = await p[3].call('POST', '/rooms/join', { code: room.code });
        assert.equal(r.status, 200, JSON.stringify(r.body));
        assert.deepEqual(r.body.game.teams, [1, 0, 0, 1]);
    });

    test('a test player works a sum out in its own time, and answers', () => {
        const { decide } = require('../../src/competitions/services/testBots');
        const state = { status: 'active', phase: 'answer', index: 0, current: { answer: 42 }, phaseStartedAt: 0, locked: [0, 0], mistakes: [0, 0], triesAtOpen: [0, 0], out: [] };
        const game = { _id: 'abc', game: 'tugofwar', state };
        assert.equal(decide(game, 1, 2000), null, 'not at once');
        const move = decide(game, 1, 11600);
        assert.equal(move.type, 'answer');
        assert.match(move.value, /^\d+$/);
        assert.equal(decide({ ...game, state: { ...state, locked: [0, 99999] } }, 1, 11600), null, 'not while locked out');
    });

    test('start, a wrong try, the right answer, and the result', async () => {
        for (const x of p.slice(1)) await x.call('POST', `/play/${room.id}/ready`, {});
        const s = await p[0].call('POST', `/play/${room.id}/start`);
        assert.equal(s.status, 200, JSON.stringify(s.body));
        assert.deepEqual(s.body.game.view.teams.map((t) => [t.name, t.members]), [['Team Red', [1, 2]], ['Blue Eagles', [0, 3]]]);
        assert.equal(s.body.game.view.total, 10);
        await wait(4300);                                                              // the ready countdown
        let v = (await p[0].call('GET', `/play/${room.id}`)).body.game.view;
        assert.equal(v.phase, 'answer');
        assert.equal(v.status, 'active');
        assert.equal(s.body.game.view.status, 'active', 'active from the first moment');
        assert.equal(v.answerMs, 12000);
        assert.equal(v.answer, null, 'the answer is not sent while the sum is open');
        const answer = (await PlayGame.findById(room.id).lean()).state.current.answer;
        // Red tries a wrong number: Blue sees only that Red tried.
        await p[1].call('POST', `/play/${room.id}/action`, { action: { type: 'answer', value: String(answer + 1) } });
        v = (await p[0].call('GET', `/play/${room.id}`)).body.game.view;
        assert.deepEqual(v.teamStatus, ['tried', 'waiting']);
        assert.equal(v.status, 'active', 'the match itself is still on');
        assert.deepEqual(v.pulls, [0, 0]);
        // Blue answers right: one pull, and a second right answer does not score again.
        const right = await p[3].call('POST', `/play/${room.id}/action`, { action: { type: 'answer', value: String(answer) } });
        assert.deepEqual(right.body.game.view.pulls, [0, 1]);
        assert.equal(right.body.game.view.solved.team, 1);
        assert.equal((await p[0].call('POST', `/play/${room.id}/action`, { action: { type: 'answer', value: String(answer) } })).status, 400);
        assert.deepEqual((await p[0].call('GET', `/play/${room.id}`)).body.game.view.pulls, [0, 1]);
        // Red leaves: Blue wins, both Blue players in first place.
        for (const x of [p[1], p[2]]) await x.call('POST', `/play/${room.id}/action`, { action: { type: 'resign' } });
        const done = await PlayGame.findById(room.id).lean();
        assert.equal(done.status, 'finished');
        assert.deepEqual(done.outcome.places, [[0, 3], [1, 2]]);
        const mine = (await p[3].call('GET', `/play/${room.id}`)).body.game;
        assert.equal(mine.view.winner, 1);
        assert.ok(mine.standings.filter((r) => r.place === 1).length === 2, 'both winners are first');
    });
});

describe('Tug of War: a whole match', () => {
    // Every sum answered right by one player, through the API, until the engine says it is over: the screen is told
    // 'active' all the way, the score moves one pull at a time, and the result is the engine's own.
    test('ten sums at most, the score counted right, winners first and losers second', async () => {
        for (const x of p) await x.call('POST', `/play/${(await x.call('GET', '/rooms/mine')).body.room?.id}/leave`).catch(() => {});
        const r = await p[0].call('POST', '/rooms', { game: 'tugofwar', options: { players: 4, team: 0, zone: 'smart' } });
        assert.equal(r.status, 201, JSON.stringify(r.body));
        const id = r.body.game.id;
        await p[1].call('POST', '/rooms/join', { code: r.body.game.code, team: 0 });
        await p[2].call('POST', '/rooms/join', { code: r.body.game.code, team: 1 });
        await p[3].call('POST', '/rooms/join', { code: r.body.game.code, team: 1 });
        for (const x of p.slice(1)) await x.call('POST', `/play/${id}/ready`, {});
        const s = await p[0].call('POST', `/play/${id}/start`);
        assert.equal(s.status, 200, JSON.stringify(s.body));
        assert.deepEqual(s.body.game.view.teams.map((t) => t.members), [[0, 1], [2, 3]]);
        // Who answers each sum: Red, Blue, Red, Red, Blue, Red, Red, Blue, Red → Red reaches 6 on the 9th.
        const order = [0, 2, 1, 0, 3, 1, 0, 2, 1, 3];
        const pulls = [0, 0];
        let asked = 0;
        for (let guard = 0; guard < 400; guard += 1) {
            const g = (await p[0].call('GET', `/play/${id}`)).body.game;
            if (g.status === 'finished') break;
            const v = g.view;
            assert.equal(v.status, 'active', `sum ${v.number}, ${v.phase}: the match is on`);
            assert.equal(v.winner, null);
            assert.deepEqual(v.pulls, pulls, `the score before sum ${v.number} is answered`);
            if (v.phase !== 'answer' || v.number <= asked) { await wait(250); continue; }
            asked = v.number;
            const seat = order[asked - 1];
            const answer = (await PlayGame.findById(id).lean()).state.current.answer;
            const a = await p[seat].call('POST', `/play/${id}/action`, { action: { type: 'answer', value: String(answer) } });
            assert.equal(a.status, 200, JSON.stringify(a.body));
            pulls[seat < 2 ? 0 : 1] += 1;
            assert.deepEqual(a.body.game.view.pulls, pulls, `sum ${asked}`);
            assert.equal(a.body.game.view.solved.name, p[seat].user.name);
        }
        const done = await PlayGame.findById(id).lean();
        assert.equal(done.status, 'finished');
        assert.deepEqual(done.state.pulls, [6, 3]);
        assert.equal(done.state.history.length, 9, 'over as soon as Red cannot be caught');
        assert.equal(done.state.winner, 0);
        assert.deepEqual(done.outcome.places, [[0, 1], [2, 3]]);
        assert.match(done.outcome.reason, /Team Red pulled 6 of the 10 sums/);
        // What each player's screen is told at the end.
        for (const [i, x] of p.entries()) {
            const g = (await x.call('GET', `/play/${id}`)).body.game;
            assert.equal(g.view.status, 'finished');
            assert.equal(g.view.winner, 0);
            assert.deepEqual(g.view.pulls, [6, 3]);
            assert.ok(g.view.finishedAt > g.view.startedAt, 'a real match time');
            assert.deepEqual(g.view.stats.map((t) => t.solved), [3, 3, 2, 1], 'each player\'s own sums');
            const mine = g.standings.find((row) => row.name === x.user.name);
            assert.equal(mine.place, i < 2 ? 1 : 2, `${x.user.name}: ${i < 2 ? 'a winner' : 'second'}`);
            assert.equal(mine.won, i < 2);
            assert.equal(mine.draw, false);
        }
    });
});
