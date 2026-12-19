import { useGroupPlay } from './groupPlay.js';
import { setCurrentGame } from './unseen.js';
import { useState, useCallback, useEffect } from 'react';
import { beginLevel, endLevel, resumeLevel } from './stickySeed.js';
import api from '../../services/api';
import lms from '../../../utils/api';
import { gameKey, currentStudentId } from './gameStorage';
import { STAGE_SHIFT, stageOf, statsOf, mergeStats } from './adaptive';
import { takeOutbox, putBackOutbox, setSeenElsewhere } from './questionMemory';

// The star rules live in stars.js so a test can load them; see there.
export { starsFor, starsCap, starsForFixed } from './stars';

/**
 * Levels inside one difficulty band, and the ladder as a whole.
 *
 * Every game's own settings are written for a ladder of three bands of thirty steps (configFor(difficulty, step)).
 * Since 2026-10-31 a game is 500 levels, climbed in episodes of six: three easy, two medium, one hard
 * (since 2026-11-17), each episode starting a little higher than the last. A level's "pressure" (0…1) picks the step on the old
 * ninety-step ladder that it plays as, so every game gets the curve without being touched.
 */
export const LEVELS_PER_BAND = 30;
export const BANDS = 3;
export const TOTAL_LEVELS = 500;
const STEPS = LEVELS_PER_BAND * BANDS;       // the ninety settings each game has

// Since 2026-11-17 (the user): every six levels are 3 easy, 2 medium, 1 hard, in every individual game.
const PATTERN = ['easy', 'easy', 'easy', 'medium', 'medium', 'hard'];
const EPISODE = PATTERN.length;
const TIER_LIFT = { easy: 0, medium: 0.12, hard: 0.24 };
const clampLevel = (level) => Math.min(TOTAL_LEVELS, Math.max(1, Math.floor(Number(level) || 1)));

/**
 * How hard a level is, 0 (the first) to 1 (the hardest a game goes).
 *
 * A roller coaster: every six levels are three easy, two medium and one hard (2026-11-17; was 5/5/5). Inside an
 * easy or medium run each level is a touch harder than the one before; the next easy run drops back down but starts
 * above the last one, so the whole 500-level ladder still climbs.
 */
export const pressure = (level) => {
  const l = clampLevel(level);
  const episode = Math.floor((l - 1) / EPISODE);
  const episodes = Math.ceil(TOTAL_LEVELS / EPISODE) - 1;
  const at = (l - 1) % EPISODE;                  // 0…5 inside the episode
  const tier = PATTERN[at];
  const inTier = at - PATTERN.indexOf(tier);     // 0, 1, 2 inside its run
  const base = 0.76 * Math.pow(episode / episodes, 0.8);
  return Math.min(1, base + TIER_LIFT[tier] + inTier * 0.025);
};

/** 'easy' | 'medium' | 'hard': what the level is, for its badge. */
export const levelTier = (level) => PATTERN[(clampLevel(level) - 1) % EPISODE];

const stepOf = (level) => Math.round(pressure(level) * (STEPS - 1));    // 0…89

/** Which band a level plays in: 1 easy, 2 medium, 3 hard. */
export const bandOf = (level) => Math.min(BANDS, Math.floor(stepOf(level) / LEVELS_PER_BAND) + 1);

/** Where a level sits inside its band, 1…LEVELS_PER_BAND. */
export const stepInBand = (level) => (stepOf(level) % LEVELS_PER_BAND) + 1;

/**
 * How far through a band a level sits, 0 at its first step and 1 at its last.
 * Every game scales its own parameters off this, so the same step means the
 * same relative jump in all of them.
 */
export const ramp = (stepNo) =>
  Math.min(1, Math.max(0, (stepNo - 1) / (LEVELS_PER_BAND - 1)));

/** Interpolate between two values across a band, rounded to a whole number. */
export const between = (from, to, stepNo) => Math.round(from + (to - from) * ramp(stepNo));



// Per student, not per device: see gameStorage.js. Passed through gameKey()
// at every read and write, so signing out and in as someone else switches
// records without a reload.
const LEVEL_KEY = 'yati:gameLevel';
const STAR_KEY = 'yati:gameStars';

const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(gameKey(key)) || '{}');
  } catch {
    // A corrupt entry must not take the games down with it.
    return {};
  }
};

const write = (key, value) => {
  try {
    localStorage.setItem(gameKey(key), JSON.stringify(value));
  } catch {
    // Private mode or a blocked origin: the game still plays.
  }
};

