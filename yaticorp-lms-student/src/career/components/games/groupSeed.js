/**
 * The same puzzle on every player's screen (2026-12-01, the user: "everyone will see the same puzzle or question").
 * An individual game played in a room builds its puzzle in the browser from random numbers; while a room's game is
 * on screen those numbers come from the room's own seed instead, started afresh as the game is drawn
 * (competitions/games/SoloPlayTable.jsx), so every browser deals the same ones and builds the same puzzle. A try
 * again at the puzzle starts from the same seed, so it is the same puzzle again.
 *
 * While it is on, ./unseen.js builds once (no picking the build this student has met least — that would differ from
 * player to player) and ./stickySeed.js hands back the room's seed.
 */
let real = null;
let current = null;

/** Random numbers from `seed` from now on (mulberry32). */
export const seedRandom = (seed) => {
  if (!real) real = Math.random;
  current = seed >>> 0;
  let a = current;
  Math.random = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Back to the browser's own random numbers. */
export const restoreRandom = () => { if (real) Math.random = real; real = null; current = null; };

/** The room's seed while a room's game is on screen, else null. */
export const groupSeed = () => current;
