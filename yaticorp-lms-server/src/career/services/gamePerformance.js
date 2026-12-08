/**
 * Game performance for the student's My Progress page (2026-11-14): GET /api/career/games/performance.
 *
 * Everything is read from what the server already stores — the solo records (GameProgress: levels, stars and the
 * adaptive sessions in `stats`), the star history (GameStarEvent) and the group results (competitions/groupbrain) —
 * and nothing is taken from the browser at read time. Individual and group play are reported apart and never mixed.
 * It describes how a student does in these games: game performance, not an IQ or any measure of intelligence.
 *
 * Definitions (the UI is built against them):
 *   played      games with any progress (a level cleared, a star, or a recorded session)
 *   completed   levels completed (GameProgress.cleared, summed)
 *   stars       best stars, summed
 *   accuracy    mean accuracy (0–100) of the last 10 recorded sessions that have one; null when none
 *   trend       the last up-to-10 sessions, oldest first: accuracy, or performance × 100 when a session has none
 *   attempts    recorded sessions for the game (the browser keeps its last 12)
 *   strengths   categories with at least 3 sessions scoring 70 or more on average (best first, at most 2)
 *   practice    categories with at least 3 sessions scoring under 60 on average (weakest first, at most 2)
 *
 * Achievements are earned only from that stored data, and none for speed alone.
 */
const { CATEGORIES, catalogGame, categoryOf, gameTitle } = require('../data/gameCatalog');
const { dayKey } = require('../../rewards/config/constants');

const TREND = 10;
const HISTORY = 30;
const CATEGORY_STARS = 30;      // Memory Champion, Logic Explorer, Word Master, Number Ninja
const SPECIALIST_LEVELS = 10;   // Category Specialist
const STREAK = 3;               // Accuracy Streak: sessions in a row
const STREAK_ACCURACY = 90;
const DAYS = 5;                 // Consistency Champion
const GROUP_GAMES = 3;          // Multiplayer Challenger

const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const sessionsOf = (doc) => (Array.isArray(doc?.stats?.sessions) ? doc.stats.sessions : [])
    .filter((s) => s && Number.isFinite(Number(s.at)))
    .map((s) => ({ ...s, gameId: doc.gameId }))
    .sort((a, b) => a.at - b.at);
const accuracyOf = (s) => (Number.isFinite(s.accuracy) ? s.accuracy : null);
const markOf = (s) => (Number.isFinite(s.accuracy) ? s.accuracy : Math.round((Number(s.perf) || 0) * 100));
const starTotalOf = (doc) => {
    if (Number.isFinite(doc.starTotal)) return doc.starTotal;
    const stars = doc.stars instanceof Map ? [...doc.stars.values()] : Object.values(doc.stars || {});
    return stars.reduce((n, v) => n + (Number(v) || 0), 0);
};
const iso = (t) => (t == null ? null : new Date(t).toISOString());

/**
 * Pure. `docs`: the student's GameProgress documents (lean); `events`: their GameStarEvents, oldest first;
 * `group`: the group summary ({ played, wins, podiums, winRate, recent, finishedAt: [oldest first] }).
 */
