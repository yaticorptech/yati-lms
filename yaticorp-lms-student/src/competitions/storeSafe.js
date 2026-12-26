/**
 * Competitions, as the app stores need them (2026-12-23, store review item 2: a paid entry together with a cash
 * prize reads as a real-money contest: Apple 5.3, Google's Real-Money Gambling, Games and Contests policy).
 *
 * cashFree: in the phone app, the sentences of an organiser's own text (description, rules, instructions) that
 * speak of money as a prize ("₹5,000", "Rs 500", "cash prize", "prize money") are left out; certificates,
 * trophies and XP stay. On the website the text shows as written.
 *
 * ContestNote: who runs the contest, and that Apple and Google are not sponsors — on every competition page.
 */
import { isNative } from '../native/platform';

const CASH = /₹|\bRs\.?\s?\d|\bINR\b|\brupees?\b|\bcash\b|\bprize money\b|\bmoney prize\b/i;

export const cashFree = (text) => {
    if (!text || !isNative()) return text;
    return String(text)
        .split('\n')
        .map((line) => line.split(/(?<=[.!?])\s+/).filter((s) => !CASH.test(s)).join(' '))
        .filter((line, i, all) => line.trim() || (i > 0 && all[i - 1].trim()))
        .join('\n')
        .trim();
};
