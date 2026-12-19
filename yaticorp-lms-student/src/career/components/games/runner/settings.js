import { useSyncExternalStore } from 'react';
import { gameKey } from '../gameStorage';

/**
 * Math Runner 3D's own saved things (per student, in this browser): sound, music, volume, graphics quality,
 * reduced motion, the chosen runner, the best score. Levels and stars stay in the platform's own progress (levels.js)
 * — this is only the game's preferences and personal bests.
 *
 * Part 2 (2026-12-18): no coin bank (energy tokens last one run only). Each run's maths report is kept —
 * `lastReport` and the last 20 in `history` — for Part 3's report screens.
 */
const KEY = 'yati:mathRunner';
const prefersReduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export const DEFAULTS = { sfx: true, music: true, volume: 0.7, quality: 'auto', reduced: null, character: 'nova', hints: true, contrast: false, largeText: false, best: 0, bestScore: 0, runs: 0, lastReport: null, history: [] };

let state = null;
const listeners = new Set();
const load = () => {
  try {
    const { coinsTotal: _old, ...saved } = JSON.parse(localStorage.getItem(gameKey(KEY)) || '{}');
    return { ...DEFAULTS, ...saved };
  } catch { return { ...DEFAULTS }; }
};
export const getRunner = () => { if (!state) state = load(); return state; };
export const setRunner = (patch) => {
  state = { ...getRunner(), ...(typeof patch === 'function' ? patch(getRunner()) : patch) };
  try { localStorage.setItem(gameKey(KEY), JSON.stringify(state)); } catch { /* private mode: kept for this visit */ }
  listeners.forEach((l) => l());
};
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };

/** Reduced motion: the student's choice, or the device's setting until they choose. */
export const reducedOf = (s) => (s.reduced === null ? prefersReduced() : s.reduced);

export const useRunnerSettings = () => useSyncExternalStore(subscribe, getRunner, getRunner);

/** Record a finished run: best distance and score, and its maths report. Returns whether the score is a new best. */
export const recordRun = ({ dist, score, report = null }) => {
  const s = getRunner();
  const newBest = score > s.bestScore;
  setRunner({
    best: Math.max(s.best, dist), bestScore: Math.max(s.bestScore, score), runs: s.runs + 1,
    ...(report ? { lastReport: report, history: [report, ...(s.history || [])].slice(0, 20) } : {})
  });
  return newBest;
};
