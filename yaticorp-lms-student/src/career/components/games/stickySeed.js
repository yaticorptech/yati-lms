import { gameKey } from './gameStorage.js';
import { groupSeed } from './groupSeed.js';

/**
 * The same puzzle until it is solved (2026-12-01, the user: "if they fail and open the level again, give the same
 * puzzle — do not change it"). A level's puzzle is built from a random seed; this keeps that seed, per student, game
 * and level, so a retry — now, or after leaving and coming back — builds the very same puzzle. `clearSeed` is called
 * when the level is cleared, so the next time that level is played it is a new one.
 */
const KEY = 'yati:gameSeed';
const read = () => { try { return JSON.parse(localStorage.getItem(gameKey(KEY)) || '{}'); } catch { return {}; } };
const write = (v) => { try { localStorage.setItem(gameKey(KEY), JSON.stringify(v)); } catch { /* private mode: a new puzzle each time */ } };

export const stickySeed = (gameId, level) => {
  // In a room: the room's seed, the same for every player (./groupSeed.js).
  if (groupSeed() !== null) return groupSeed();
  const all = read();
  const id = `${gameId}:${level}`;
  if (Number.isInteger(all[id])) return all[id];
  const seed = Math.floor(Math.random() * 2 ** 31);
  write({ ...all, [id]: seed });
  return seed;
};

export const clearSeed = (gameId, level) => {
  if (groupSeed() !== null) return;
  const all = read();
  const id = `${gameId}:${level}`;
  if (id in all) { delete all[id]; write(all); }
  const notes = readNotes();
  if (id in notes) { delete notes[id]; writeNotes(notes); }
};

/*
 * Every game, not only the two that asked for a seed (2026-12-18, the user: "when he plays a little and comes back
 * and opens the same level, the same puzzle should be visible — not a new one").
 *
 * Most games build a level from Math.random (a fresh seed, a shuffle, a question drawn after each answer), so
 * leaving and coming back dealt a new level. While a level is on screen its random numbers now come from that
 * level's kept seed, started afresh each time the level is drawn (levels.js useGameProgress) — the same way a
 * room's game takes its numbers from the room's seed (./groupSeed.js). The seed is dropped when the level is
 * cleared (useRecordStars.js), so a cleared level played again is a new one, as is the next level.
 *
 * What a game's no-repeat memory decided on the first visit is kept beside the seed (`notes`) and played back,
 * because that memory has moved on by the second visit: which build ./unseen.js picked, the questions ./useFresh.js
 * let through, the deck QuizGame.jsx dealt.
 */
const NOTES = 'yati:gameSeedNotes';
const readNotes = () => { try { return JSON.parse(localStorage.getItem(gameKey(NOTES)) || '{}'); } catch { return {}; } };
const writeNotes = (v) => { try { localStorage.setItem(gameKey(NOTES), JSON.stringify(v)); } catch { /* private mode */ } };

let real = null;     // the browser's Math.random while the level's is in its place
let live = null;     // the level on screen: { id, seed, a (the generator's state), n (builds asked for so far) }

const draw = () => {
  live.a = (live.a + 0x6D2B79F5) | 0;
  let t = Math.imul(live.a ^ (live.a >>> 15), 1 | live.a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const install = () => { if (!real) { real = Math.random; Math.random = draw; } };
const uninstall = () => { if (real) { Math.random = real; real = null; } };

/** A level is being drawn: its random numbers from its kept seed, from the start. Not in a room (the room's seed rules). */
export const beginLevel = (gameId, level, mount = null, attempt = 0) => {
  // Called as the game draws, so on every render: only a new opening, level or attempt starts the numbers again.
  const id = `${gameId}:${level}`;
  if (live && live.id === id && live.mount === mount && live.attempt === attempt && groupSeed() === null) return;
  uninstall();
  live = null;
  if (groupSeed() !== null) return;
  const seed = stickySeed(gameId, level);   // made with the browser's own Math.random, put back just above
  live = { id, mount, attempt, seed, a: seed >>> 0, n: 0 };
  install();
};
/** The level left the screen: the browser's own random numbers again. `resumeLevel` undoes it (an effect run twice). */
export const endLevel = () => uninstall();
export const resumeLevel = () => { if (live && groupSeed() === null) install(); };
const on = () => !!(live && real);

/**
 * One build of the level is about to be made (./unseen.js): the numbers restart from a seed of their own, so the
 * build does not depend on what was drawn before it. Returns { n, kept }: `kept` is what `keepBuild` saved for this
 * build on an earlier visit ({ tries, pick }), or undefined. null when no level's seed is in charge.
 */
export const nextBuild = () => {
  if (!on()) return null;
  const n = live.n;
  live.n += 1;
  live.a = (live.seed + Math.imul(n + 1, 0x9E3779B1)) >>> 0;
  return { n, kept: readNotes()[live.id]?.builds?.[n] };
};
export const keepBuild = (n, tries, pick) => {
  if (!on()) return;
  const notes = readNotes();
  const mine = notes[live.id] || {};
  notes[live.id] = { ...mine, builds: { ...(mine.builds || {}), [n]: { tries, pick } } };
  writeNotes(notes);
};

/** Rounds this level itself put in the no-repeat memory: on a later visit they are not "met before" (./useFresh.js). */
export const ownRound = (name) => on() && !!readNotes()[live.id]?.own?.includes(name);
export const keepOwnRound = (name) => {
  if (!on()) return;
  const notes = readNotes();
  const mine = notes[live.id] || {};
  if (mine.own?.includes(name)) return;
  notes[live.id] = { ...mine, own: [...(mine.own || []), name].slice(-400) };
  writeNotes(notes);
};

/** A deck dealt for this level (QuizGame.jsx): kept on the first visit, handed back on the next. */
export const keptDeck = () => (on() ? readNotes()[live.id]?.deck || null : null);
export const keepDeck = (deck) => {
  if (!on()) return;
  const notes = readNotes();
  notes[live.id] = { ...(notes[live.id] || {}), deck };
  writeNotes(notes);
};
