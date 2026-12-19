import { gameKey } from './gameStorage.js';
import { groupSeed } from './groupSeed.js';
import { keepBuild, nextBuild } from './stickySeed.js';

/**
 * Nothing twice across a game's levels (2026-11-26, the user: "level 2 repeats level 1's puzzles — keep every
 * question, puzzle and task unique in every game, at every level").
 *
 * The games build each level from a fresh random seed, so nothing stopped level 2 from drawing a round level 1 had
 * just shown. `unseen(make)` builds the level several times over and keeps the build whose rounds the student has
 * met least — none at all whenever the game's content allows it — then remembers those rounds. The memory is per
 * student and per game, in localStorage beside the level records, so it holds across levels, retries and reloads.
 *
 * A round is the same round whatever order its options were shuffled into: lists of plain values are compared
 * sorted, and the options themselves are left out. When a game's pool is truly used up, the least-seen build is
 * used (the oldest rounds come back first) rather than hang.
 */
const KEY = 'yati:gameUnseen';
const KEEP = 1500;          // rounds remembered per game
const TRIES = 24;           // builds compared for one level
const SKIP = new Set(['options', 'choices', 'distractors', 'id', 'seed', 'key']);

// The game on screen: set by levels.js useGameProgress as the game draws, so no game has to pass its id.
let current = null;
export const setCurrentGame = (gameId) => { current = gameId || null; };
export const currentGame = () => current;

const read = () => { try { return JSON.parse(localStorage.getItem(gameKey(KEY)) || '{}'); } catch { return {}; } };
const write = (v) => { try { localStorage.setItem(gameKey(KEY), JSON.stringify(v)); } catch { /* private mode: plays on, forgets */ } };

const plain = (x) => x === null || typeof x !== 'object';
const canon = (x) => {
    if (plain(x)) return typeof x === 'function' ? null : x;
    if (Array.isArray(x)) { const a = x.map(canon); return a.every(plain) ? [...a].sort() : a; }
    return Object.fromEntries(Object.keys(x).sort().filter((k) => !SKIP.has(k)).map((k) => [k, canon(x[k])]));
};
const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i += 1) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
/** A short, stable name for one round, question, puzzle or board. */
export const roundKey = (item) => hash(JSON.stringify(canon(item)) || '');

/** The rounds of a built level: the list itself, the lists of rounds inside it, or the one puzzle it is. */
const roundsOf = (level) => {
    if (Array.isArray(level)) return level;
    if (level && typeof level === 'object') {
        const lists = Object.values(level).filter((v) => Array.isArray(v) && v.length && v.every((x) => x && typeof x === 'object' && !Array.isArray(x)));
        if (lists.length) return lists.flat();
    }
    return [level];
};

const seenOf = (gameId) => read()[gameId] || [];
/** Remember these rounds as met (the oldest forgotten past KEEP). */
export const rememberRounds = (keys, gameId = current) => {
    if (!gameId || !keys.length) return;
    const all = read();
    all[gameId] = [...(all[gameId] || []).filter((k) => !keys.includes(k)), ...keys].slice(-KEEP);
    write(all);
};
/** Forget every round met in this game: its content is used up and starts again. */
export const forgetRounds = (gameId = current) => {
    if (!gameId) return;
    const all = read();
    delete all[gameId];
    write(all);
};
/** Has this student met this round in this game? */
export const metBefore = (item, gameId = current) => !!gameId && seenOf(gameId).includes(roundKey(item));

/**
 * A level built by `make()` that repeats nothing the student has met in this game — nor itself — as far as the
 * game's content allows. `make` must give a different level each call (a fresh seed inside it).
 */
export default function unseen(make, gameId = current) {
    // In a room every player must get the same build (./groupSeed.js): the first one, not this student's least-met.
    if (!gameId || groupSeed() !== null) return make();
    // The level's kept seed is in charge (./stickySeed.js): the same builds come out of make() as on the first visit.
    const build = nextBuild();
    // Back on a level left unfinished: the build picked then, made again — not the least-met of today's memory.
    if (build?.kept) {
        let again = null;
        for (let i = 0; i < build.kept.tries; i += 1) { const level = make(); if (i === build.kept.pick) again = level; }
        if (again) return again;
    }
    const seen = seenOf(gameId);
    // How long ago each round was met: an older one costs less to bring back than a recent one.
    const age = new Map(seen.map((k, i) => [k, i + 1]));
    let best = null;
    let tries = 0;
    for (let i = 0; i < TRIES; i += 1) {
        const level = make();
        tries = i + 1;
        const keys = roundsOf(level).map(roundKey);
        const twice = keys.length - new Set(keys).size;
        const cost = twice * (KEEP + 1) + keys.reduce((n, k) => n + (age.get(k) || 0), 0);
        if (!best || cost < best.cost) best = { level, keys, cost, pick: i };
        if (cost === 0) break;
    }
    if (build) keepBuild(build.n, tries, best.pick);
    rememberRounds([...new Set(best.keys)], gameId);
    return best.level;
}
