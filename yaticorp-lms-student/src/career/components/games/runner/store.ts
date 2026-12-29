import { create } from 'zustand';

/**
 * Math Runner 3D's screen state (Part 3, 2026-12-18), in one Zustand store. The engine writes the live numbers
 * (stats ~10×/s, countdown, feedback) straight here, so only the HUD pieces that read them re-render, not the
 * whole game. Saved preferences stay in ./settings.js; levels, stars and scores stay in the platform's progress.
 */
export type Screen = 'menu' | 'play' | 'over';
export type Modal = null | 'pause' | 'settings' | 'howto' | 'characters';

export interface Question { id: number; text: string; options: string[]; topic: string; share: number; seconds: number }
export interface Stats {
  phase: string; cleared?: boolean; dist: number; score: number; coins: number; hearts: number; streak: number;
  speed: number; lane: number; y: number; sliding: boolean; gatesDone: number; gatesTotal: number;
  correct?: number; wrong?: number; question: Question | null; shield?: boolean; magnet?: number; boost?: number;
}
export type Feedback = null | { id: number; choice: number; ok: true; points: number; streak: number } | { id: number; choice: number; ok: false; picked: string; right: string; explain: string };

export interface TopicStat { attempted: number; correct: number; accuracy: number | null; avgResponseMs: number | null }
export interface Report {
  attempted: number; easy?: number; medium?: number; correct: number; wrong: number; accuracy: number; avgResponseMs: number | null;
  bestStreak: number; topics: Record<string, TopicStat>; level?: number; cleared?: boolean; hearts?: number; score?: number;
}
export interface Result { cleared: boolean; stars: number; score: number; hearts: number; total: number; pass: number; report: Report; newBest: boolean; key: number }

export const EMPTY_STATS: Stats = {
  phase: 'menu', dist: 0, score: 0, coins: 0, hearts: 3, streak: 0, speed: 0, lane: 1, y: 0, sliding: false,
  gatesDone: 0, gatesTotal: 0, question: null
};

interface State {
  screen: Screen; modal: Modal; back: Modal; stats: Stats; count: number | null; hurt: number; fb: Feedback;
  result: Result | null; runId: number; saved: unknown; reportOpen: boolean;
  set: (patch: Partial<State> | ((s: State) => Partial<State>)) => void;
  reset: () => void;
}

const START = { screen: 'menu' as Screen, modal: null as Modal, back: null as Modal, stats: EMPTY_STATS, count: null, hurt: 0, fb: null as Feedback, result: null, runId: 0, saved: null, reportOpen: false };

export const useRunner = create<State>((set) => ({
  ...START,
  set: (patch) => set(patch),
  reset: () => set(START)
}));

/** Strongest and weakest topics from the run's real answers (only topics that were asked). */
export const topicSummary = (report: Report) => {
  const list = Object.entries(report.topics || {}).map(([topic, t]) => ({ topic, ...t, accuracy: t.accuracy ?? 0 })).filter((t) => t.attempted > 0);
  const strong = list.filter((t) => t.accuracy >= 75).sort((a, b) => b.accuracy - a.accuracy || b.attempted - a.attempted).slice(0, 2);
  const weak = list.filter((t) => t.accuracy < 75).sort((a, b) => a.accuracy - b.accuracy || b.attempted - a.attempted).slice(0, 2);
  return { strong, weak };
};