/* ---- Keeping the account in step with the browser ----------------------
 *
 * The browser stays the source of truth while a level is being played. When a
 * level ends the game's whole record — level reached and best stars per level
 * — is sent up, and the server keeps the higher of what it had and what it
 * was sent. Opening the hub pulls the account's copy back down and merges it
 * the same way, so progress follows the student between devices and the
 * leaderboard has something real to rank.
 */

/** Fired after the server has taken a game's record, so boards can refresh. */
export const GAMES_SYNCED = 'yati:games-synced';

/** Fired when a saved level paid XP: detail { xp, gameId }. */
export const GAME_XP = 'yati:game-xp';

/**
 * The admin's XP per star result ({ 1, 2, 3 }), as last read from the server
 * by the games page. Module state rather than context: sixty games render
 * GameShell, and none of them should have to pass it along.
 */
let xpTable = null;
export const setGameXpTable = (table) => { xpTable = table || null; };
export const gameXpTable = () => xpTable;

/** This browser's record of one game, in the shape the server takes. */
const localGame = (gameId) => {
  const stars = {};
  const prefix = `${gameId}:`;
  for (const [key, value] of Object.entries(read(STAR_KEY))) {
    if (key.startsWith(prefix)) stars[key.slice(prefix.length)] = value;
  }
  return { gameId, level: read(LEVEL_KEY)[gameId] || 1, stars };
};

// The level each game's last push came back at, so a catch-up run of pushes
// can tell whether the one before moved anything.
const pushedLevel = new Map();

/**
 * Send one game's record to the account. Fire-and-forget: a failed or
 * offline push loses nothing, because the next push or the next pull sends
 * the whole record again.
 *
 * The server takes at most one level further per request (see saveProgress),
 * so a browser that is several levels ahead — played offline, or a push was
 * lost — sends again while each answer still moves the account up, up to
 * `rounds` times. It stops as soon as an answer moves nothing: the server
 * has it all, or is holding it back until today's play time is counted.
 */
export const pushGame = (gameId, rounds = 10) => {
  // Nobody signed in: the record is a guest's and belongs to no account.
  if (!currentStudentId()) return Promise.resolve();
  // With the game's adaptive record (adaptive.js): its stage, recent sessions and personal best.
  const sent = { ...localGame(gameId), stats: statsOf(gameId) };
  return api
    .post('/games/progress', sent)
    .then(({ data }) => {
      window.dispatchEvent(new CustomEvent(GAMES_SYNCED, { detail: { gameId } }));
      if (data?.xpAwarded > 0) {
        window.dispatchEvent(new CustomEvent(GAME_XP, { detail: { xp: data.xpAwarded, gameId } }));
        // XP is money now too: the wallet and the XP figures re-read.
        window.dispatchEvent(new CustomEvent('yati:progress-changed'));
      }
      const moved = !data?.deferred && (data?.xpAwarded > 0 || (data?.level || 0) > (pushedLevel.get(gameId) || 0));
      pushedLevel.set(gameId, data?.level || 0);
      if (moved && rounds > 1 && (data?.level || 0) < sent.level) return pushGame(gameId, rounds - 1);
      return undefined;
    })
    .catch(() => {});
};

/**
 * Merge the account's record into this browser, and send back any game this
 * browser is ahead on. Resolves true when anything local changed, so the hub
 * knows to redraw its numbers.
 */
/**
 * The questions met, both ways (2026-10-31): what the solo games asked goes up to the account, and what the
 * account has (group games, other devices) comes down, so neither deals a question already met while new ones are
 * left. On the competitions API, beside the group games that use the same list.
 */
export const syncSeenQuestions = async () => {
  if (!currentStudentId()) return;
  const out = takeOutbox();
  try {
    if (out.length) await lms.post('/competitions/seen-questions', { keys: out });
  } catch {
    putBackOutbox(out);
  }
  try {
    const { data } = await lms.get('/competitions/seen-questions');
    if (Array.isArray(data?.keys)) setSeenElsewhere(data.keys);
  } catch { /* offline: the last list stands */ }
};

