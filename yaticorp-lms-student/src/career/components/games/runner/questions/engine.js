import BANK, { TOPICS } from './bank.js';
import { lab, problems } from './util.js';

/**
 * Math Runner 3D's question engine (Part 2, 2026-12-18; one shared bank, 2026-12-19 — the user's final syllabus).
 *
 * Every player gets the same mixed bank (./bank.js), whatever their class. Each question is built, given two
 * different wrong answers, its answer dealt into a random lane, and validated (./util.js problems) before it can
 * reach a gate; one that fails is thrown away and another made.
 *
 * Mixing: topics come from a shuffled bag of all the approved topics, refilled when empty, never the same topic
 * twice running; no question text repeats within a run where it can be helped.
 *
 * Difficulty: Easy and Medium only. A level's run is planned ahead: its Medium share starts at 20% on level 1 and
 * climbs to 40% by level 10, never above (so 60% Easy / 40% Medium from there on), and the Medium questions fall
 * more towards the end of the run. A streak never makes the maths harder; the runner's speed and obstacles carry
 * the rising challenge.
 */
export { TOPICS };
export const MEDIUM_MAX = 0.4;
/** The Medium share of a level: 20% at level 1, rising to the 40% ceiling by level 10. */
export const mediumShare = (levelNo = 1) => Math.min(MEDIUM_MAX, 0.2 + 0.2 * Math.min(1, Math.max(0, levelNo - 1) / 9));

