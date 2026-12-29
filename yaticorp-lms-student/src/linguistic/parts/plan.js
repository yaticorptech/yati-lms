/**
 * The learning plan's words (asked 2026-10-24), shared by the start screens,
 * the roadmap and the panel beside the path.
 */
/*
 * Whether Language Learning has its learning plan (the roadmap, "Day 14 of 84"). Taken out and put back the same day
 * (2026-12-24, the owner: "remove that", then "undo the last changes"), so it is on. False (with LINGUISTIC_PLAN=off on
 * the server) takes it out: no plan is made or asked for, and its cards, its page and its shortcut are not shown.
 */
export const PLAN_ON = true;
export const PLAN_LABEL = { 14: '2 weeks', 30: '1 month', 60: '2 months', 90: '3 months', 180: '6 months' };
// A time worked out from the course's lessons is in whole weeks (2026-12-24): "12 weeks".
export const planLabel = (days) => PLAN_LABEL[days] || (days % 7 === 0 ? `${days / 7} weeks` : `${days} days`);
export const perDayText = (n) => (n >= 1 ? `about ${Math.round(n)} lesson${Math.round(n) === 1 ? '' : 's'} a day` : 'a lesson most days');

/** Whether the student keeps to the plan: its tone and what to tell them. */
export const planStatus = (p) => (p.over ? { tone: 'red', text: 'Your plan’s time is up. Choose a new time to make a new roadmap.' }
    : p.behind > 0 ? { tone: 'orange', text: `You are ${p.behind} lesson${p.behind === 1 ? '' : 's'} behind. Do a few more today to catch up.` }
        : { tone: 'green', text: 'You are on track.' });

/** The days the roadmap's road marks (RoadmapScene.jsx): the first, the last, and three between (2 weeks: 1, 4, 7, 10, 14). */
export const markedDays = (days) => [...new Set([0, 1, 2, 3, 4].map((k) => (k === 4 ? days : 1 + Math.floor(((days - 1) * k) / 4))))];
