/**
 * Every individual game as a group game (2026-11-26, the user): the catalogue games with no room game of their
 * own (./soloRooms.js), played in a room on their real screens. On stageCore, as the races are: everyone plays the
 * same three levels of the game against one clock, each on their own device and at their own pace, and sees how
 * far the others are. A level cleared is 100 points a star (1 to 3); a failed try is −20 and the level is played
 * again; clearing all three before the time is up adds a point a second left. Places by points, then who finished
 * first.
 *
 * Unlike the other room games, the level itself is played in the student's browser (the individual game's own
 * component), so the stars it reports are taken from the browser: they are bounded here (1 to 3 a level, one level
 * at a time, never faster than a level can be played), not checked move by move.
 *
 * Every move names the level it is for (`stage`), so a double report or a stale screen cannot count twice.
 */
const { GameError } = require('./contract');
const { makeStageEngine } = require('./stageCore');
const { zoneOf } = require('./zones');
const { SOLO_ROOMS: LISTED, RETIRED_SOLO, SOLO_PLAY } = require('./soloRooms');
// The retired ones too, so a room made before they were removed still plays to its end.
const SOLO_ROOMS = { ...LISTED, ...RETIRED_SOLO };

// One puzzle, no levels (2026-12-01, the user: "group games — no level at all, the game starts at once and everyone
// sees the same puzzle"): the individual game at one step of the section's difficulty. It was three levels (3, 6, 9).
const LEVELS = [6];
// The clock for all three, by section.
const SECONDS = { young: 300, smart: 360, master: 420 };
const EMOJI = { memory: '🧠', logic: '🧩', vocab: '🔤', math: '🔢' };
// No level of any game is cleared faster than this: a quicker report is refused.
const MIN_LEVEL_MS = 3000;

const make = (id) => {
    const g = SOLO_ROOMS[id];
    return makeStageEngine({
        id, label: g.label, emoji: EMOJI[g.category] || '🎮',
        summary: `${g.label}, the individual game, played together: the same puzzle for everyone — most points, then fastest, wins.`,
        // `seed`: the number every player's screen builds the puzzle from, so all of them get the same one.
        setup: (o, rng) => ({ seed: Math.floor((rng ? rng() : Math.random()) * 2147483647), seconds: SECONDS[zoneOf(o) || g.section] || SECONDS.smart, stages: LEVELS.map((level) => ({ level })), kind: 'solo', solo: g.solo }),
        start: () => ({ stage: 0, points: 0, cleared: 0, stars: 0 }),
        actions: {
            // A level cleared in the browser: its stars.
            clear: (s, seat, action, ctx) => {
                const p = s.progress[seat];
                const stars = Number(action.stars);
                if (!Number.isInteger(stars) || stars < 1 || stars > 3) throw new GameError('A cleared level has 1 to 3 stars.');
                if (ctx.now - (p.stageAt ?? s.phaseStartedAt) < MIN_LEVEL_MS) throw new GameError('That was too quick — play the level.');
                p.points += 100 * stars; p.stars += stars; p.cleared += 1;
                p.stage += 1; p.stageAt = ctx.now;
                if (p.stage >= s.shared.stages.length) p.done = true;
                s.message = `${s.seats[seat].name} cleared level ${p.stage}.`;
            },
            // A level tried and not cleared: it is played again.
            miss: (s, seat) => { s.progress[seat].mistakes += 1; }
        },
        publicOf: (s, you) => {
            const p = you != null ? s.progress[you] : null;
            return {
                kind: 'solo', solo: s.shared.solo, seed: s.shared.seed ?? null, total: s.shared.stages.length, levels: s.shared.stages.map((x) => x.level),
                me: p && { stage: p.stage, mistakes: p.mistakes, done: p.done, doneMs: p.doneMs, stars: p.stars, points: p.points }
            };
        },
        progressOf: (p, s) => ({ at: p.stage, of: s.shared.stages.length }),
        score: (s, i) => {
            const p = s.progress[i];
            // A test player's steps (services/testBots.js) move the level without stars: those count as two stars.
            const steps = p.stage - p.cleared;
            const bonus = p.done && p.doneMs != null ? Math.max(0, Math.floor((s.runMs - p.doneMs) / 1000)) : 0;
            return Math.max(0, p.points + steps * 200 - 20 * p.mistakes + bonus);
        }
    });
};

const engines = {};
/** The engine for one of these games, made once. */
const soloPlayEngine = (id) => {
    if (!SOLO_ROOMS[id]) return null;
    if (!engines[id]) engines[id] = make(id);
    return engines[id];
};

module.exports = { SOLO_PLAY, soloPlayEngine, LEVELS };