const shuffle = (r, list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/**
 * Which questions of an n-question run are Medium: round(share × n) of them, later places more likely.
 * Returns an array of 1 (Easy) / 2 (Medium).
 */
export const plan = (n, share, r) => {
  const mediums = Math.floor(n * share + 1e-9); // round down: never above the 40% cap
  const places = Array.from({ length: n }, (_, i) => ({ i, key: r() ** (1 / (i + 1)) }));
  const chosen = new Set(places.sort((a, b) => b.key - a.key).slice(0, mediums).map((p) => p.i));
  return Array.from({ length: n }, (_, i) => (chosen.has(i) ? 2 : 1));
};

/** Build one question from a template; null if it cannot make a valid one. `sr` deals the answers into lanes. */
export const buildQuestion = (template, r, d, sr = r) => {
  const raw = template.make(r, d);
  if (!raw) return null;
  const unit = (v) => `${raw.pre || ''}${lab(v)}${raw.post || ''}`;
  const a = Math.round(raw.a * 1e6) / 1e6;
  if (!(a >= 0)) return null;
  const wrongVals = [];
  for (const w of raw.wrong) {
    const v = Math.round(w * 1e6) / 1e6;
    if (!(v >= 0) || v === a || wrongVals.includes(v)) continue;   // never negative, never the answer twice
    wrongVals.push(v);
    if (wrongVals.length === 2) break;
  }
  for (let k = 1; wrongVals.length < 2 && k < 6; k += 1) {
    for (const v of [a + k, a - k]) if (wrongVals.length < 2 && v >= 0 && v !== a && !wrongVals.includes(v)) wrongVals.push(v);
  }
  if (wrongVals.length < 2) return null;
  const answer = unit(a);
  const options = shuffle(sr, [answer, ...wrongVals.map(unit)]);
  const q = {
    id: template.id, topic: template.topic, difficulty: d, q: raw.q, answer, options, right: options.indexOf(answer),
    explain: raw.explain, time: template.time[d - 1]
  };
  return problems(q).length ? null : q;
};

/** Levels share no questions (2026-12-19, the user): every question text belongs to one of BUCKETS groups, and a
 *  level only asks from its own group. Level 1 and level 2 can never ask the same thing; the groups come round
 *  again after BUCKETS levels. */
export const BUCKETS = 20;
export const bucketOf = (text) => { let h = 2166136261; for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return (h >>> 0) % BUCKETS; };
/** The same level always asks the same questions, in the same order: its random numbers start from its number. */
export const levelSeed = (levelNo) => Math.imul(levelNo + 7, 0x9e3779b1) >>> 0;

export default class QuestionEngine {
  /**
   * level { levelNo, gates } from the platform's progress and the run's length; rng a seeded random (the level's
   * kept numbers: same level, same questions); laneRng deals the answers into lanes (fresh on every retry).
   */
  constructor({ levelNo = 1, gates = 10, unique = false } = {}, rng = Math.random, laneRng = rng) {
    this.rng = rng;
    this.bucket = unique ? (Math.max(1, levelNo) - 1) % BUCKETS : null;
    this.laneRng = laneRng;
    this.share = mediumShare(levelNo);
    this.schedule = plan(gates, this.share, rng);
    this.asked = 0;
    this.bag = [];
    this.lastTopic = null;
    this.seen = new Set();
    this.streak = 0;
    this.bestStreak = 0;
    this.topics = Object.fromEntries(TOPICS.map((t) => [t, { attempted: 0, correct: 0, ms: [] }]));
    this.log = [];
  }

  /** The next topic: from a shuffled bag of all of them, never the one just asked. */
  nextTopic() {
    if (!this.bag.length) {
      this.bag = shuffle(this.rng, TOPICS);
      if (this.bag[this.bag.length - 1] === this.lastTopic) this.bag.unshift(this.bag.pop());
    }
    return this.bag.pop();
  }

  next() {
    const d = this.schedule[this.asked] ?? (this.rng() < this.share ? 2 : 1);
    let topic = this.nextTopic();
    // A level that keeps to its own group of questions needs many more draws to find one.
    const max = this.bucket === null ? 80 : 3200;
    const swap = this.bucket === null ? 40 : 400;   // a topic out of fresh questions: move on to the next one
    for (let tries = 0; tries < max; tries += 1) {
      if (tries && tries % swap === 0) topic = this.nextTopic(); // a topic out of fresh questions: move on to the next one
      const template = BANK.find((t) => t.topic === topic);
      const q = buildQuestion(template, this.rng, d, this.laneRng);
      if (!q || (this.seen.has(q.q) && tries < max - 10)) continue;
      if (this.bucket !== null && bucketOf(q.q) !== this.bucket && tries < max - 40) continue;
      this.seen.add(q.q);
      this.asked += 1;
      this.lastTopic = topic;
      return q;
    }
    throw new Error('math-runner: no valid question');
  }

  /** An answered gate: { q, picked (lane), ok, responseMs (or null when no lane was chosen during the question) }. */
  record({ q, picked, ok, responseMs }) {
    const t = this.topics[q.topic];
    t.attempted += 1;
    if (ok) { t.correct += 1; this.streak += 1; } else this.streak = 0;
    if (responseMs !== null && responseMs !== undefined) t.ms.push(responseMs);
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    this.log.push({ id: q.id, topic: q.topic, difficulty: q.difficulty, question: q.q, answer: q.answer, picked: q.options[picked], ok, responseMs });
  }

  /** The run's real numbers, for the report: every approved topic listed, in syllabus order. */
  report(extra = {}) {
    const attempted = this.log.length;
    const correct = this.log.filter((l) => l.ok).length;
    const times = this.log.map((l) => l.responseMs).filter((v) => v !== null && v !== undefined);
    const avg = (ms) => (ms.length ? Math.round(ms.reduce((a, b) => a + b, 0) / ms.length) : null);
    return {
      attempted, correct, wrong: attempted - correct,
      accuracy: attempted ? Math.round((correct / attempted) * 100) : 0,
      avgResponseMs: avg(times),
      bestStreak: this.bestStreak,
      easy: this.log.filter((l) => l.difficulty === 1).length,
      medium: this.log.filter((l) => l.difficulty === 2).length,
      topics: Object.fromEntries(TOPICS.map((k) => {
        const v = this.topics[k];
        return [k, { attempted: v.attempted, correct: v.correct, accuracy: v.attempted ? Math.round((v.correct / v.attempted) * 100) : null, avgResponseMs: avg(v.ms) }];
      })),
      answers: this.log,
      ...extra
    };
  }
}