export const pullProgress = async () => {
  if (!currentStudentId()) return false;
  syncSeenQuestions();
  let games;
  try {
    ({ data: { games } } = await api.get('/games/progress'));
  } catch {
    return false;
  }
  // The adaptive records the account holds, where ahead of this browser's.
  mergeStats(Object.fromEntries((games || []).filter((g) => g.stats).map((g) => [g.gameId, g.stats])));
  const levels = read(LEVEL_KEY);
  const stars = read(STAR_KEY);
  let changed = false;
  const behind = [];

  for (const remote of games || []) {
    const local = localGame(remote.gameId);
    let localAhead = local.level > remote.level;
    if (remote.level > local.level) {
      levels[remote.gameId] = remote.level;
      changed = true;
    }
    for (const [level, n] of Object.entries(remote.stars || {})) {
      const key = `${remote.gameId}:${level}`;
      if (n > (stars[key] || 0)) {
        stars[key] = n;
        changed = true;
      }
    }
    for (const [level, n] of Object.entries(local.stars)) {
      if (n > (remote.stars?.[level] || 0)) localAhead = true;
    }
    if (localAhead) behind.push(remote.gameId);
  }

  // Games this browser knows and the account has never heard of.
  const known = new Set((games || []).map((g) => g.gameId));
  for (const gameId of Object.keys(levels)) if (!known.has(gameId)) behind.push(gameId);
  for (const key of Object.keys(stars)) {
    const gameId = key.split(':')[0];
    if (!known.has(gameId) && !behind.includes(gameId)) behind.push(gameId);
  }

  if (changed) {
    write(LEVEL_KEY, levels);
    write(STAR_KEY, stars);
  }
  [...new Set(behind)].forEach(pushGame);
  return changed;
};

/** The best stars earned on one level, so a replay cannot lower the record. */
export const recordStars = (gameId, level, stars) => {
  const key = `${gameId}:${level}`;
  // A cleared level is behind the student at once (2026-12-18, the user: "level 2 is complete and they come back —
  // do not show level 2 again, show level 3"): the saved level moves on as the level is cleared, not only when
  // "Next level" is pressed, so leaving from the result screen opens the next level the next time. The screen stays
  // on the result; `advance` then lands on the same number.
  const levels = read(LEVEL_KEY);
  const moved = stars > 0 && (levels[gameId] || 1) === level && level < TOTAL_LEVELS;
  if (moved) write(LEVEL_KEY, { ...levels, [gameId]: level + 1 });
  const all = read(STAR_KEY);
  if ((all[key] || 0) >= stars) { if (moved) pushGame(gameId); return; }
  write(STAR_KEY, { ...all, [key]: stars });
  pushGame(gameId);
};

export const starsOn = (gameId, level) => read(STAR_KEY)[`${gameId}:${level}`] || 0;

/**
 * The last few levels and what they were worth, for the trail on the briefing.
 *
 * Shows where the student has just been rather than how far the ladder runs —
 * the total is deliberately never surfaced, so the climb has no visible
 * ceiling to measure yourself against.
 */
export const recentTrail = (gameId, level, count = 5) => {
  const first = Math.max(1, level - count);
  const out = [];
  for (let n = first; n < level; n += 1) out.push({ level: n, stars: starsOn(gameId, n) });
  return out;
};

/** Every level the student has finished, across all games. */
export const levelsCleared = () =>
  Object.values(read(LEVEL_KEY)).reduce((sum, level) => sum + (Number(level) - 1), 0);

/** Every star earned, across all games. */
export const totalStars = () =>
  Object.values(read(STAR_KEY)).reduce((sum, n) => sum + Number(n), 0);

/** Every star a game has earned, for the hub card. */
export const starsForGame = (gameId) =>
  Object.entries(read(STAR_KEY))
    .filter(([key]) => key.startsWith(`${gameId}:`))
    .reduce((sum, [, value]) => sum + value, 0);

/** How far a game has been climbed, for the hub card. */
export const levelReached = (gameId) => read(LEVEL_KEY)[gameId] || 1;

/* ---- The game played most recently -----------------------------------
 * One id, kept in this browser for the signed-in student, so the hub can mark where the student left
 * off. Deliberately not sent to the account: it is a pointer back into the
 * page, not progress, and the level and star records already follow the
 * student between devices.
 */
const RECENT_KEY = 'yati:gameRecent';

/** Note that a game has just been opened. */
export const markPlayed = (gameId) => {
  try {
    localStorage.setItem(gameKey(RECENT_KEY), JSON.stringify({ gameId, at: Date.now() }));
  } catch {
    // Private mode or a blocked origin: the hub simply shows no marker.
  }
};

/** The id of the game opened most recently, or null. */
export const lastPlayed = () => {
  try {
    const { gameId } = JSON.parse(localStorage.getItem(gameKey(RECENT_KEY)) || '{}');
    return typeof gameId === 'string' ? gameId : null;
  } catch {
    return null;
  }
};

/**
 * Where the student has got to in one game.
 *
 * A single number. Clearing level 30 moves them to 31, which is simply the
 * first level of the next band — the step up in difficulty happens under
 * their feet rather than being chosen from a menu.
 */
/*
 * The age band the games are played at (2026-11-13; zones.js BANDS), set by the Games page from the student's zone.
 * It bounds the difficulty a level asks for — never the level itself, so saved levels, stars and XP are untouched:
 * Young Thinkers stay on the gentlest difficulty with shorter steps, Master Minds start a band up.
 */
