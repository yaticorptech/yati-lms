/**
 * The 84-game catalogue's multiplayer map (games/multiplayer.js, 2026-11-14): every key a catalogue game (read from
 * the student app's catalog.js), every value a room game, played in that game's section; and the student app's copy
 * (career/components/games/multiplayer.js) the same map. Also the student zones.js GROUP_ZONES / GROUP_TWIN in step
 * with the server's.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('url');
const { MULTIPLAYER } = require('../../src/competitions/games/multiplayer');
const { ROOM_GAMES } = require('../../src/competitions/games');
const { GROUP_ZONES } = require('../../src/competitions/games/zones');

const STUDENT = path.resolve(__dirname, '../../../yaticorp-lms-student/src/career/components/games');
const load = (file) => import(pathToFileURL(path.join(STUDENT, file)).href);

test('every catalogue game with a room game maps to a room game played in its section', async () => {
    const { CATALOG } = await load('catalog.js');
    const byId = Object.fromEntries(CATALOG.map((g) => [g.id, g]));
    assert.ok(CATALOG.length > 0); // the catalogue started at 84 games; the user has trimmed it since
    assert.ok(Object.keys(MULTIPLAYER).length >= 8); // 11 until Word Scramble and Number Forge were removed (2026-11-18/19); 8 since Next in Sequence was (2026-12-18)
    for (const [gameId, room] of Object.entries(MULTIPLAYER)) {
        assert.ok(byId[gameId], `${gameId} is not in the catalogue`);
        assert.ok(ROOM_GAMES.includes(room), `${room} is not a room game`);
        assert.ok((GROUP_ZONES[room] || []).includes(byId[gameId].section), `${room} is not played in ${byId[gameId].section} (${gameId})`);
    }
    // Since 2026-11-17 every group game is played in all three sections (the user), so each covers its solo game's.
});

test('the student app has the same map, and the same group zones', async () => {
    const student = await load('multiplayer.js');
    assert.deepEqual(student.MULTIPLAYER, MULTIPLAYER);
    const zones = await load('zones.js');
    assert.deepEqual(zones.GROUP_ZONES, GROUP_ZONES);
    assert.deepEqual(Object.keys(zones.GROUP_TWIN).sort(), Object.keys(GROUP_ZONES).sort());
    for (const [gameId, room] of Object.entries(MULTIPLAYER)) assert.ok(zones.GROUP_TWIN[room], `${room} has a twin (${gameId})`);
});

test('every other individual game is a room game too, the same list in the student app (2026-11-26)', async () => {
    const { SOLO_ROOMS } = require('../../src/competitions/games/soloRooms');
    const { engine } = require('../../src/competitions/games');
    const student = await load('soloRooms.js');
    const { CATALOG } = await load('catalog.js');
    assert.deepEqual(
        student.SOLO_ROOMS.map((r) => [r.id, r.solo, r.label, r.section, r.category]),
        Object.entries(SOLO_ROOMS).map(([id, g]) => [id, g.solo, g.label, g.section, g.category])
    );
    // Every catalogue game has a room game: its own (MULTIPLAYER), Chess or The Final Vault, or one of these.
    const own = { 'chess-challenge': 'chess', 'chess-master': 'chess', 'final-vault': 'finalvault' };
    // Reverse Recall and Treasure Path are not group games (2026-12-04, the user).
    for (const g of CATALOG.filter((x) => !['reverse-recall', 'treasure-path'].includes(x.id))) {
        const room = MULTIPLAYER[g.id] || own[g.id] || `solo-${g.id}`;
        assert.ok(ROOM_GAMES.includes(room), `${g.id} has no room game`);
        assert.ok(GROUP_ZONES[room].includes(g.section), `${room} is not played in ${g.section}`);
        assert.ok(engine(room).label);
    }
});

test('an individual game in a room: one puzzle for everyone, a miss replayed, places by points and time', () => {
    // 2026-12-01 (the user): no levels in a room — one puzzle, the same for every player (one seed), and the match is
    // over as soon as everyone has solved it. Points: 100 a star, −20 a failed try, a point a second left.
    const { engine } = require('../../src/competitions/games');
    const e = engine('solo-speed-sort');
    let now = 1000;
    const ctx = () => ({ now, rng: Math.random });
    let s = e.create([{ name: 'A', side: 0 }, { name: 'B', side: 1 }], { zone: 'young', difficulty: 'easy' }, ctx());
    now += 5000; s = e.tick(s, ctx());
    assert.equal(e.view(s, 0, ctx()).total, 1);
    assert.ok(Number.isInteger(e.view(s, 0, ctx()).seed));
    assert.equal(e.view(s, 0, ctx()).seed, e.view(s, 1, ctx()).seed, 'the same puzzle for both');
    assert.throws(() => e.act(s, 0, { type: 'clear', stage: 0, stars: 3 }, ctx()), /too quick/);
    now += 4000;
    assert.throws(() => e.act(s, 0, { type: 'clear', stage: 0, stars: 4 }, ctx()), /1 to 3 stars/);
    s = e.act(s, 0, { type: 'clear', stage: 0, stars: 3 }, ctx());
    assert.throws(() => e.act(s, 0, { type: 'clear', stage: 0, stars: 3 }, ctx()), /finished your run/);
    assert.equal(e.view(s, 0, ctx()).status, 'active', 'B is still solving');
    s = e.act(s, 1, { type: 'miss', stage: 0 }, ctx());
    now += 4000; s = e.act(s, 1, { type: 'clear', stage: 0, stars: 1 }, ctx());
    const v = e.view(s, 1, ctx());
    assert.equal(v.status, 'finished', 'over once both have solved it');
    assert.ok(v.scores[0] > 300 && v.scores[0] > v.scores[1], '3 stars and the faster finish beat 1 star and a miss');
    assert.equal(v.solo, 'speed-sort');
    assert.deepEqual(e.outcome(s).places, [[0], [1]]);
});