const buildPerformance = ({ zone = null, band = null, docs = [], events = [], group = null }) => {
    const played = docs.filter((d) => (d.cleared || 0) > 0 || starTotalOf(d) > 0 || sessionsOf(d).length > 0);
    const allSessions = played.flatMap(sessionsOf).sort((a, b) => a.at - b.at);

    // Per game.
    const games = played.map((d) => {
        const ss = sessionsOf(d);
        const accs = ss.slice(-TREND).map(accuracyOf).filter((x) => x != null);
        const scores = ss.map((s) => s.score).filter(Number.isFinite);
        const bestScore = Number.isFinite(d.stats?.best?.score) ? Math.max(d.stats.best.score, ...scores) : scores.length ? Math.max(...scores) : null;
        const last = ss[ss.length - 1];
        const lastPlayed = Math.max(new Date(d.updatedAt || 0).getTime(), last?.at || 0) || null;
        return {
            gameId: d.gameId, title: gameTitle(d.gameId), section: catalogGame(d.gameId)?.section || null, category: categoryOf(d.gameId),
            level: d.level || 1, stars: starTotalOf(d), attempts: ss.length,
            accuracy: accs.length ? Math.round(mean(accs)) : null,
            lastScore: Number.isFinite(last?.score) ? last.score : null, bestScore, lastPlayed: iso(lastPlayed)
        };
    }).sort((a, b) => String(b.lastPlayed || '').localeCompare(String(a.lastPlayed || '')) || a.gameId.localeCompare(b.gameId));

    // Per category.
    const categories = {};
    for (const key of CATEGORIES) {
        const mine = played.filter((d) => categoryOf(d.gameId) === key);
        const ss = mine.flatMap(sessionsOf).sort((a, b) => a.at - b.at);
        const accs = ss.slice(-TREND).map(accuracyOf).filter((x) => x != null);
        const top = [...mine].sort((a, b) => starTotalOf(b) - starTotalOf(a) || (b.cleared || 0) - (a.cleared || 0))[0];
        categories[key] = {
            played: mine.length,
            completed: mine.reduce((n, d) => n + (d.cleared || 0), 0),
            stars: mine.reduce((n, d) => n + starTotalOf(d), 0),
            accuracy: accs.length ? Math.round(mean(accs)) : null,
            trend: ss.slice(-TREND).map(markOf),
            best: top && starTotalOf(top) > 0 ? { gameId: top.gameId, title: gameTitle(top.gameId), stars: starTotalOf(top) } : null
        };
    }
    const judged = Object.entries(categories).filter(([, c]) => c.trend.length >= 3).map(([k, c]) => [k, mean(c.trend)]);
    const strengths = judged.filter(([, v]) => v >= 70).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => k);
    const practice = judged.filter(([, v]) => v < 60).sort((a, b) => a[1] - b[1]).slice(0, 2).map(([k]) => k);

    // History: the newest star improvements, each with the stars the level reached then.
    const reached = new Map();
    const withReached = events.map((e) => {
        const k = `${e.gameId}|${e.level}`;
        const to = Math.min(3, (reached.get(k) || 0) + (Number(e.stars) || 0));
        reached.set(k, to);
        return { gameId: e.gameId, title: gameTitle(e.gameId), level: e.level, stars: to, at: iso(e.createdAt) };
    });
    const history = withReached.slice(-HISTORY).reverse();

    const individual = {
        played: played.length,
        completed: played.reduce((n, d) => n + (d.cleared || 0), 0),
        stars: played.reduce((n, d) => n + starTotalOf(d), 0),
        categories, games, history, strengths, practice
    };

    const groupOut = group
        ? { played: group.played, wins: group.wins, podiums: group.podiums, winRate: group.winRate, recent: group.recent }
        : { played: 0, wins: 0, podiums: 0, winRate: 0, recent: [] };

    return { zone, band, individual, group: groupOut, achievements: achievementsFor({ played, allSessions, events, group, categories }) };
};

/** When a running total over events (oldest first) first reached `need`, or null. */
const reachedAt = (events, need, count = (e) => Number(e.stars) || 0) => {
    let n = 0;
    for (const e of events) { n += count(e); if (n >= need) return iso(e.createdAt); }
    return null;
};

/*
 * Achievements as ladders (2026-12-04, the user: "as he completes the task give him more tasks, so he plays every
 * time"): every kind has tiers. Tier 1 keeps its original key; each tier earned is kept as a badge, and the next
 * tier at once becomes the open challenge (key `<kind>-<tier>`), so there is always something new to reach for.
 */
