import { useRef } from 'react';
import { currentGame, rememberRounds, roundKey } from './unseen.js';
import { gameKey } from './gameStorage.js';
import { keepOwnRound, ownRound } from './stickySeed.js';

// A question is the same question whatever order its options are shuffled into.
// eslint-disable-next-line no-unused-vars
const sameness = ({ options, ...rest }) => JSON.stringify(rest);

/**
 * No question twice in one level (asked 2026-11-05: "the same question is
 * repeated — use different numbers every time").
 *
 * The games that make a question after every answer (Percent Snap, Math
 * Sprint…) drew each one at random, so a small level could deal "25% of 12"
 * three times in a minute. `fresh(make)` draws again until it gets one this
 * round has not asked. Each round is its own component, keyed on level and
 * attempt, so the memory starts empty for every level and every retry. If a
 * level truly has nothing new left, the last draw is used rather than hang.
 */
// What this game has asked this student before, on any level (./unseen.js keeps it; read once a round).
const metIn = (gameId) => { try { return new Set(JSON.parse(localStorage.getItem(gameKey('yati:gameUnseen')) || '{}')[gameId] || []); } catch { return new Set(); } };

export default function useFresh(keyOf = sameness) {
  const asked = useRef(new Set());
  // Across levels too (2026-11-26, the user): a question met on an earlier level is drawn again only when the
  // level has nothing new left to ask.
  const gameId = currentGame();
  const met = useRef(null);
  return (make) => {
    if (met.current === null) met.current = metIn(gameId);
    let q;
    let spare = null;
    for (let i = 0; i < 80; i += 1) {
      q = make();
      const key = keyOf(q);
      if (asked.current.has(key)) continue;
      const name = roundKey(key);
      // Met before — unless it was this very level that asked it, on a visit left unfinished (./stickySeed.js).
      if (met.current.has(name) && !ownRound(name)) { spare = spare || { q, key }; continue; }
      asked.current.add(key);
      met.current.add(name);
      rememberRounds([name], gameId);
      keepOwnRound(name);
      return q;
    }
    // Nothing new left: one not asked in this level, at least.
    if (spare) { asked.current.add(spare.key); return spare.q; }
    return q;
  };
}