let ageBand = null;            // { key, minDifficulty, maxDifficulty, maxStep } or null: no bounds
export const setAgeBand = (band, key = null) => { ageBand = band ? { ...band, key: key || band.key || null } : null; };
/** The age band games are being played at: foundation, developing, intermediate, analytical, advanced (or null). */
export const currentAgeBand = () => ageBand?.key || null;
/*
 * The difficulty a level is played at: the level's own (bandOf, stepInBand), moved by the student's adaptive stage
 * for this game (adaptive.js: easy one band down, expert one up and past the zone's top by one — a higher challenge
 * unlocked by playing well), then kept inside the age band.
 */
const bounded = (level, gameId) => {
    const d = bandOf(level), n = stepInBand(level);
    const stage = stageOf(gameId);
    if (!ageBand) return { difficulty: d, levelNo: n, stage };
    const sh = STAGE_SHIFT[stage] || STAGE_SHIFT.medium;
    const lo = Math.max(1, ageBand.minDifficulty - (stage === 'easy' ? 1 : 0));
    const hi = Math.min(3, ageBand.maxDifficulty + sh.above);
    return {
        difficulty: Math.min(hi, Math.max(lo, d + sh.shift)),
        levelNo: Math.min(ageBand.maxStep, n + (sh.step || 0)),
        stage
    };
};

const BAND_ORDER = ['foundation', 'developing', 'intermediate', 'analytical', 'advanced'];
/**
 * The age band a section-locked game plays at (2026-11-14, the 84 games): `bands` are the bands its section has
 * (e.g. Light-Up Garden only foundation and developing). A student from another section gets the nearest of them,
 * so a game never turns into another section's game; no band known gives the section's top band.
 */
export const bandWithin = (band, bands) => {
    if (!bands || !bands.length) return band;
    if (bands.includes(band)) return band;
    const i = BAND_ORDER.indexOf(band);
    if (i < 0) return bands[bands.length - 1];
    return i < BAND_ORDER.indexOf(bands[0]) ? bands[0] : bands[bands.length - 1];
};

/** `opts.bands` (2026-11-14): keep the game inside its section's age bands (bandWithin). */
export default function useGameProgress(gameId, opts = {}) {
  // The game on screen, for the no-repeat memory (./unseen.js): named here so no game has to pass its id.
  setCurrentGame(gameId);
  const [level, setLevel] = useState(() => read(LEVEL_KEY)[gameId] || 1);
  // Bumped whenever a fresh round should be built, so games can key state off it.
  const [attempt, setAttempt] = useState(0);

  const advance = useCallback(() => {
    setLevel((current) => {
      const next = Math.min(TOTAL_LEVELS, current + 1);
      write(LEVEL_KEY, { ...read(LEVEL_KEY), [gameId]: next });
      return next;
    });
    setAttempt((a) => a + 1);
    // The updater above runs when React flushes the batch, which is before a
    // queued task: by the time this fires, storage holds the new level.
    setTimeout(() => { pushGame(gameId); syncSeenQuestions(); }, 0);
  }, [gameId]);

  /** Play this level again without moving. */
  const retry = useCallback(() => setAttempt((a) => a + 1), []);

  // Played in a room (2026-11-26, ./groupPlay.js): the room's level, the same for everyone in it, and nothing of
  // the student's own ladder read or moved.
  const group = useGroupPlay();
  // The same puzzle on the way back to a level (2026-12-18, the user; ./stickySeed.js): the level's random numbers
  // start from its kept seed whenever the level is drawn — as the game opens, on a retry, on the next level.
  // `mount` tells this opening of the game from the last one: the same level opened again starts its numbers again.
  const [mount] = useState(() => ({}));
  if (!group) beginLevel(gameId, level, mount, attempt);
  useEffect(() => {
    if (group) return undefined;
    resumeLevel();
    return endLevel;
  }, [group]);
  if (group) {
    return {
      gameId, level: group.level, difficulty: group.difficulty, levelNo: group.levelNo, stage: 'medium',
      ageBand: bandWithin(group.band, opts.bands), tier: levelTier(group.level),
      attempt: group.attempt, advance: group.next, retry: group.retry, atEnd: false
    };
  }

  return {
    gameId,
    level,
    // Derived, so every game's configFor(difficulty, step) keeps working
    // untouched while the student only ever sees one number.
    ...bounded(level, gameId),
    ageBand: bandWithin(currentAgeBand(), opts.bands),
    tier: levelTier(level),
    attempt,
    advance,
    retry,
    atEnd: level >= TOTAL_LEVELS
  };
}