const LADDER = {
    levels: [1, 10, 25, 50, 100, 200, 400],
    stars: [CATEGORY_STARS, 75, 150, 300, 500, 800],
    streak: [STREAK, 5, 8, 12, 20],
    bests: [1, 5, 15, 30, 60, 100],
    days: [DAYS, 10, 20, 40, 75, 120, 200],
    group: [GROUP_GAMES, 10, 25, 50, 100],
    specialist: [SPECIALIST_LEVELS, 25, 50, 100, 200],
    wins: [1, 5, 15, 30, 60],
    explorer: [3, 8, 15, 25, 40],
    inARow: [3, 7, 14, 30, 60]
};
const ROMAN = ['', '', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII'];
const CAT_WORDS = { memory: 'Memory & Focus', logic: 'Logic & Deduction', vocab: 'Vocabulary & Linguistics', math: 'Math & Speed Processing' };
/** The time (ms) the n-th of a list of times, oldest first, came — or null. */
const nth = (times, n) => (times.length >= n ? times[n - 1] : null);

const achievementsFor = ({ played, allSessions, events, group, categories }) => {
    const list = [];
    /**
     * One ladder: `tiers` (the need of each), `have`, `title(tier)` and `text(need)`, and `at(need)` → when it was
     * reached (ms, ISO or null). Earned tiers are listed, then the next one as the open challenge.
     */
    const ladder = ({ key, tiers, have, title, text, at = () => null }) => {
        tiers.forEach((need, i) => {
            const tier = i + 1;
            const earned = have >= need;
            const prevEarned = i === 0 || have >= tiers[i - 1];
            if (!earned && !prevEarned) return;                   // only the very next challenge is shown
            const when = earned ? at(need) : null;
            list.push({
                key: tier === 1 ? key : `${key}-${tier}`, family: key, tier, tiers: tiers.length,
                title: title(tier), description: text(need), earned,
                at: when == null ? null : typeof when === 'string' ? when : iso(when),
                progress: { have: Math.min(have, need), need }
            });
        });
    };

    // Levels completed: the first, then more and more.
    const cleared = played.reduce((n, d) => n + (d.cleared || 0), 0);
    const firstPass = allSessions.find((s) => s.passed);
    const firstClear = events.find((e) => e.first);
    const clearTimes = events.filter((e) => e.first).map((e) => new Date(e.createdAt).getTime());
    ladder({
        key: 'first-game', tiers: LADDER.levels, have: Math.max(cleared, firstPass ? 1 : 0),
        title: (t) => (t === 1 ? 'First Game Completed' : `Level Climber${ROMAN[t - 1]}`),
        text: (n) => (n === 1 ? 'Complete your first level in any brain game.' : `Complete ${n} levels in brain games.`),
        at: (n) => (n === 1 ? iso(firstClear?.createdAt) || iso(firstPass?.at) : nth(clearTimes, n))
    });

    // A champion of each category: its stars.
    const CHAMPIONS = [
        ['memory', 'memory-champion', 'Memory Champion'], ['logic', 'logic-explorer', 'Logic Explorer'],
        ['vocab', 'word-master', 'Word Master'], ['math', 'number-ninja', 'Number Ninja']
    ];
    for (const [cat, key, name] of CHAMPIONS) {
        const catEvents = events.filter((e) => categoryOf(e.gameId) === cat);
        ladder({
            key, tiers: LADDER.stars, have: categories[cat].stars,
            title: (t) => `${name}${ROMAN[t]}`, text: (n) => `Earn ${n} stars in ${CAT_WORDS[cat]} games.`,
            at: (n) => reachedAt(catEvents, n)
        });
    }

    // Accuracy Streak: the longest run of sessions in a row at 90% or more (a run once made stays made).
    const withAcc = allSessions.filter((s) => accuracyOf(s) != null);
    let run = 0; let best = 0; const runReached = new Map();
    for (const s of withAcc) {
        run = s.accuracy >= STREAK_ACCURACY ? run + 1 : 0;
        if (run > best) { best = run; if (!runReached.has(run)) runReached.set(run, s.at); }
    }
    ladder({
        key: 'accuracy-streak', tiers: LADDER.streak, have: best,
        title: (t) => `Accuracy Streak${ROMAN[t]}`, text: (n) => `Score ${STREAK_ACCURACY}% accuracy or better in ${n} games in a row.`,
        at: (n) => runReached.get(n) ?? null
    });

    // Personal Best: sessions that beat every earlier one in the same game.
    const bests = [];
    for (const d of played) {
        let top = null;
        for (const s of sessionsOf(d)) {
            const mark = Number.isFinite(s.score) ? s.score : markOf(s);
            if (top != null && mark > top) bests.push(s.at);
            top = top == null ? mark : Math.max(top, mark);
        }
    }
    bests.sort((x, y) => x - y);
    ladder({
        key: 'personal-best', tiers: LADDER.bests, have: bests.length,
        title: (t) => `Personal Best${ROMAN[t]}`,
        text: (n) => (n === 1 ? 'Beat your own best result in a game.' : `Beat your own best result ${n} times.`),
        at: (n) => nth(bests, n)
    });

    // Consistency Champion: different days with play; Daily Streak: days in a row.
    const firstOfDay = new Map();
    for (const t of [...allSessions.map((s) => s.at), ...events.map((e) => new Date(e.createdAt).getTime())].sort((a, b) => a - b)) {
        const k = dayKey(new Date(t));
        if (!firstOfDay.has(k)) firstOfDay.set(k, t);
    }
    const dayTimes = [...firstOfDay.values()];
    ladder({
        key: 'consistency-champion', tiers: LADDER.days, have: dayTimes.length,
        title: (t) => `Consistency Champion${ROMAN[t]}`, text: (n) => `Play brain games on ${n} different days.`,
        at: (n) => nth(dayTimes, n)
    });
    let inRow = 0; let bestRow = 0; const rowReached = new Map(); let prevDay = null;
    for (const t of dayTimes) {
        const day = new Date(t); day.setHours(12, 0, 0, 0);
        inRow = prevDay != null && Math.round((day - prevDay) / 86400000) === 1 ? inRow + 1 : 1;
        prevDay = day;
        if (inRow > bestRow) { bestRow = inRow; if (!rowReached.has(inRow)) rowReached.set(inRow, t); }
    }
    ladder({
        key: 'daily-streak', tiers: LADDER.inARow, have: bestRow,
        title: (t) => `Daily Streak${ROMAN[t]}`, text: (n) => `Play brain games ${n} days in a row.`,
        at: (n) => rowReached.get(n) ?? null
    });

    // Game Explorer: different games tried.
    const firstPlay = played.map((d) => {
        const ss = sessionsOf(d);
        const ev = events.find((e) => e.gameId === d.gameId);
        const ts = [ss[0]?.at, ev ? new Date(ev.createdAt).getTime() : null].filter(Number.isFinite);
        return ts.length ? Math.min(...ts) : null;
    }).filter((t) => t != null).sort((x, y) => x - y);
    ladder({
        key: 'game-explorer', tiers: LADDER.explorer, have: played.length,
        title: (t) => `Game Explorer${ROMAN[t]}`, text: (n) => `Play ${n} different brain games.`,
        at: (n) => nth(firstPlay, n)
    });

    // Multiplayer Challenger: group games played; Group Winner: group games won.
    const groupDates = (group?.finishedAt || []).map((t) => new Date(t).getTime());
    ladder({
        key: 'multiplayer-challenger', tiers: LADDER.group, have: group?.played || 0,
        title: (t) => `Multiplayer Challenger${ROMAN[t]}`, text: (n) => `Play ${n} group games.`,
        at: (n) => nth(groupDates, n)
    });
    ladder({
        key: 'group-winner', tiers: LADDER.wins, have: group?.wins || 0,
        title: (t) => `Group Winner${ROMAN[t]}`, text: (n) => (n === 1 ? 'Win a group game.' : `Win ${n} group games.`)
    });

    // Category Specialist: levels completed in one category.
    const byCat = Object.entries(categories).map(([k, c]) => [k, c.completed]).sort((a, b) => b[1] - a[1]);
    const [bestCat, levels] = byCat[0] || [null, 0];
    ladder({
        key: 'category-specialist', tiers: LADDER.specialist, have: levels,
        title: (t) => `Category Specialist${ROMAN[t]}`, text: (n) => `Complete ${n} levels in one category.`,
        at: (n) => (bestCat ? reachedAt(events.filter((e) => categoryOf(e.gameId) === bestCat), n, (e) => (e.first ? 1 : 0)) : null)
    });

    return list;
};

module.exports = { buildPerformance, LADDER, CATEGORY_STARS, SPECIALIST_LEVELS, STREAK, STREAK_ACCURACY, DAYS, GROUP_GAMES };
