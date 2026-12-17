import { useEffect, useSyncExternalStore } from 'react';

/**
 * Pages that need the screen to themselves hide Loop while they do: a game in
 * play, where a mascot walking over the board and talking about buttons gets
 * in the way. A count rather than a flag, so two of them overlapping (a page
 * hands over to the next before it unmounts) never shows Loop too early.
 */
let hiders = 0;
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
let stages = 0;
let stageWalk = null;
const snapshot = () => hiders > 0;
const stageSnapshot = () => stages > 0;

/** Hides Loop for as long as `hide` is true and the calling component is mounted. */
export function useHideLoop(hide = true) {
  useEffect(() => {
    if (!hide) return undefined;
    hiders += 1; emit();
    return () => { hiders -= 1; emit(); };
  }, [hide]);
}

/** True while any page is hiding Loop. */
export const useLoopHidden = () => useSyncExternalStore(subscribe, snapshot, snapshot);

/**
 * A screen Loop is invited onto (2026-12-01, the user: the dashboard's mascot, walking, on the "more games" screen
 * after a win): while `on`, Loop shows even though the game under it hides it, walks along the bottom of the screen
 * and is drawn above that screen. The screen itself carries data-loop-stage (loop-walker.js, measurePopup).
 */
export function useLoopStage(on = true, walk = null) {
  useEffect(() => {
    if (!on) return undefined;
    stages += 1; emit();
    return () => { stages -= 1; emit(); };
  }, [on]);
  // `walk`: [from, to], the column (fractions of the screen's width) Loop walks in; null and it stands in its corner.
  // A third entry, 'tap': it walks along that strip to below wherever the student taps (a phone), instead of pacing.
  const from = walk ? walk[0] : null; const to = walk ? walk[1] : null; const tap = walk ? walk[2] || null : null;
  useEffect(() => {
    if (!on) return undefined;
    stageWalk = from == null ? null : [from, to, tap]; emit();
    return () => { stageWalk = null; emit(); };
  }, [on, from, to, tap]);
}

/** True while a screen has invited Loop onto it. */
export const useLoopOnStage = () => useSyncExternalStore(subscribe, stageSnapshot, stageSnapshot);

/** The column Loop walks in on that screen ([from, to] of the width), or null: it stands. */
export const useLoopStageWalk = () => useSyncExternalStore(subscribe, () => stageWalk, () => stageWalk);
