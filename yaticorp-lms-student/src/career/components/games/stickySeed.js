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
  if (!(id in all)) return;
  delete all[id];
  write(all);
};
